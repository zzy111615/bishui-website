import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configureToolEnvironment } from "./tool-environment.mjs";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));

export function applyLocalMigrations() {
  const hosting = JSON.parse(readFileSync(path.join(projectRoot, ".openai/hosting.json"), "utf8"));
  if (!hosting.d1) return;
  const migrations = path.join(projectRoot, "drizzle");
  if (!existsSync(path.join(migrations, "meta/_journal.json"))) {
    throw new Error("Database migrations are missing. Run npm run db:generate first.");
  }
  configureToolEnvironment(projectRoot);
  const configDirectory = path.join(projectRoot, ".sites-runtime/db-migrations");
  mkdirSync(configDirectory, { recursive: true });
  const configFile = path.join(configDirectory, "wrangler.json");
  writeFileSync(configFile, JSON.stringify({
    name: "bishui-local-migrations",
    compatibility_date: "2026-05-15",
    d1_databases: [{
      binding: hosting.d1,
      database_name: "site-creator-d1",
      database_id: "00000000-0000-4000-8000-000000000000",
      migrations_dir: migrations,
    }],
  }, null, 2));
  const result = spawnSync(process.execPath, [
    "--import", new URL("./sites-env.mjs", import.meta.url).href,
    path.join(projectRoot, "node_modules/wrangler/bin/wrangler.js"),
    "d1", "migrations", "apply", hosting.d1, "--local",
    "--config", configFile,
    "--persist-to", path.join(projectRoot, ".wrangler/state"),
  ], { cwd: projectRoot, stdio: "inherit", env: { ...process.env, CI: "true" } });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Local database migration failed. Existing data was not reset.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  applyLocalMigrations();
}
