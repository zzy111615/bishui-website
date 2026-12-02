import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { handleDemoStateRequest } from "../../../../lib/server/demo-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleDemoStateRequest(request, { db: env.DB, getIdentity: getChatGPTUser, adminConfig: env });
}

export async function PUT(request: Request) {
  return handleDemoStateRequest(request, { db: env.DB, getIdentity: getChatGPTUser, adminConfig: env });
}
