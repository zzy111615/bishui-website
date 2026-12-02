import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { handlePublicationRequest } from "../../../../lib/server/publication-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handlePublicationRequest(request, { db: env.DB, getIdentity: getChatGPTUser, adminConfig: env });
}

export async function POST(request: Request) {
  return handlePublicationRequest(request, { db: env.DB, getIdentity: getChatGPTUser, adminConfig: env });
}
