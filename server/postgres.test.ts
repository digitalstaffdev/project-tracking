import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import type { Dataset } from "../src/types.ts";
import { createApp } from "./app.ts";
import { migrate } from "./migrate.ts";
import { configurePg, createPool, createPostgresStores } from "./postgres.ts";

const databaseUrl = process.env.DATABASE_URL ?? "";
const enabled = process.env.RUN_DB_TESTS === "1" && /(localhost|127\.0\.0\.1)/.test(databaseUrl);

describe.skipIf(!enabled)("postgres API", () => {
  let pool: Pool;
  const now = "2026-12-06T18:00:00.000Z";

  beforeAll(async () => {
    configurePg();
    pool = createPool(databaseUrl);
    await migrate(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("round-trips a due date and keeps the last good rows when a write is rejected", async () => {
    await pool.query("DELETE FROM sessions");
    await pool.query("DELETE FROM users");
    await pool.query("DELETE FROM deals");

    const stores = createPostgresStores(pool);
    const handle = createApp({
      tracker: stores.tracker,
      auth: stores.auth,
      now: () => now,
      allowRegistration: true,
      clientOrigin: "http://localhost:5173",
      secureCookies: false,
    });

    const registered = await handle(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Kenny", email: "ada@example.com", password: "correct horse" }),
      }),
    );
    expect(registered.status).toBe(201);
    const cookie = (registered.headers.getSetCookie()[0] ?? "").split(";")[0] ?? "";

    const created = await handle(
      new Request("http://localhost/api/deals", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ title: "Warehouse quote", company: "Copperline" }),
      }),
    );
    expect(created.status).toBe(200);
    const createdBody = (await created.json()) as { createdId: string; data: Dataset };
    const id = createdBody.createdId;
    const userId = createdBody.data.users[0]?.id;

    const dated = await handle(
      new Request(`http://localhost/api/deals/${id}/next-move`, {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ nextAction: "Send the quote", nextActionOwner: "us", dueDate: "2026-12-05", assigneeId: userId }),
      }),
    );
    expect(dated.status).toBe(200);

    const loaded = await handle(new Request("http://localhost/api/dataset", { headers: { cookie } }));
    const loadedBody = (await loaded.json()) as { data: Dataset };
    expect(loadedBody.data.deals[0]?.dueDate).toBe("2026-12-05");
    expect(loadedBody.data.deals[0]?.nextActionOwner).toBe("us");

    const rejected = await handle(
      new Request("http://localhost/api/deals", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ title: "   ", company: "Nope" }),
      }),
    );
    expect(rejected.status).toBe(400);
    const count = await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM deals");
    expect(count.rows[0]?.n).toBe(1);

    const waiting = await handle(
      new Request(`http://localhost/api/deals/${id}/next-move`, {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          nextAction: "Client to review",
          nextActionOwner: "them",
          dueDate: "2026-12-05",
        }),
      }),
    );
    const waitingBody = (await waiting.json()) as { data: Dataset };
    expect(waitingBody.data.deals[0]).toMatchObject({ nextActionOwner: "them", dueDate: null });
  });
});
