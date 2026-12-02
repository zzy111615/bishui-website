export type AdminIdentity = { userId: string; email?: string };

export type AdminAccessConfig = {
  BISHUI_ADMIN_EMAILS?: string;
  BISHUI_ADMIN_USER_IDS?: string;
};

function allowlist(value: string | undefined): string[] {
  return typeof value === "string" ? value.split(/[,\n]/).map(item => item.trim()).filter(Boolean) : [];
}

export function isAdminIdentity(identity: AdminIdentity | null, config: AdminAccessConfig): boolean {
  if (!identity?.userId?.trim() || identity.userId.length > 512) return false;
  if (allowlist(config.BISHUI_ADMIN_USER_IDS).includes(identity.userId)) return true;
  const email = identity.email?.trim().toLowerCase();
  return !!email && allowlist(config.BISHUI_ADMIN_EMAILS).some(item => item.toLowerCase() === email);
}
