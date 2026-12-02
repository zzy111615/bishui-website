import { isAdminIdentity } from "./admin-access.ts";
import { assertSameOrigin, type DemoApiDependencies } from "./demo-api.ts";
import { DemoStoreError, getDemoWorkspace, readBoundedBytes, type DemoDatabase } from "./demo-store.ts";
import { PublicationConflict, readPublication, validatePublicationWrite, writePublication } from "./publication-store.ts";

const MAX_PUBLICATION_BODY_BYTES = 2048;

function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Vary": "Cookie, Origin" } });
}

function failure(error: unknown): Response {
  if (error instanceof PublicationConflict) return json({ error: error.message, code: "PUBLICATION_CONFLICT", ...error.current }, 409);
  if (error instanceof DemoStoreError) return json({ error: error.message, code: error.code }, error.status);
  return json({ error: "公众发布服务暂时不可用，请稍后重试。", code: "STORAGE_ERROR" }, 500);
}

export async function handlePublicSiteRequest(request: Request, dependencies: { db?: DemoDatabase }): Promise<Response> {
  try {
    if (request.method !== "GET") return json({ error: "公众接口仅供读取。", code: "METHOD_NOT_ALLOWED" }, 405);
    if (!dependencies.db) return json({ error: "公众展示存储尚未就绪。", code: "STORAGE_UNAVAILABLE" }, 503);
    return json(await readPublication(dependencies.db));
  } catch (error) { return failure(error); }
}

export async function handlePublicationRequest(request: Request, dependencies: DemoApiDependencies): Promise<Response> {
  try {
    const user = await dependencies.getIdentity();
    if (!user?.userId?.trim() || user.userId.length > 512) return json({ error: "请先登录后管理公众内容。", code: "UNAUTHENTICATED" }, 401);
    if (!isAdminIdentity(user, dependencies.adminConfig ?? {})) return json({ error: "当前账号没有管理权限，请联系网站管理员。", code: "ADMIN_REQUIRED" }, 403);
    if (request.method !== "GET" && request.method !== "POST") return json({ error: "请求方法不受支持。", code: "METHOD_NOT_ALLOWED" }, 405);
    if (!dependencies.db) return json({ error: "公众展示存储尚未就绪。", code: "STORAGE_UNAVAILABLE" }, 503);
    if (request.method === "GET") {
      const publication = await readPublication(dependencies.db);
      const source = await getDemoWorkspace(dependencies.db, user.userId);
      return json({ ...publication, sourceRevision: source.revision, sourceWorkspaceId: user.userId });
    }
    assertSameOrigin(request);
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "")) throw new DemoStoreError(415, "UNSUPPORTED_MEDIA_TYPE", "请使用 application/json 提交发布请求。");
    const length = request.headers.get("Content-Length");
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_PUBLICATION_BODY_BYTES)) throw new DemoStoreError(413, "PAYLOAD_TOO_LARGE", "发布请求过大。");
    if (!request.body) throw new DemoStoreError(400, "INVALID_PAYLOAD", "发布请求不能为空。");
    const bytes = await readBoundedBytes(request.body, MAX_PUBLICATION_BODY_BYTES);
    let payload: unknown;
    try { payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
    catch { throw new DemoStoreError(400, "INVALID_JSON", "发布请求不是有效的 UTF-8 JSON。"); }
    const input = validatePublicationWrite(payload);
    const publication = await writePublication(dependencies.db, user.userId, input, dependencies.now);
    const source = await getDemoWorkspace(dependencies.db, user.userId);
    return json({ ...publication, sourceRevision: source.revision, sourceWorkspaceId: user.userId });
  } catch (error) { return failure(error); }
}
