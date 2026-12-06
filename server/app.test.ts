import { describe, expect, it } from "vitest";
import { createApp, type AppDeps } from "./app.ts";
import { memoryAuth } from "./memory.ts";
import { memoryTracker } from "./memory.ts";
import type { Dataset } from "../src/types.ts";

const now = "2026-12-06T18:00:00.000Z";

function start(overrides: Partial<AppDeps> = {}) {
  const deps: AppDeps = {
    tracker: memoryTracker(),
    auth: memoryAuth(),
    now: () => now,
    allowRegistration: true,
    clientOrigin: "http://localhost:5173",
    secureCookies: false,
    ...overrides,
  };
  return createApp(deps);
}

async function bodyOf(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

function cookieFrom(response: Response): string {
  const header = response.headers.getSetCookie()[0] ?? "";
  return header.split(";")[0] ?? "";
}

describe("deal API", () => {
  it("answers a health check without a session", async () => {
    const response = await start()(new Request("http://localhost/api/health"));
    expect(response.status).toBe(200);
    expect(await bodyOf(response)).toEqual({ ok: true });
  });

  it("requires a session before reading deals", async () => {
    const response = await start()(new Request("http://localhost/api/dataset"));
    expect(response.status).toBe(401);
  });

  it("registers, saves a deal, and keeps a failed write from changing it", async () => {
    const handle = start();
    const registered = await handle(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:5173" },
        body: JSON.stringify({ name: "Kenny", email: "Ada@Example.com", password: "correct horse" }),
      }),
    );
    expect(registered.status).toBe(201);
    expect(registered.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
    const cookie = cookieFrom(registered);

    const rejected = await handle(
      new Request("http://localhost/api/deals", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ title: "   ", company: "Northwind" }),
      }),
    );
    expect(rejected.status).toBe(400);

    const created = await handle(
      new Request("http://localhost/api/deals", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ title: "Manual pilot", company: "Northwind" }),
      }),
    );
    expect(created.status).toBe(200);
    const createdBody = await bodyOf(created);
    const createdId = createdBody.createdId as string;
    const data = createdBody.data as Dataset;
    expect(data.deals.map((deal) => deal.title)).toEqual(["Manual pilot"]);

    const moved = await handle(
      new Request(`http://localhost/api/deals/${createdId}/next-move`, {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ nextAction: "Client to review quote", nextActionOwner: "them", dueDate: "2026-12-05" }),
      }),
    );
    const movedDeal = (await bodyOf(moved)).data as Dataset;
    expect(movedDeal.deals[0]).toMatchObject({ nextActionOwner: "them", dueDate: null });

    const paused = await handle(
      new Request(`http://localhost/api/deals/${createdId}`, {
        method: "PATCH",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          title: "Manual pilot",
          company: "Northwind",
          stage: "on_hold",
          note: "Paused for budget.",
          nextAction: "",
          nextActionOwner: "",
          dueDate: "",
        }),
      }),
    );
    const pausedData = (await bodyOf(paused)).data as Dataset;
    expect(pausedData.deals[0]).toMatchObject({ stage: "on_hold", nextAction: null, nextActionOwner: null, dueDate: null });
    expect(pausedData.notes.map((note) => note.body)).toEqual(["Paused for budget."]);

    const loggedOut = await handle(new Request("http://localhost/api/auth/logout", { method: "POST", headers: { cookie } }));
    expect(loggedOut.status).toBe(200);
    const after = await handle(new Request("http://localhost/api/dataset", { headers: { cookie } }));
    expect(after.status).toBe(401);
  });

  it("rejects a duplicate account and a wrong password", async () => {
    const handle = start();
    const input = JSON.stringify({ name: "Vuk", email: "ada@example.com", password: "correct horse" });
    await handle(new Request("http://localhost/api/auth/register", { method: "POST", body: input }));
    const again = await handle(new Request("http://localhost/api/auth/register", { method: "POST", body: input }));
    expect(again.status).toBe(400);
    const login = await handle(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "ada@example.com", password: "nope" }),
      }),
    );
    expect(login.status).toBe(400);
  });

  it("assigns a project only to someone who can sign in", async () => {
    const handle = start();
    const registered = await handle(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: "Kenny", email: "kenny@digitalstaff.dev", password: "correct horse" }),
      }),
    );
    const cookie = cookieFrom(registered);
    const created = await handle(
      new Request("http://localhost/api/deals", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ title: "Halley Integration", company: "Asthma and Allergy" }),
      }),
    );
    const createdBody = await bodyOf(created);
    const createdId = createdBody.createdId as string;
    const users = (createdBody.data as Dataset).users;
    const kenny = users.find((user) => user.name === "Kenny");
    expect(kenny?.id).toBeTruthy();

    const rejected = await handle(
      new Request(`http://localhost/api/deals/${createdId}`, {
        method: "PATCH",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          title: "Halley Integration",
          company: "Asthma and Allergy",
          stage: "in_conversation",
          note: "",
          nextAction: "",
          nextActionOwner: "",
          dueDate: "",
          assigneeId: "not-a-login",
          currentTask: "Review the contract",
          taskDueDate: "2026-12-13",
        }),
      }),
    );
    expect(rejected.status).toBe(400);

    const accepted = await handle(
      new Request(`http://localhost/api/deals/${createdId}`, {
        method: "PATCH",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          title: "Halley Integration",
          company: "Asthma and Allergy",
          stage: "in_conversation",
          note: "",
          nextAction: "",
          nextActionOwner: "",
          dueDate: "",
          assigneeId: kenny?.id,
          currentTask: "Review the contract",
          taskDueDate: "2026-12-13",
        }),
      }),
    );
    const saved = (await bodyOf(accepted)).data as Dataset;
    expect(saved.deals[0]).toMatchObject({ assigneeId: kenny?.id, responsibleName: "Kenny" });

    const outsider = await handle(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: "Ada", email: "ada@example.com", password: "correct horse" }),
      }),
    );
    expect(outsider.status).toBe(400);
  });

  it("keeps registration closed when that switch is off", async () => {
    const response = await start({ allowRegistration: false })(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: "Miljan", email: "ada@example.com", password: "correct horse" }),
      }),
    );
    expect(response.status).toBe(403);
  });
});
