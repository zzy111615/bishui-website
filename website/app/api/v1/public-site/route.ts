import { env } from "cloudflare:workers";
import { handlePublicSiteRequest } from "../../../../lib/server/publication-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handlePublicSiteRequest(request, { db: env.DB });
}
