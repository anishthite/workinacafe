interface CloudflareEnv {
  DB: import("@cloudflare/workers-types").D1Database;
  /** Unlocks /admin and salts visitor hashes. Set with "wrangler secret put ADMIN_TOKEN". */
  ADMIN_TOKEN?: string;
}
