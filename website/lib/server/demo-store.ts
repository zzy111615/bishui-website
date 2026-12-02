import { parseStoredState, type DemoState } from "../demo.ts";

export const MAX_DEMO_BODY_BYTES = 8 * 1024 * 1024;
export const MAX_DEMO_CONTENT_BYTES = 1_800_000;
const CONTENT_PREFIX = "gzip-base64:v1:";

export interface DemoStatement {
  bind(...values: unknown[]): DemoStatement;
  first<T>(): Promise<T | null>;
}

export interface DemoDatabase {
  prepare(sql: string): DemoStatement;
}

export type DemoEnvelope = { state: DemoState | null; revision: number; updatedAt: string | null; workspaceId: string };
export type DemoWrite = { state: DemoState; baseRevision: number; mutationId: string; workspaceId: string };
type WorkspaceRow = { workspaceId: string; content: string; revision: number; updatedAt: string; mutationId: string; mutationHash: string };

export class DemoStoreError extends Error {
  status: number;
  code: string;
  current?: DemoEnvelope;

  constructor(status: number, code: string, message: string, current?: DemoEnvelope) {
    super(message);
    this.name = "DemoStoreError";
    this.status = status;
    this.code = code;
    this.current = current;
  }
}

export async function readBoundedBytes(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      length += result.value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new DemoStoreError(413, "PAYLOAD_TOO_LARGE", "演示记录过大，请先下载完整备份并减少数据量后再保存。");
      }
      chunks.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}

function exactObject(value: unknown, keys: string[], label: string): asserts value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new DemoStoreError(400, "INVALID_PAYLOAD", `${label}必须是 JSON 对象。`);
  const actual = Object.keys(value);
  if (actual.length !== keys.length || actual.some((key) => !keys.includes(key))) throw new DemoStoreError(400, "INVALID_PAYLOAD", `${label}包含缺失或不支持的字段。`);
}

export function validateDemoState(value: unknown): DemoState {
  exactObject(value, ["version", "observations", "tasks", "notices", "audit"], "演示状态");
  const shapes: Record<string, string[]> = {
    observations: ["id", "waterId", "taskId", "boatId", "zoneId", "category", "confidence", "observedAt", "receivedAt", "source", "reviewed", "collected"],
    tasks: ["id", "waterId", "zoneId", "title", "status", "createdAt", "completedAt", "observationIds"],
    notices: ["waterId", "draft", "published", "publishedAt"],
    audit: ["id", "at", "action", "eventId"],
  };
  for (const [name, keys] of Object.entries(shapes)) {
    const entries = value[name];
    if (!Array.isArray(entries)) throw new DemoStoreError(400, "INVALID_PAYLOAD", `${name}必须是数组。`);
    for (const entry of entries) exactObject(entry, keys, name);
  }
  try { return parseStoredState(JSON.stringify(value)); }
  catch { throw new DemoStoreError(400, "INVALID_STATE", "演示数据校验失败，请检查水域、事件、任务关联与字段值。"); }
}

export function validateDemoWrite(value: unknown): DemoWrite {
  exactObject(value, ["state", "baseRevision", "mutationId", "workspaceId"], "保存请求");
  if (!Number.isSafeInteger(value.baseRevision) || (value.baseRevision as number) < 0 || (value.baseRevision as number) >= Number.MAX_SAFE_INTEGER) throw new DemoStoreError(400, "INVALID_PAYLOAD", "baseRevision 必须是有效的非负整数。");
  if (typeof value.mutationId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value.mutationId)) throw new DemoStoreError(400, "INVALID_PAYLOAD", "mutationId 须为 1～128 位字母、数字、点、下划线、冒号或短横线。");
  if (typeof value.workspaceId !== "string" || !value.workspaceId.trim() || value.workspaceId.length > 512) throw new DemoStoreError(400, "INVALID_PAYLOAD", "workspaceId 必须是读取服务端存档时返回的有效工作空间标识。");
  return { state: validateDemoState(value.state), baseRevision: value.baseRevision as number, mutationId: value.mutationId, workspaceId: value.workspaceId };
}

function validateWorkspaceId(workspaceId: string) {
  if (typeof workspaceId !== "string" || !workspaceId.trim() || workspaceId.length > 512) throw new DemoStoreError(401, "UNAUTHENTICATED", "请先登录后再访问演示存档。");
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
}

async function encodeState(state: DemoState): Promise<{ content: string; hash: string }> {
  const raw = JSON.stringify(state);
  const bytes = new TextEncoder().encode(raw);
  if (bytes.length > MAX_DEMO_BODY_BYTES) throw new DemoStoreError(413, "PAYLOAD_TOO_LARGE", "演示记录过大，请先下载完整备份并减少数据量后再保存。");
  const compressed = await readBoundedBytes(new Blob([raw]).stream().pipeThrough(new CompressionStream("gzip")), MAX_DEMO_CONTENT_BYTES);
  const content = CONTENT_PREFIX + base64(compressed);
  if (content.length > MAX_DEMO_CONTENT_BYTES) throw new DemoStoreError(413, "PAYLOAD_TOO_LARGE", "压缩后的演示记录超出数据库容量，请先下载完整备份并减少数据量。");
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { content, hash };
}

async function decodeState(content: string): Promise<DemoState> {
  try {
    if (typeof content !== "string" || content.length > MAX_DEMO_CONTENT_BYTES || !content.startsWith(CONTENT_PREFIX)) throw new Error("encoding");
    const encoded = content.slice(CONTENT_PREFIX.length);
    if (!encoded.length || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new Error("base64");
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const unpacked = await readBoundedBytes(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")), MAX_DEMO_BODY_BYTES);
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(unpacked);
    return validateDemoState(JSON.parse(raw));
  } catch {
    throw new DemoStoreError(500, "STORED_STATE_INVALID", "服务端存档暂时无法读取，原存档未被覆盖。请保留本地备份并联系维护人员。");
  }
}

const COLUMNS = "workspace_id AS workspaceId, content, revision, updated_at AS updatedAt, mutation_id AS mutationId, mutation_hash AS mutationHash";

async function readRow(db: DemoDatabase, workspaceId: string): Promise<WorkspaceRow | null> {
  return db.prepare(`SELECT ${COLUMNS} FROM demo_workspaces WHERE workspace_id = ?`).bind(workspaceId).first<WorkspaceRow>();
}

async function envelope(row: WorkspaceRow | null, workspaceId: string): Promise<DemoEnvelope> {
  if (!row) return { state: null, revision: 0, updatedAt: null, workspaceId };
  if (row.workspaceId !== workspaceId || !Number.isSafeInteger(row.revision) || row.revision < 1 || !Number.isFinite(Date.parse(row.updatedAt))) throw new DemoStoreError(500, "STORED_STATE_INVALID", "服务端存档暂时无法读取，原存档未被覆盖。");
  return { state: await decodeState(row.content), revision: row.revision, updatedAt: row.updatedAt, workspaceId };
}

export async function getDemoWorkspace(db: DemoDatabase, workspaceId: string): Promise<DemoEnvelope> {
  validateWorkspaceId(workspaceId);
  return envelope(await readRow(db, workspaceId), workspaceId);
}

async function existingWriteResult(row: WorkspaceRow | null, workspaceId: string, mutationId: string, hash: string): Promise<DemoEnvelope> {
  const current = await envelope(row, workspaceId);
  if (row?.mutationId === mutationId) {
    if (row.mutationHash !== hash) throw new DemoStoreError(409, "MUTATION_ID_REUSE", "同一保存编号不能用于不同数据，请刷新状态后重新保存。", current);
    return current;
  }
  throw new DemoStoreError(409, "CONFLICT", "服务端存档已有更新，请核对最新记录后再保存。", current);
}

export async function saveDemoWorkspace(db: DemoDatabase, workspaceId: string, payload: unknown, now = () => new Date().toISOString()): Promise<DemoEnvelope> {
  validateWorkspaceId(workspaceId);
  const input = validateDemoWrite(payload);
  if (input.workspaceId !== workspaceId) throw new DemoStoreError(403, "WORKSPACE_MISMATCH", "登录身份已变化，请重新载入当前身份的存档后再保存。");
  const encoded = await encodeState(input.state);
  const original = await readRow(db, workspaceId);
  const current = await envelope(original, workspaceId);
  if (original?.mutationId === input.mutationId) return existingWriteResult(original, workspaceId, input.mutationId, encoded.hash);
  if (current.revision !== input.baseRevision) throw new DemoStoreError(409, "CONFLICT", "服务端存档已有更新，请核对最新记录后再保存。", current);
  const updatedAt = now();
  const values = [encoded.content, input.baseRevision + 1, updatedAt, input.mutationId, encoded.hash];
  const written = original
    ? await db.prepare(`UPDATE demo_workspaces SET content = ?, revision = ?, updated_at = ?, mutation_id = ?, mutation_hash = ? WHERE workspace_id = ? AND revision = ? RETURNING ${COLUMNS}`).bind(...values, workspaceId, input.baseRevision).first<WorkspaceRow>()
    : await db.prepare(`INSERT INTO demo_workspaces (content, revision, updated_at, mutation_id, mutation_hash, workspace_id) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(workspace_id) DO NOTHING RETURNING ${COLUMNS}`).bind(...values, workspaceId).first<WorkspaceRow>();
  if (written) return envelope(written, workspaceId);
  return existingWriteResult(await readRow(db, workspaceId), workspaceId, input.mutationId, encoded.hash);
}
