declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    BISHUI_ADMIN_EMAILS?: string;
    BISHUI_ADMIN_USER_IDS?: string;
  }
}
