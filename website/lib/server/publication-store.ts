import { CATEGORIES, WATER_BODIES } from "../demo.ts";
import { createPublicSnapshot, type PublicEnvelope, type PublicSnapshot, type PublicSummary } from "../public-snapshot.ts";
import { DemoStoreError, getDemoWorkspace, type DemoDatabase } from "./demo-store.ts";

type PublicationRow = { content: string | null; revision: number; updatedAt: string };
export type PublicationWrite = { action: "publish"; baseRevision: number; sourceRevision: number; workspaceId: string } | { action: "withdraw"; baseRevision: number };
const COLUMNS = "content, revision, updated_at AS updatedAt";

export class PublicationConflict extends Error {
  current: PublicEnvelope;
  constructor(current: PublicEnvelope) {
    super("公众版本已被更新，请刷新发布状态后重试。");
    this.current = current;
  }
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid object");
  return value as Record<string, unknown>;
}

function date(value: unknown): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new Error("invalid date");
  return value;
}

function count(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error("invalid count");
  return value as number;
}

function summary(value: unknown): PublicSummary {
  const item = object(value);
  const categories = object(item.byCategory);
  return {
    total: count(item.total), reviewed: count(item.reviewed), pendingReview: count(item.pendingReview),
    collected: count(item.collected), pending: count(item.pending),
    byCategory: Object.fromEntries(CATEGORIES.map(category => [category, count(categories[category])])) as PublicSummary["byCategory"],
    bottles: count(item.bottles), cups: count(item.cups), unknown: count(item.unknown),
  };
}

function parseSnapshot(content: string): PublicSnapshot {
  const item = object(JSON.parse(content));
  const period = object(item.period);
  if (item.version !== 1 || period.days !== 7 || !Array.isArray(item.waters) || item.waters.length !== WATER_BODIES.length) throw new Error("invalid snapshot");
  const waters = item.waters.map((raw, index) => {
    const water = object(raw);
    const profile = WATER_BODIES[index];
    if (water.waterId !== profile.id || !Array.isArray(water.zones) || water.zones.length !== profile.zones.length || !Array.isArray(water.trend) || water.trend.length !== 7) throw new Error("invalid water");
    let notice: { text: string; publishedAt: string } | null = null;
    if (water.notice !== null) {
      const value = object(water.notice);
      if (typeof value.text !== "string") throw new Error("invalid notice");
      notice = { text: value.text, publishedAt: date(value.publishedAt) };
    }
    return {
      waterId: profile.id,
      summary: summary(water.summary),
      zones: water.zones.map((rawZone, zoneIndex) => {
        const zone = object(rawZone);
        if (zone.zoneId !== profile.zones[zoneIndex].id) throw new Error("invalid zone");
        return { zoneId: profile.zones[zoneIndex].id, summary: summary(zone.summary) };
      }),
      trend: water.trend.map(rawPoint => {
        const point = object(rawPoint);
        if (typeof point.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(point.date) || typeof point.label !== "string") throw new Error("invalid trend");
        return { date: point.date, label: point.label, total: count(point.total), collected: count(point.collected) };
      }),
      notice,
    };
  });
  return { version: 1, publishedAt: date(item.publishedAt), period: { days: 7, start: date(period.start), end: date(period.end) }, waters };
}

function envelope(row: PublicationRow | null): PublicEnvelope {
  if (!row) return { snapshot: null, revision: 0 };
  try {
    if (!Number.isSafeInteger(row.revision) || row.revision < 1) throw new Error("invalid revision");
    date(row.updatedAt);
    return { snapshot: row.content === null ? null : parseSnapshot(row.content), revision: row.revision };
  } catch {
    throw new DemoStoreError(500, "PUBLICATION_INVALID", "公众展示数据暂时无法读取，请稍后重试。");
  }
}

export async function readPublication(db: DemoDatabase): Promise<PublicEnvelope> {
  return envelope(await db.prepare(`SELECT ${COLUMNS} FROM public_site_publication WHERE id = 'main'`).first<PublicationRow>());
}

export function validatePublicationWrite(payload: unknown): PublicationWrite {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new DemoStoreError(400, "INVALID_PAYLOAD", "发布请求必须是 JSON 对象。");
  const input = payload as Record<string, unknown>;
  if (input.action !== "publish" && input.action !== "withdraw") throw new DemoStoreError(400, "INVALID_PAYLOAD", "请选择发布或撤下操作。");
  const expected = input.action === "publish" ? ["action", "baseRevision", "sourceRevision", "workspaceId"] : ["action", "baseRevision"];
  if (Object.keys(input).length !== expected.length || Object.keys(input).some(key => !expected.includes(key))) throw new DemoStoreError(400, "INVALID_PAYLOAD", "发布请求包含缺失或不支持的字段。");
  if (!Number.isSafeInteger(input.baseRevision) || (input.baseRevision as number) < 0 || (input.baseRevision as number) >= Number.MAX_SAFE_INTEGER) throw new DemoStoreError(400, "INVALID_PAYLOAD", "公众版本号无效。");
  if (input.action === "withdraw") return { action: "withdraw", baseRevision: input.baseRevision as number };
  if (!Number.isSafeInteger(input.sourceRevision) || (input.sourceRevision as number) < 1 || (input.sourceRevision as number) >= Number.MAX_SAFE_INTEGER) throw new DemoStoreError(400, "INVALID_PAYLOAD", "请等待管理数据保存后再发布。");
  if (typeof input.workspaceId !== "string" || !input.workspaceId.trim() || input.workspaceId.length > 512) throw new DemoStoreError(400, "INVALID_PAYLOAD", "请重新载入管理存档后再发布。");
  return { action: "publish", baseRevision: input.baseRevision as number, sourceRevision: input.sourceRevision as number, workspaceId: input.workspaceId };
}

export async function writePublication(db: DemoDatabase, workspaceId: string, input: PublicationWrite, now = () => new Date().toISOString()): Promise<PublicEnvelope> {
  if (input.action === "publish" && input.workspaceId !== workspaceId) throw new DemoStoreError(403, "WORKSPACE_MISMATCH", "登录身份已变化，请重新载入当前身份的管理存档后再发布。");
  const current = await readPublication(db);
  if (current.revision !== input.baseRevision) throw new PublicationConflict(current);
  const updatedAt = now();
  let content: string | null = null;
  if (input.action === "publish") {
    const source = await getDemoWorkspace(db, workspaceId);
    if (!source.state || source.revision !== input.sourceRevision) throw new DemoStoreError(409, "SOURCE_CONFLICT", "管理数据已有变化，请等待保存完成并刷新发布状态后重试。");
    content = JSON.stringify(createPublicSnapshot(source.state, updatedAt));
  }
  const sourceCondition = input.action === "publish" ? " AND EXISTS (SELECT 1 FROM demo_workspaces WHERE workspace_id = ? AND revision = ?)" : "";
  const sourceValues = input.action === "publish" ? [workspaceId, input.sourceRevision] : [];
  const row = current.revision === 0
    ? await db.prepare(`INSERT INTO public_site_publication (id, content, revision, updated_at) SELECT 'main', ?, ?, ? WHERE 1 = 1${sourceCondition} ON CONFLICT(id) DO NOTHING RETURNING ${COLUMNS}`).bind(content, 1, updatedAt, ...sourceValues).first<PublicationRow>()
    : await db.prepare(`UPDATE public_site_publication SET content = ?, revision = ?, updated_at = ? WHERE id = 'main' AND revision = ?${sourceCondition} RETURNING ${COLUMNS}`).bind(content, current.revision + 1, updatedAt, current.revision, ...sourceValues).first<PublicationRow>();
  if (row) return envelope(row);
  const latest = await readPublication(db);
  if (latest.revision !== input.baseRevision) throw new PublicationConflict(latest);
  throw new DemoStoreError(409, "SOURCE_CONFLICT", "管理数据已在发布期间更新，请刷新后重新发布。");
}
