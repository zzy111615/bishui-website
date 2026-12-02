import { DemoStoreError, getDemoWorkspace, MAX_DEMO_BODY_BYTES, readBoundedBytes, saveDemoWorkspace, type DemoDatabase } from "./demo-store.ts";
import { isAdminIdentity, type AdminAccessConfig, type AdminIdentity } from "./admin-access.ts";

export type DemoApiDependencies = { db?: DemoDatabase; getIdentity: () => Promise<AdminIdentity | null>; adminConfig?: AdminAccessConfig; now?: () => string };

function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Vary": "Cookie, Origin" } });
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("Origin");
  const site = request.headers.get("Sec-Fetch-Site");
  if (origin !== null) {
    if (origin !== new URL(request.url).origin || (site !== null && site !== "same-origin" && site !== "none")) throw new DemoStoreError(403, "ORIGIN_FORBIDDEN", "仅允许从当前网站保存演示数据。");
    return;
  }
  if (site !== "same-origin") throw new DemoStoreError(403, "ORIGIN_FORBIDDEN", "保存请求缺少有效的同源标识。");
}

export async function handleDemoStateRequest(request: Request, dependencies: DemoApiDependencies): Promise<Response> {
  try {
    const user = await dependencies.getIdentity();
    if (!user?.userId?.trim() || user.userId.length > 512) return json({ error: "请先登录后再访问演示存档。", code: "UNAUTHENTICATED" }, 401);
    if (!isAdminIdentity(user, dependencies.adminConfig ?? {})) return json({ error: "当前账号没有管理权限，请联系网站管理员。", code: "ADMIN_REQUIRED" }, 403);
    if (request.method !== "GET" && request.method !== "PUT") return json({ error: "请求方法不受支持。", code: "METHOD_NOT_ALLOWED" }, 405);
    if (!dependencies.db) return json({ error: "服务端存储尚未就绪，请保留本地备份。", code: "STORAGE_UNAVAILABLE" }, 503);
    if (request.method === "GET") return json(await getDemoWorkspace(dependencies.db, user.userId));
    assertSameOrigin(request);
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "")) throw new DemoStoreError(415, "UNSUPPORTED_MEDIA_TYPE", "请使用 application/json 提交演示数据。");
    const advertisedLength = request.headers.get("Content-Length");
    if (advertisedLength !== null && (!/^\d+$/.test(advertisedLength) || Number(advertisedLength) > MAX_DEMO_BODY_BYTES)) throw new DemoStoreError(413, "PAYLOAD_TOO_LARGE", "保存请求过大，请先下载完整备份并减少数据量。");
    if (!request.body) throw new DemoStoreError(400, "INVALID_PAYLOAD", "保存请求不能为空。");
    const bytes = await readBoundedBytes(request.body, MAX_DEMO_BODY_BYTES);
    let payload: unknown;
    try { payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
    catch { throw new DemoStoreError(400, "INVALID_JSON", "保存请求不是有效的 UTF-8 JSON。"); }
    return json(await saveDemoWorkspace(dependencies.db, user.userId, payload, dependencies.now));
  } catch (error) {
    if (error instanceof DemoStoreError) return json({ error: error.message, code: error.code, ...(error.current ? error.current : {}) }, error.status);
    return json({ error: "服务端存储暂时不可用，请稍后重试并保留本地备份。", code: "STORAGE_ERROR" }, 500);
  }
}
