import { Pool, types, type Pool as PgPool, type PoolClient } from "pg";
import type { Dataset } from "../src/types.ts";
import type { AuthStore } from "./auth.ts";
import type { AccountUser } from "../src/types.ts";
import { mapContact, mapDeal, mapNote, mapTask, mapTeamMember, type ContactRow, type DealRow, type NoteRow, type TaskRow, type TeamMemberRow } from "./rows.ts";
import type { TrackerStore } from "./tracker.ts";

const TRACKER_LOCK = 481516234;

export function configurePg(): void {
  types.setTypeParser(1082, (value: string) => value);
}

export function createPool(connectionString: string): PgPool {
  return new Pool({ connectionString, ssl: sslFor(connectionString) });
}

function sslFor(connectionString: string): { rejectUnauthorized: false } | undefined {
  try {
    const mode = new URL(connectionString).searchParams.get("sslmode");
    if (mode === "require" || mode === "verify-ca" || mode === "verify-full") return { rejectUnauthorized: false };
  } catch {
    return undefined;
  }
  return undefined;
}

export function createPostgresStores(pool: PgPool): { tracker: TrackerStore; auth: AuthStore } {
  return {
    tracker: postgresTracker(pool),
    auth: postgresAuth(pool),
  };
}

function postgresTracker(pool: PgPool): TrackerStore {
  return {
    async load() {
      const client = await pool.connect();
      try {
        return await readDataset(client);
      } finally {
        client.release();
      }
    },
    async commit(mutate) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock($1::bigint)", [String(TRACKER_LOCK)]);
        const current = await readDataset(client);
        const result = mutate(current);
        if (!result.ok) {
          await client.query("ROLLBACK");
          return { ok: false, errors: result.errors };
        }
        await replaceDataset(client, result.data);
        await client.query("COMMIT");
        return { ok: true, data: result.data, createdId: result.createdId };
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

async function readDataset(client: PoolClient): Promise<Dataset> {
  await client.query(
    `UPDATE deals
     SET assignee_id = users.id
     FROM users
     WHERE deals.assignee_id IS NULL
       AND deals.responsible_name IS NOT NULL
       AND lower(btrim(deals.responsible_name)) = lower(users.name)`,
  );
  const deals = await client.query<DealRow>("SELECT * FROM deals");
  const contacts = await client.query<ContactRow>("SELECT * FROM contacts");
  const notes = await client.query<NoteRow>("SELECT * FROM notes");
  const tasks = await client.query<TaskRow>("SELECT * FROM project_tasks ORDER BY position");
  const team = await client.query<TeamMemberRow>("SELECT * FROM team_members");
  return {
    version: 1,
    deals: deals.rows.map(mapDeal),
    contacts: contacts.rows.map(mapContact),
    notes: notes.rows.map(mapNote),
    tasks: tasks.rows.map(mapTask),
    teamMembers: team.rows.map(mapTeamMember),
    users: [],
  };
}

async function replaceDataset(client: PoolClient, data: Dataset): Promise<void> {
  await client.query("DELETE FROM deals");
  for (const deal of data.deals) {
    await client.query(
      `INSERT INTO deals (
        id, title, company, stage, next_action, next_action_owner, due_date,
        description, start_date, project_due_date, next_task, responsible_name, assignee_id, task_due_date, last_reminder_at,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
      [
        deal.id,
        deal.title,
        deal.company,
        deal.stage,
        deal.nextAction,
        deal.nextActionOwner,
        deal.dueDate,
        deal.description ?? null,
        deal.startDate ?? null,
        deal.projectDueDate ?? null,
        deal.nextTask ?? null,
        deal.responsibleName ?? null,
        deal.assigneeId ?? null,
        deal.taskDueDate ?? null,
        deal.lastReminderAt ?? null,
        deal.createdAt,
        deal.updatedAt,
      ],
    );
  }
  for (const contact of data.contacts) {
    await client.query(
      `INSERT INTO contacts (id, deal_id, name, role, email, phone) VALUES ($1, $2, $3, $4, $5, $6)`,
      [contact.id, contact.dealId, contact.name, contact.role, contact.email, contact.phone],
    );
  }
  for (const note of data.notes) {
    await client.query(
      `INSERT INTO notes (id, deal_id, body, created_at) VALUES ($1, $2, $3, $4)`,
      [note.id, note.dealId, note.body, note.createdAt],
    );
  }
  const tasks = [...(data.tasks ?? [])].sort((a, b) => Number(a.parentId !== null) - Number(b.parentId !== null));
  for (const task of tasks) {
    await client.query(
      `INSERT INTO project_tasks (id, deal_id, parent_id, title, done, blocker, owner, assignee_id, due_date, is_current, position) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [task.id, task.dealId, task.parentId, task.title, task.done, task.blocker, task.owner, task.assigneeId, task.dueDate, task.current, task.position],
    );
  }
  await client.query("DELETE FROM team_members");
  for (const member of data.teamMembers ?? []) {
    await client.query(
      "INSERT INTO team_members (id, name, phone, updated_at) VALUES ($1, $2, $3, $4)",
      [member.id, member.name, member.phone, member.updatedAt],
    );
  }
}

function postgresAuth(pool: PgPool): AuthStore {
  return {
    async createUser(input) {
      try {
        await pool.query(
          "INSERT INTO users (id, email, name, password_hash, created_at) VALUES ($1, $2, $3, $4, $5)",
          [input.id, input.email, input.name, input.passwordHash, input.createdAt],
        );
        return "created";
      } catch (error) {
        const constraint = uniqueConstraint(error);
        if (constraint === "users_name_lower_idx") return "name";
        if (constraint) return "exists";
        throw error;
      }
    },
    async listUsers() {
      const result = await pool.query<AccountUser>(
        "SELECT id, name, email, phone FROM users ORDER BY lower(name)",
      );
      return result.rows;
    },
    async updatePhone(id, phone) {
      const result = await pool.query("UPDATE users SET phone = $2 WHERE id = $1", [id, phone]);
      return (result.rowCount ?? 0) > 0;
    },
    async findUserByEmail(email) {
      const result = await pool.query<{ id: string; email: string; password_hash: string }>(
        "SELECT id, email, password_hash FROM users WHERE email = $1",
        [email],
      );
      const row = result.rows[0];
      if (!row) return null;
      return { id: row.id, email: row.email, passwordHash: row.password_hash };
    },
    async createSession(input) {
      await pool.query(
        "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
        [input.id, input.userId, input.tokenHash, input.expiresAt],
      );
    },
    async findSession(tokenHash, now) {
      const result = await pool.query<{ id: string; email: string }>(
        `SELECT users.id, users.email
         FROM sessions
         JOIN users ON users.id = sessions.user_id
         WHERE sessions.token_hash = $1 AND sessions.expires_at > $2::timestamptz`,
        [tokenHash, now],
      );
      return result.rows[0] ?? null;
    },
    async deleteSession(tokenHash) {
      await pool.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
    },
  };
}

function uniqueConstraint(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "23505") return null;
  return "constraint" in error && typeof error.constraint === "string" ? error.constraint : "users_email_key";
}
