// @ts-ignore Node's native TypeScript runner needs the source extension.
import { createInitialState, parseStoredState, type DemoState } from "./demo.ts";

export type StorageStatus = "loading" | "ready" | "pending" | "saving" | "error" | "conflict" | "unauthorized";
export type StateEnvelope = { state: DemoState | null; revision: number; updatedAt: string | null; workspaceId: string };
export type StorageSnapshot = { state: DemoState; loaded: boolean; status: StorageStatus; message: string; revision: number; updatedAt: string | null; workspaceId: string | null; hasPending: boolean };
type PendingDraft = { version: 1; workspaceId: string; baseRevision: number; mutationId: string; state: DemoState; requestState: DemoState | null; updatedAt: string; legacyImport?: boolean };
type BrowserStore = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
type ClientOptions = { fetch: typeof fetch; storage: () => BrowserStore; session: () => Pick<Storage, "getItem" | "setItem">; uuid: () => string; delay?: number };

export const LEGACY_STATE_KEY = "bishui-demo-v1";
export const LEGACY_BACKUP_KEY = "bishui-demo-v1-before-d1-backup";
export const LEGACY_MIGRATION_KEY = "bishui-demo-d1-legacy-owner-v1";
export const PENDING_DRAFT_PREFIX = "bishui-demo-d1-pending-v1:";
const TAB_KEY = "bishui-demo-d1-tab-v1";
const ENDPOINT = "/api/v1/demo-state";

function envelopeFrom(input: unknown): StateEnvelope {
  const value = input as Partial<StateEnvelope> | null;
  if (!value || typeof value.workspaceId !== "string" || !value.workspaceId || !Number.isInteger(value.revision) || value.revision! < 0 || (value.updatedAt !== null && typeof value.updatedAt !== "string") || !("state" in value)) throw new Error("数据存储返回了无法识别的响应，请重试。");
  return { workspaceId: value.workspaceId, revision: value.revision!, updatedAt: value.updatedAt!, state: value.state === null ? null : parseStoredState(JSON.stringify(value.state)) };
}

function draftFrom(raw: string, workspaceId: string): PendingDraft {
  const value = JSON.parse(raw) as PendingDraft;
  if (value.version !== 1 || value.workspaceId !== workspaceId || !Number.isInteger(value.baseRevision) || value.baseRevision < 0 || typeof value.mutationId !== "string" || !value.mutationId || typeof value.updatedAt !== "string") throw new Error("待保存草稿的身份或版本无效，原始备份已保留。");
  return { ...value, state: parseStoredState(JSON.stringify(value.state)), requestState: value.requestState === null ? null : parseStoredState(JSON.stringify(value.requestState)) };
}

function sameState(a: DemoState, b: DemoState) { return JSON.stringify(a) === JSON.stringify(b); }

export class DemoStorageClient {
  snapshot: StorageSnapshot = { state: createInitialState(), loaded: false, status: "loading", message: "正在连接数据存储…", revision: 0, updatedAt: null, workspaceId: null, hasPending: false };
  private options: ClientOptions;
  private listeners = new Set<(snapshot: StorageSnapshot) => void>();
  private remote: StateEnvelope | null = null;
  private pending: PendingDraft | null = null;
  private cacheKey: string | null = null;
  private tabId: string | null = null;
  private previousTabId: string | null = null;
  private blocked = false;
  private active = false;
  private running = false;
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private rawBackup: string | null = null;
  private recoveredSource: { key: string; raw: string } | null = null;

  constructor(options: ClientOptions) { this.options = options; }

  subscribe(listener: (snapshot: StorageSnapshot) => void) {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => { this.listeners.delete(listener); };
  }

  private emit(change: Partial<StorageSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change, hasPending: this.pending !== null || this.rawBackup !== null };
    for (const listener of this.listeners) listener(this.snapshot);
  }

  private stopTimer() { if (this.timer) clearTimeout(this.timer); this.timer = undefined; }
  pause() { this.active = false; this.generation += 1; this.running = false; this.stopTimer(); }

  private schedule() {
    this.stopTimer();
    if (!this.active || this.blocked || !this.pending) return;
    this.timer = setTimeout(() => { void this.flush(); }, this.options.delay ?? 350);
  }

  private newPending(state: DemoState): PendingDraft {
    if (!this.remote) throw new Error("数据存储尚未连接。");
    return { version: 1, workspaceId: this.remote.workspaceId, baseRevision: this.remote.revision, mutationId: this.options.uuid(), state, requestState: null, updatedAt: new Date().toISOString() };
  }

  private persist(): boolean {
    if (!this.pending || !this.cacheKey) return false;
    try {
      this.options.storage().setItem(this.cacheKey, JSON.stringify(this.pending));
      return true;
    } catch {
      this.blocked = true;
      this.emit({ status: this.snapshot.status === "conflict" ? "conflict" : "error", message: "无法写入本地待保存备份，尚未提交这些修改。请导出本页备份，检查浏览器存储后重试。" });
      return false;
    }
  }

  private setCacheKey(workspaceId: string) {
    if (!this.tabId) {
      const session = this.options.session();
      this.previousTabId = session.getItem(TAB_KEY);
      this.tabId = this.options.uuid();
      session.setItem(TAB_KEY, this.tabId);
    }
    this.cacheKey = `${PENDING_DRAFT_PREFIX}${encodeURIComponent(workspaceId)}:${this.tabId}`;
  }

  private recoverDraft(workspaceId: string): { draft: PendingDraft | null; multiple: boolean } {
    const storage = this.options.storage();
    const own = storage.getItem(this.cacheKey!);
    if (own !== null) {
      this.rawBackup = own;
      const draft = draftFrom(own, workspaceId);
      this.rawBackup = null;
      return { draft, multiple: false };
    }
    const prefix = `${PENDING_DRAFT_PREFIX}${encodeURIComponent(workspaceId)}:`;
    const previousKey = this.previousTabId ? `${prefix}${this.previousTabId}` : null;
    const previous = previousKey ? storage.getItem(previousKey) : null;
    if (previous !== null && previousKey) {
      this.rawBackup = previous;
      const draft = draftFrom(previous, workspaceId);
      this.rawBackup = null;
      this.recoveredSource = { key: previousKey, raw: previous };
      return { draft, multiple: false };
    }
    const found: { draft: PendingDraft; key: string; raw: string }[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const raw = storage.getItem(key);
      if (raw) {
        try { found.push({ draft: draftFrom(raw, workspaceId), key, raw }); } catch { /* Keep another page's unreadable draft untouched. */ }
      }
    }
    found.sort((a, b) => b.draft.updatedAt.localeCompare(a.draft.updatedAt));
    this.recoveredSource = found[0] ? { key: found[0].key, raw: found[0].raw } : null;
    return { draft: found[0]?.draft ?? null, multiple: found.length > 0 };
  }

  private clearRecoveredCopy() {
    if (!this.recoveredSource) return;
    const storage = this.options.storage();
    if (storage.getItem(this.recoveredSource.key) === this.recoveredSource.raw) storage.removeItem(this.recoveredSource.key);
    this.recoveredSource = null;
  }

  private async request(init: RequestInit) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try { return await this.options.fetch(ENDPOINT, { ...init, signal: controller.signal }); }
    catch (error) {
      if ((error as { name?: string })?.name === "AbortError") throw new Error("数据存储响应超时，本页内容仍保留，请重试。");
      if (error instanceof TypeError) throw new Error("无法连接数据存储。请检查网络或本地服务后重试，本页修改与已有备份仍保留。");
      throw error;
    }
    finally { clearTimeout(timeout); }
  }

  private async readRemote(): Promise<StateEnvelope> {
    const response = await this.request({ method: "GET", credentials: "same-origin", cache: "no-store" });
    if (response.status === 401) throw Object.assign(new Error("请先登录并连接数据存储。本地旧数据与待保存草稿尚未改动。"), { unauthorized: true });
    if (!response.ok) throw new Error("暂时无法读取数据存储。请检查网络或本地服务后重试。");
    return envelopeFrom(await response.json());
  }

  async start() {
    this.active = true;
    const generation = ++this.generation;
    this.stopTimer();
    this.blocked = false;
    this.emit({ loaded: false, status: "loading", message: "正在连接数据存储…" });
    try {
      const remote = await this.readRemote();
      if (!this.active || generation !== this.generation) return;
      this.remote = remote;
      this.setCacheKey(remote.workspaceId);
      this.emit({ revision: remote.revision, updatedAt: remote.updatedAt, workspaceId: remote.workspaceId });
      const recovered = this.recoverDraft(remote.workspaceId);
      if (recovered.draft) {
        this.pending = recovered.draft;
        this.emit({ state: this.pending.state, loaded: true });
        if (!recovered.multiple && this.pending.requestState && remote.state && remote.revision === this.pending.baseRevision + 1 && sameState(remote.state, this.pending.requestState)) {
          const latest = this.pending.state;
          if (sameState(latest, remote.state)) {
            this.pending = null;
            this.options.storage().removeItem(this.cacheKey!);
            this.clearRecoveredCopy();
            this.emit({ state: remote.state, status: "ready", message: "已核对数据库：上次提交已保存。" });
            return;
          }
          this.pending = this.newPending(latest);
          if (!this.persist()) return;
          this.clearRecoveredCopy();
          this.emit({ status: "pending", message: "已确认上一批修改保存成功，正在补交本页后续修改。" });
          this.schedule();
          return;
        }
        if (this.pending.baseRevision !== remote.revision || recovered.multiple) {
          this.blocked = true;
          this.persist();
          this.emit({ status: "conflict", message: recovered.multiple ? "检测到其他页面的待保存草稿，已保留供核对，未自动提交。请先导出备份，再载入数据库版本。" : "已恢复本页待保存草稿，但数据库版本已变化。未自动覆盖任何一方。" });
          return;
        }
        if (!this.persist()) return;
        this.emit({ status: "pending", message: "已恢复同一工作空间的待保存草稿，准备继续保存。" });
        this.schedule();
        return;
      }
      if (remote.state) {
        this.pending = null;
        this.rawBackup = null;
        this.emit({ state: remote.state, loaded: true, status: "ready", message: "数据已载入。" });
        return;
      }
      const storage = this.options.storage();
      const legacy = storage.getItem(LEGACY_STATE_KEY);
      const migrated = storage.getItem(LEGACY_MIGRATION_KEY);
      let initial = createInitialState();
      if (legacy && !migrated) {
        this.rawBackup = legacy;
        if (storage.getItem(LEGACY_BACKUP_KEY) === null) storage.setItem(LEGACY_BACKUP_KEY, legacy);
        initial = parseStoredState(legacy);
        this.rawBackup = null;
      }
      this.pending = this.newPending(initial);
      this.pending.legacyImport = Boolean(legacy && !migrated);
      this.emit({ state: initial, loaded: true, status: "pending", message: legacy && !migrated ? "旧浏览器数据已备份，正在首次导入数据存储。" : "数据存储为空，正在保存初始演示数据。" });
      if (!this.persist()) return;
      if (legacy && !migrated) storage.setItem(LEGACY_MIGRATION_KEY, JSON.stringify({ workspaceId: remote.workspaceId, at: new Date().toISOString() }));
      this.rawBackup = null;
      this.schedule();
    } catch (error) {
      if (!this.active || generation !== this.generation) return;
      this.blocked = true;
      const unauthorized = Boolean((error as { unauthorized?: boolean })?.unauthorized);
      this.emit({ status: unauthorized ? "unauthorized" : this.rawBackup ? "conflict" : "error", message: error instanceof Error ? error.message : "连接失败，请重试。" });
    }
  }

  update(action: DemoState | ((current: DemoState) => DemoState)) {
    if (!this.snapshot.loaded || !this.remote) return;
    const next = typeof action === "function" ? action(this.snapshot.state) : action;
    if (next === this.snapshot.state) return;
    this.pending = this.pending ? { ...this.pending, state: next, updatedAt: new Date().toISOString() } : this.newPending(next);
    this.emit({ state: next });
    if (!this.persist()) return;
    if (this.blocked) return;
    this.emit({ status: this.running ? "saving" : "pending", message: this.running ? "正在保存；新的修改已排队。" : "修改已保留在本页，等待保存。" });
    this.schedule();
  }

  async flush() {
    this.stopTimer();
    if (!this.active || !this.pending || this.blocked || this.running) return;
    this.running = true;
    const generation = this.generation;
    this.pending = { ...this.pending, requestState: this.pending.requestState ?? this.pending.state };
    if (!this.persist()) { this.running = false; return; }
    const request = this.pending;
    this.emit({ status: "saving", message: "正在保存到数据存储…" });
    try {
      if (request.legacyImport) this.options.storage().setItem(LEGACY_MIGRATION_KEY, JSON.stringify({ workspaceId: request.workspaceId, at: new Date().toISOString() }));
      const response = await this.request({ method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: request.requestState, baseRevision: request.baseRevision, mutationId: request.mutationId, workspaceId: request.workspaceId }) });
      if (!this.active || generation !== this.generation) return;
      if (response.status === 401) {
        this.blocked = true;
        this.emit({ status: "unauthorized", message: "登录状态已失效。修改仍保存在待保存草稿中，请重新登录后重试。" });
        return;
      }
      const body: unknown = await response.json().catch(() => null);
      const failure = body && typeof body === "object" ? body as { code?: unknown; error?: unknown } : {};
      if (response.status === 409 || (response.status === 403 && failure.code === "WORKSPACE_MISMATCH")) {
        this.blocked = true;
        this.emit({ status: "conflict", message: response.status === 403 ? "当前登录工作空间已改变。本页草稿未提交到其他账户，请先导出备份，再载入当前账户的数据库版本。" : "另一页面已更新数据库。本页修改仍保留，未覆盖数据库；请先导出备份，再选择载入数据库版本。" });
        return;
      }
      if (!response.ok) {
        if (response.status === 400 || response.status === 413 || response.status === 422) {
          this.pending = this.newPending(this.pending!.state);
          this.persist();
        }
        throw new Error(response.status === 413 ? "数据超过存储容量限制，尚未保存。请下载完整备份并减少数据后重试。" : typeof failure.error === "string" ? failure.error : "保存失败，请检查网络或本地服务后重试。");
      }
      const remote = envelopeFrom(body);
      if (remote.workspaceId !== request.workspaceId || !remote.state || remote.revision <= request.baseRevision) throw new Error("保存响应的工作空间或版本异常，本页备份仍保留，请重试。");
      this.remote = remote;
      const latest = this.pending!.state;
      if (sameState(latest, request.requestState!)) {
        this.pending = null;
        let message = "所有修改已保存。";
        try { this.options.storage().removeItem(this.cacheKey!); this.clearRecoveredCopy(); } catch { message = "数据库已保存，但本地待保存备份未能清理；刷新后请核对版本。"; }
        this.emit({ state: remote.state, status: "ready", message, revision: remote.revision, updatedAt: remote.updatedAt });
      } else {
        this.pending = this.newPending(latest);
        this.emit({ revision: remote.revision, updatedAt: remote.updatedAt });
        if (!this.persist()) return;
        this.emit({ status: "pending", message: "前一批修改已保存，正在继续保存最新修改。" });
      }
    } catch (error) {
      if (!this.active || generation !== this.generation) return;
      this.blocked = true;
      this.emit({ status: "error", message: error instanceof Error ? error.message : "保存失败，本页修改已保留，请重试。" });
    } finally {
      if (generation === this.generation) {
        this.running = false;
        if (!this.blocked && this.pending) this.schedule();
      }
    }
  }

  async retry() {
    if (this.snapshot.status === "conflict") return;
    if (!this.snapshot.loaded) { await this.start(); return; }
    if (this.running || this.snapshot.status === "loading") return;
    this.blocked = false;
    if (this.pending) await this.flush();
    else await this.start();
  }

  async loadDatabaseVersion() {
    if (this.running || this.snapshot.status === "loading") return;
    this.stopTimer();
    this.blocked = true;
    const generation = ++this.generation;
    const wasLoaded = this.snapshot.loaded;
    this.emit({ loaded: false, status: "loading", message: "正在载入数据库版本，本页内容将在读取成功后替换。" });
    try {
      const remote = await this.readRemote();
      if (!this.active || generation !== this.generation) return;
      const oldKey = this.cacheKey;
      const storage = this.options.storage();
      if (oldKey) storage.removeItem(oldKey);
      this.clearRecoveredCopy();
      this.remote = remote;
      this.setCacheKey(remote.workspaceId);
      this.rawBackup = null;
      this.pending = remote.state ? null : this.newPending(createInitialState());
      this.blocked = false;
      this.emit({ state: remote.state ?? this.pending!.state, loaded: true, status: remote.state ? "ready" : "pending", message: remote.state ? "已载入数据库版本，本页未保存修改已放弃。" : "数据库为空，正在保存初始演示数据。", revision: remote.revision, updatedAt: remote.updatedAt, workspaceId: remote.workspaceId });
      if (this.pending && this.persist()) this.schedule();
    } catch (error) {
      if (!this.active || generation !== this.generation) return;
      this.emit({ loaded: wasLoaded, status: "conflict", message: error instanceof Error ? error.message : "数据库版本读取失败，本页内容仍保留。" });
    }
  }

  exportBackup(): string { return this.rawBackup ?? JSON.stringify(this.snapshot.state, null, 2); }
}
