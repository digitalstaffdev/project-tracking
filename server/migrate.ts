import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import process from "node:process";
import type { Pool } from "pg";
import { loadEnvFile } from "./env.ts";
import { configurePg, createPool } from "./postgres.ts";

const migrationDir = join(dirname(fileURLToPath(import.meta.url)), "migrations");

export async function migrate(pool: Pool): Promise<string[]> {
  const applied: string[] = [];
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const files = readdirSync(migrationDir)
      .filter((name) => name.endsWith(".sql"))
      .sort();
    for (const file of files) {
      const existing = await client.query("SELECT 1 FROM schema_migrations WHERE id = $1", [file]);
      if (existing.rowCount) continue;
      const sql = readFileSync(join(migrationDir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [file]);
        await client.query("COMMIT");
        applied.push(file);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    client.release();
  }
  return applied;
}

function runningAsScript(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (runningAsScript()) {
  loadEnvFile();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("Set DATABASE_URL. Copy .env.example to .env and start Postgres with docker compose up -d.");
    process.exit(1);
  }
  configurePg();
  const pool = createPool(databaseUrl);
  try {
    const applied = await migrate(pool);
    console.log(applied.length ? `Applied ${applied.join(", ")}` : "Migrations already applied.");
  } finally {
    await pool.end();
  }
}
