import process from "node:process";
import { loadEnvFile } from "./env.ts";
import { migrate } from "./migrate.ts";
import { withAccounts } from "./accounts.ts";
import { configurePg, createPool, createPostgresStores } from "./postgres.ts";
import { runReminders } from "./reminderRun.ts";
import { twilioSender } from "./twilio.ts";

loadEnvFile();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Set DATABASE_URL before sending reminders.");
  process.exit(1);
}

configurePg();
const pool = createPool(databaseUrl);
try {
  await migrate(pool);
  const stores = createPostgresStores(pool);
  const summary = await runReminders({
    tracker: withAccounts(stores.tracker, stores.auth),
    now: new Date().toISOString(),
    sendSms: twilioSender(process.env),
  });
  console.log(JSON.stringify(summary));
} finally {
  await pool.end();
}
