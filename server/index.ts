import process from "node:process";
import { createApp } from "./app.ts";
import { loadEnvFile } from "./env.ts";
import { createHttpServer } from "./http.ts";
import { migrate } from "./migrate.ts";
import { configurePg, createPool, createPostgresStores } from "./postgres.ts";
import { twilioSender } from "./twilio.ts";

loadEnvFile();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Set DATABASE_URL. Copy .env.example to .env and start Postgres with docker compose up -d.");
  process.exit(1);
}

configurePg();
const pool = createPool(databaseUrl);
await migrate(pool);

const stores = createPostgresStores(pool);
const handle = createApp({
  tracker: stores.tracker,
  auth: stores.auth,
  now: () => new Date().toISOString(),
  allowRegistration: process.env.ALLOW_REGISTRATION !== "false",
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
  secureCookies: process.env.NODE_ENV === "production",
  sendSms: twilioSender(process.env),
});

const port = Number(process.env.PORT ?? 3001);
const server = createHttpServer(handle);
server.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

async function shutdown(): Promise<void> {
  server.close();
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
