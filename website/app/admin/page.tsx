import { env } from "cloudflare:workers";
import { ShieldCheck } from "lucide-react";
import Dashboard from "../dashboard";
import { chatGPTSignOutPath, requireChatGPTUser } from "../chatgpt-auth";
import { isAdminIdentity } from "../../lib/server/admin-access";
import "../../components/public-site.css";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireChatGPTUser("/admin");
  if (!isAdminIdentity(user, env)) {
    return <main className="public-site public-access"><section className="public-empty"><ShieldCheck size={42} strokeWidth={1.4} /><h1>此账号暂无管理权限</h1><p>你已登录，但尚未获授网站管理权限。可以返回公众页面查看地图、统计和已发布提示。</p><a className="public-primary-button" href="/">查看公众页面</a><a className="public-text-button" href={chatGPTSignOutPath("/admin")} target="_top">退出并更换账号</a></section></main>;
  }
  return <Dashboard />;
}
