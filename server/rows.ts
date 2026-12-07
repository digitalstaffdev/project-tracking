import { isStage } from "../src/stages.ts";
import type { Contact, Deal, Note, Owner, ProjectTask, TeamMember } from "../src/types.ts";

export type DealRow = {
  id: string;
  title: string;
  company: string | null;
  stage: string;
  next_action: string | null;
  next_action_owner: string | null;
  due_date: Date | string | null;
  description: string | null;
  start_date: Date | string | null;
  project_due_date: Date | string | null;
  next_task: string | null;
  responsible_name: string | null;
  assignee_id: string | null;
  task_due_date: Date | string | null;
  last_reminder_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

export type TeamMemberRow = {
  id: string;
  name: string;
  phone: string | null;
  updated_at: Date | string;
};

export type ContactRow = {
  id: string;
  deal_id: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
};

export type TaskRow = {
  id: string;
  deal_id: string;
  parent_id: string | null;
  title: string;
  done: boolean;
  blocker: boolean;
  owner: string | null;
  assignee_id: string | null;
  due_date: Date | string | null;
  is_current: boolean;
  position: number;
};

export type NoteRow = {
  id: string;
  deal_id: string;
  body: string;
  created_at: Date | string;
};

/** Keep a Postgres DATE on its calendar day. node-pg otherwise returns UTC midnight. */
export function dateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  if (typeof value === "string") return value.slice(0, 10);
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function instant(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toISOString();
}

function owner(value: string | null): Owner | null {
  if (value === null) return null;
  if (value === "us" || value === "them") return value;
  throw new Error(`Unexpected next-action owner: ${value}`);
}

export function mapDeal(row: DealRow): Deal {
  if (!isStage(row.stage)) throw new Error(`Unexpected stage: ${row.stage}`);
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    stage: row.stage,
    nextAction: row.next_action,
    nextActionOwner: owner(row.next_action_owner),
    dueDate: dateOnly(row.due_date),
    description: row.description,
    startDate: dateOnly(row.start_date),
    projectDueDate: dateOnly(row.project_due_date),
    nextTask: row.next_task,
    responsibleName: row.responsible_name,
    assigneeId: row.assignee_id,
    taskDueDate: dateOnly(row.task_due_date),
    lastReminderAt: row.last_reminder_at ? instant(row.last_reminder_at) : null,
    createdAt: instant(row.created_at),
    updatedAt: instant(row.updated_at),
  };
}

export function mapTeamMember(row: TeamMemberRow): TeamMember {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    updatedAt: instant(row.updated_at),
  };
}

export function mapContact(row: ContactRow): Contact {
  return {
    id: row.id,
    dealId: row.deal_id,
    name: row.name,
    role: row.role,
    email: row.email,
    phone: row.phone,
  };
}

export function mapTask(row: TaskRow): ProjectTask {
  const owner = row.owner === "us" || row.owner === "them" ? row.owner : null;
  return {
    id: row.id,
    dealId: row.deal_id,
    parentId: row.parent_id,
    title: row.title,
    done: row.done,
    blocker: row.blocker,
    owner,
    assigneeId: row.assignee_id,
    dueDate: dateOnly(row.due_date),
    current: row.is_current,
    position: row.position,
  };
}

export function mapNote(row: NoteRow): Note {
  return {
    id: row.id,
    dealId: row.deal_id,
    body: row.body,
    createdAt: instant(row.created_at),
  };
}
