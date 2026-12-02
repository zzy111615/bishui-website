import { parseStoredState, type DemoState } from "./demo.ts";
import type { StorageSnapshot } from "./demo-storage-client.ts";

export const BROWSER_DEMO_STORAGE_KEY = "bishui-static-demo-v1";
type BrowserStorage = Pick<Storage, "getItem" | "setItem">;

export class BrowserDemoStore {
  snapshot: StorageSnapshot;
  private readonly storage: () => BrowserStorage;
  private readonly listeners = new Set<(snapshot: StorageSnapshot) => void>();
  private started = false;
  private dirty = false;

  constructor(initialState: DemoState, storage: () => BrowserStorage) {
    this.storage = storage;
    this.snapshot = {
      state: parseStoredState(JSON.stringify(initialState)), loaded: false, status: "loading",
      message: "正在载入浏览器演示…", revision: 0, updatedAt: null, workspaceId: null, hasPending: false,
    };
  }

  subscribe(listener: (snapshot: StorageSnapshot) => void) {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => { this.listeners.delete(listener); };
  }

  private emit(change: Partial<StorageSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of this.listeners) listener(this.snapshot);
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.load();
  }

  private load() {
    let raw: string | null = null;
    try {
      raw = this.storage().getItem(BROWSER_DEMO_STORAGE_KEY);
      const state = raw === null ? this.snapshot.state : parseStoredState(raw);
      this.emit({ state, loaded: true, status: "ready", hasPending: false, message: "访客演示 · 仅当前浏览器保存。演示操作只影响当前浏览器；云端不保存。" });
    } catch {
      this.emit({ loaded: true, status: "error", hasPending: this.dirty, message: raw === null
        ? "无法读取浏览器存储，当前仅在内存中演示。关闭页面前可导出完整备份；云端不保存。"
        : "此浏览器的演示缓存未通过校验，原缓存已保留。当前使用初始示例；可导出本页备份，新操作会尝试保存到此浏览器。" });
    }
  }

  update(action: DemoState | ((current: DemoState) => DemoState)) {
    if (!this.snapshot.loaded) return;
    const state = typeof action === "function" ? action(this.snapshot.state) : action;
    const validated = parseStoredState(JSON.stringify(state));
    this.dirty = true;
    this.emit({ state: validated, revision: this.snapshot.revision + 1, hasPending: true });
    this.persist();
  }

  private persist() {
    try {
      this.storage().setItem(BROWSER_DEMO_STORAGE_KEY, JSON.stringify(this.snapshot.state));
      this.dirty = false;
      this.emit({ status: "ready", hasPending: false, updatedAt: new Date().toISOString(), message: "演示修改已保存在当前浏览器。演示操作只影响当前浏览器；云端不保存。" });
    } catch {
      this.emit({ status: "error", hasPending: true, message: "无法保存到浏览器，修改仅保留在本页内存中。请导出完整备份，或恢复浏览器存储后重试；云端不保存。" });
    }
  }

  async retry() { if (this.dirty) this.persist(); else this.load(); }

  async loadDatabaseVersion() { await this.retry(); }

  exportBackup() { return JSON.stringify(this.snapshot.state, null, 2); }
}
