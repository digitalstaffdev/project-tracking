import { randomUUID } from "node:crypto";
import {
  addContact,
  addNote,
  addProjectTask,
  completeNextMove,
  createDeal,
  liveIds,
  removeContact,
  removeProjectTask,
  saveTeamMember,
  updateContact,
  updateDealDetails,
  updateProjectTask,
  updateNextMove,
  type ContactInput,
  type DealDetailsInput,
} from "../src/mutations.ts";
import { toE164 } from "../src/reminders.ts";
import { parseEmail } from "../src/validation.ts";
import type { NextMoveInput } from "../src/validation.ts";
import { canonicalLoginName, withAccounts } from "./accounts.ts";
import { hashPassword, hashToken, newToken, verifyPassword, type AuthStore, type SessionUser } from "./auth.ts";
import { runReminders } from "./reminderRun.ts";
import type { TextMessage } from "./twilio.ts";
import type { TrackerStore } from "./tracker.ts";

const SESSION_SECONDS = 60 * 60 * 24 * 30;

export type AppDeps = {
  tracker: TrackerStore;
  auth: AuthStore;
  now: () => string;
  allowRegistration: boolean;
  clientOrigin: string;
  secureCookies: boolean;
  sendSms?: (message: TextMessage) => Promise<void>;
};

type Route = {
  method: string;
  path: string;
  auth: boolean;
  handle: (ctx: RequestCtx) => Response | Promise<Response>;
};

type RequestCtx = {
  request: Request;
  params: Record<string, string>;
  user: SessionUser | null;
  body: Record<string, unknown>;
};

export function createApp(input: AppDeps): (request: Request) => Promise<Response> {
  const deps: AppDeps = { ...input, tracker: withAccounts(input.tracker, input.auth) };
  const routes: Route[] = [
    { method: "GET", path: "/api/health", auth: false, handle: () => json(200, { ok: true }) },
    { method: "POST", path: "/api/auth/register", auth: false, handle: (ctx) => register(deps, ctx) },
    { method: "POST", path: "/api/auth/login", auth: false, handle: (ctx) => login(deps, ctx) },
    { method: "POST", path: "/api/auth/logout", auth: false, handle: (ctx) => logout(deps, ctx) },
    { method: "GET", path: "/api/auth/me", auth: true, handle: (ctx) => json(200, { user: { email: ctx.user?.email } }) },
    { method: "GET", path: "/api/dataset", auth: true, handle: () => dataset(deps) },
    { method: "POST", path: "/api/deals", auth: true, handle: (ctx) => create(deps, ctx) },
    { method: "PATCH", path: "/api/deals/:id", auth: true, handle: (ctx) => editDeal(deps, ctx) },
    { method: "PUT", path: "/api/deals/:id/next-move", auth: true, handle: (ctx) => editNextMove(deps, ctx) },
    { method: "POST", path: "/api/deals/:id/next-move/complete", auth: true, handle: (ctx) => finishNextMove(deps, ctx) },
    { method: "POST", path: "/api/deals/:id/contacts", auth: true, handle: (ctx) => createContact(deps, ctx) },
    { method: "PATCH", path: "/api/contacts/:id", auth: true, handle: (ctx) => editContact(deps, ctx) },
    { method: "DELETE", path: "/api/contacts/:id", auth: true, handle: (ctx) => deleteContact(deps, ctx) },
    { method: "POST", path: "/api/deals/:id/notes", auth: true, handle: (ctx) => createNote(deps, ctx) },
    { method: "POST", path: "/api/deals/:id/tasks", auth: true, handle: (ctx) => createTask(deps, ctx) },
    { method: "PATCH", path: "/api/tasks/:id", auth: true, handle: (ctx) => editTask(deps, ctx) },
    { method: "DELETE", path: "/api/tasks/:id", auth: true, handle: (ctx) => deleteTask(deps, ctx) },
    { method: "POST", path: "/api/team", auth: true, handle: (ctx) => saveTeam(deps, ctx) },
    { method: "PATCH", path: "/api/users/:id", auth: true, handle: (ctx) => savePhone(deps, ctx) },
    { method: "POST", path: "/api/reminders/run", auth: true, handle: () => reminders(deps) },
  ];

  return async (request) => {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return withCors(deps, request, preflight(deps));

    const match = routes.find((route) => route.method === request.method && matchPath(route.path, url.pathname));
    if (!match) return withCors(deps, request, json(404, { errors: { form: "That address is not part of the API." } }));

    const params = matchPath(match.path, url.pathname) ?? {};
    let body: Record<string, unknown> = {};
    if (request.method === "POST" || request.method === "PATCH" || request.method === "PUT") {
      const parsed = await readJson(request);
      if (parsed === null) {
        return withCors(deps, request, json(400, { errors: { form: "Request body must be JSON." } }));
      }
      body = parsed;
    }

    const user = await userFromRequest(deps, request);
    if (match.auth && !user) {
      return withCors(deps, request, json(401, { errors: { form: "Sign in to continue." } }));
    }

    const response = await match.handle({ request, params, user, body });
    return withCors(deps, request, response);
  };
}

async function register(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const email = normalizeEmail(ctx.body.email);
  const name = canonicalLoginName(ctx.body.name);
  const password = typeof ctx.body.password === "string" ? ctx.body.password : "";
  if (!name) return json(400, { errors: { name: "Use the name Miljan, Vuk, or Kenny." } });
  if (!email.ok) return json(400, { errors: { email: email.message } });
  if (password.length < 8 || password.length > 200) {
    return json(400, { errors: { form: "Use a password of at least 8 characters." } });
  }
  if (!deps.allowRegistration) return json(403, { errors: { form: "Registration is closed." } });

  const created = await deps.auth.createUser({
    id: randomUUID(),
    email: email.email,
    name,
    passwordHash: await hashPassword(password),
    createdAt: deps.now(),
  });
  if (created === "name") return json(400, { errors: { name: "An account with that name already exists." } });
  if (created === "exists") return json(400, { errors: { email: "An account with that email already exists." } });
  return signedIn(deps, email.email, 201);
}

async function login(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const email = normalizeEmail(ctx.body.email);
  const password = typeof ctx.body.password === "string" ? ctx.body.password : "";
  if (!email.ok || !password) return json(400, { errors: { form: "Email or password is incorrect." } });
  const user = await deps.auth.findUserByEmail(email.email);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return json(400, { errors: { form: "Email or password is incorrect." } });
  }
  return signedIn(deps, user.email, 200, user.id);
}

async function logout(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const token = readCookie(ctx.request.headers.get("cookie"), "session");
  if (token) await deps.auth.deleteSession(hashToken(token));
  return json(200, { ok: true }, { "set-cookie": sessionCookie(deps, "", 0) });
}

async function dataset(deps: AppDeps): Promise<Response> {
  return json(200, { data: await deps.tracker.load() });
}

async function create(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  return commit(deps, (current) =>
    createDeal(current, { title: text(ctx.body.title), company: text(ctx.body.company) }, liveIds()),
  );
}

async function editDeal(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const input: DealDetailsInput = {
    title: text(ctx.body.title),
    company: text(ctx.body.company),
    stage: text(ctx.body.stage),
    note: text(ctx.body.note),
    nextAction: text(ctx.body.nextAction),
    nextActionOwner: owner(ctx.body.nextActionOwner),
    dueDate: text(ctx.body.dueDate),
    description: optionalText(ctx.body, "description"),
    startDate: optionalText(ctx.body, "startDate"),
    projectDueDate: optionalText(ctx.body, "projectDueDate"),
    nextTask: optionalText(ctx.body, "nextTask"),
    assigneeId: optionalText(ctx.body, "assigneeId"),
    currentTask: optionalText(ctx.body, "currentTask"),
    taskDueDate: optionalText(ctx.body, "taskDueDate"),
  };
  const id = ctx.params.id ?? "";
  return commit(deps, (current) => updateDealDetails(current, id, input, liveIds()));
}

async function editNextMove(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const input: NextMoveInput = {
    nextAction: text(ctx.body.nextAction),
    nextActionOwner: owner(ctx.body.nextActionOwner),
    dueDate: text(ctx.body.dueDate),
    assigneeId: text(ctx.body.assigneeId),
  };
  const id = ctx.params.id ?? "";
  return commit(deps, (current) => updateNextMove(current, id, input, liveIds()));
}

async function createContact(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const id = ctx.params.id ?? "";
  return commit(deps, (current) => addContact(current, id, contactInput(ctx.body), liveIds()));
}

async function editContact(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const id = ctx.params.id ?? "";
  return commit(deps, (current) => updateContact(current, id, contactInput(ctx.body), liveIds()));
}

async function deleteContact(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const id = ctx.params.id ?? "";
  return commit(deps, (current) => removeContact(current, id, liveIds()));
}

async function savePhone(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const raw = text(ctx.body.phone);
  const phone = raw.trim() ? toE164(raw) : null;
  if (raw.trim() && !phone) return json(400, { errors: { phone: "Enter a mobile number with an area code." } });
  const updated = await deps.auth.updatePhone(ctx.params.id ?? "", phone);
  if (!updated) return json(400, { errors: { form: "That person does not have a login." } });
  return dataset(deps);
}

async function saveTeam(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  return commit(deps, (current) =>
    saveTeamMember(current, { name: text(ctx.body.name), phone: text(ctx.body.phone) }, liveIds()),
  );
}

async function reminders(deps: AppDeps): Promise<Response> {
  const summary = await runReminders({ tracker: deps.tracker, now: deps.now(), sendSms: deps.sendSms });
  return json(200, summary);
}

async function finishNextMove(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  return commit(deps, (current) => completeNextMove(current, ctx.params.id ?? "", liveIds()));
}

async function createTask(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const parent = text(ctx.body.parentId).trim();
  return commit(deps, (current) =>
    addProjectTask(
      current,
      ctx.params.id ?? "",
      {
        title: text(ctx.body.title),
        parentId: parent || null,
        owner: owner(ctx.body.owner),
        assigneeId: text(ctx.body.assigneeId) || null,
        dueDate: text(ctx.body.dueDate),
      },
      liveIds(),
    ),
  );
}

async function editTask(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const done = typeof ctx.body.done === "boolean" ? ctx.body.done : undefined;
  const blocker = typeof ctx.body.blocker === "boolean" ? ctx.body.blocker : undefined;
  const title = "title" in ctx.body ? text(ctx.body.title) : undefined;
  const taskOwner = "owner" in ctx.body ? owner(ctx.body.owner) : undefined;
  const assigneeId = "assigneeId" in ctx.body ? text(ctx.body.assigneeId) || null : undefined;
  const dueDate = "dueDate" in ctx.body ? text(ctx.body.dueDate) : undefined;
  const current = ctx.body.current === true ? true : undefined;
  return commit(deps, (dataset) =>
    updateProjectTask(dataset, ctx.params.id ?? "", { done, blocker, title, owner: taskOwner, assigneeId, dueDate, current }, liveIds()),
  );
}

async function deleteTask(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  return commit(deps, (current) => removeProjectTask(current, ctx.params.id ?? "", liveIds()));
}

async function createNote(deps: AppDeps, ctx: RequestCtx): Promise<Response> {
  const id = ctx.params.id ?? "";
  return commit(deps, (current) => addNote(current, id, text(ctx.body.body), liveIds()));
}

async function commit(deps: AppDeps, mutate: Parameters<TrackerStore["commit"]>[0]): Promise<Response> {
  const result = await deps.tracker.commit(mutate);
  if (!result.ok) return json(400, { errors: result.errors });
  return json(200, { data: result.data, createdId: result.createdId });
}

async function signedIn(deps: AppDeps, email: string, status: number, userId?: string): Promise<Response> {
  const id = userId ?? (await deps.auth.findUserByEmail(email))?.id;
  if (!id) return json(500, { errors: { form: "The account could not be opened." } });
  const token = newToken();
  const expires = new Date(Date.parse(deps.now()) + SESSION_SECONDS * 1000).toISOString();
  await deps.auth.createSession({ id: randomUUID(), userId: id, tokenHash: hashToken(token), expiresAt: expires });
  return json(status, { user: { email } }, { "set-cookie": sessionCookie(deps, token, SESSION_SECONDS) });
}

async function userFromRequest(deps: AppDeps, request: Request): Promise<SessionUser | null> {
  const token = readCookie(request.headers.get("cookie"), "session");
  if (!token) return null;
  return deps.auth.findSession(hashToken(token), deps.now());
}

function sessionCookie(deps: AppDeps, token: string, maxAge: number): string {
  const site = deps.secureCookies ? "; Secure; SameSite=None" : "; SameSite=Lax";
  return `session=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${maxAge}${site}`;
}

function normalizeEmail(value: unknown): { ok: true; email: string } | { ok: false; message: string } {
  const parsed = parseEmail(typeof value === "string" ? value : "");
  if (!parsed.ok || !parsed.email) return { ok: false, message: parsed.ok ? "Enter a valid email address." : parsed.message };
  return { ok: true, email: parsed.email.toLowerCase() };
}

function contactInput(body: Record<string, unknown>): ContactInput {
  return {
    name: text(body.name),
    role: text(body.role),
    email: text(body.email),
    phone: text(body.phone),
  };
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function optionalText(body: Record<string, unknown>, key: string): string | undefined {
  return key in body ? text(body[key]) : undefined;
}

function owner(value: unknown): "" | "us" | "them" {
  return value === "us" || value === "them" ? value : "";
}

function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const expected = pattern.split("/").filter(Boolean);
  const actual = pathname.split("/").filter(Boolean);
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (let index = 0; index < expected.length; index += 1) {
    const part = expected[index] ?? "";
    const value = actual[index] ?? "";
    if (part.startsWith(":")) params[part.slice(1)] = decodeURIComponent(value);
    else if (part !== value) return null;
  }
  return params;
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    return decodeURIComponent(part.slice(separator + 1).trim());
  }
  return null;
}

function json(status: number, body: unknown, extra?: Record<string, string>): Response {
  const headers = new Headers({ "content-type": "application/json; charset=utf-8" });
  if (extra) {
    for (const [key, value] of Object.entries(extra)) headers.append(key, value);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function preflight(deps: AppDeps): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": deps.clientOrigin,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "access-control-allow-headers": "Content-Type",
      vary: "Origin",
    },
  });
}

function withCors(deps: AppDeps, request: Request, response: Response): Response {
  const origin = request.headers.get("origin");
  if (origin !== deps.clientOrigin) return response;
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", origin);
  headers.set("access-control-allow-credentials", "true");
  headers.set("vary", "Origin");
  return new Response(response.body, { status: response.status, headers });
}
