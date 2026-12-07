import { isValidDateOnly } from "./dates";
import { isStage } from "./stages";
import type { AccountUser, Contact, Dataset, Deal, Note, ProjectTask, TeamMember } from "./types";

export const STORAGE_KEY = "deal-tracker:v1";

export const READ_ERROR = "Saved deals could not be read. The stored data was left unchanged.";
export const SAVE_ERROR = "Could not save changes. Your edits are still here. The last saved data was not changed.";

export type LoadResult = { status: "ready"; data: Dataset } | { status: "unreadable"; message: string };
export type SaveResult = { ok: true } | { ok: false; message: string };

export type KeyValueStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function emptyDataset(): Dataset {
  return { version: 1, deals: [], contacts: [], notes: [], tasks: [], teamMembers: [], users: [] };
}

export function completeDataset(data: Dataset): Dataset {
  return {
    version: 1,
    contacts: data.contacts,
    notes: data.notes,
    tasks: (data.tasks ?? []).map((task) => ({
      ...task,
      owner: task.owner === "us" || task.owner === "them" ? task.owner : null,
      assigneeId: task.assigneeId ?? null,
      dueDate: task.dueDate ?? null,
      current: task.current ?? false,
    })),
    teamMembers: data.teamMembers ?? [],
    users: data.users ?? [],
    deals: data.deals.map((deal) => ({
      ...deal,
      description: deal.description ?? null,
      startDate: deal.startDate ?? null,
      projectDueDate: deal.projectDueDate ?? null,
      nextTask: deal.nextTask ?? null,
      responsibleName: deal.responsibleName ?? null,
      assigneeId: deal.assigneeId ?? null,
      taskDueDate: deal.taskDueDate ?? null,
      lastReminderAt: deal.lastReminderAt ?? null,
    })),
  };
}

export function loadDataset(store: Pick<KeyValueStore, "getItem">): LoadResult {
  let raw: string | null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { status: "unreadable", message: READ_ERROR };
  }
  if (raw === null) return { status: "ready", data: emptyDataset() };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isDataset(parsed)) return { status: "unreadable", message: READ_ERROR };
    return { status: "ready", data: completeDataset(parsed) };
  } catch {
    return { status: "unreadable", message: READ_ERROR };
  }
}

export function saveDataset(store: Pick<KeyValueStore, "setItem">, data: Dataset): SaveResult {
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch {
    return { ok: false, message: SAVE_ERROR };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPresentText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNullableText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isInstant(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && !Number.isNaN(Date.parse(value));
}

function isDeal(value: unknown): value is Deal {
  if (!isRecord(value)) return false;
  if (!isPresentText(value.id) || !isPresentText(value.title)) return false;
  if (!isNullableText(value.company)) return false;
  if (!isStage(value.stage)) return false;
  if (!isNullableText(value.nextAction)) return false;
  if (value.nextActionOwner !== null && value.nextActionOwner !== "us" && value.nextActionOwner !== "them") return false;
  if (value.dueDate !== null && (typeof value.dueDate !== "string" || !isValidDateOnly(value.dueDate))) return false;
  if (!optionalDate(value.startDate) || !optionalDate(value.projectDueDate) || !optionalDate(value.taskDueDate)) return false;
  if (!optionalText(value.description) || !optionalText(value.nextTask) || !optionalText(value.responsibleName)) return false;
  if (!optionalText(value.assigneeId)) return false;
  if (value.lastReminderAt !== undefined && value.lastReminderAt !== null && !isInstant(value.lastReminderAt)) return false;
  return isInstant(value.createdAt) && isInstant(value.updatedAt);
}

function optionalText(value: unknown): boolean {
  return value === undefined || isNullableText(value);
}

function optionalDate(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === "string" && isValidDateOnly(value));
}

function isTeamMember(value: unknown): value is TeamMember {
  if (!isRecord(value)) return false;
  if (!isPresentText(value.id) || !isPresentText(value.name)) return false;
  if (!isNullableText(value.phone)) return false;
  return isInstant(value.updatedAt);
}

function isAccountUser(value: unknown): value is AccountUser {
  if (!isRecord(value)) return false;
  if (!isPresentText(value.id) || !isPresentText(value.name) || !isPresentText(value.email)) return false;
  return isNullableText(value.phone);
}

function isContact(value: unknown): value is Contact {
  if (!isRecord(value)) return false;
  if (!isPresentText(value.id) || !isPresentText(value.dealId) || !isPresentText(value.name)) return false;
  return isNullableText(value.role) && isNullableText(value.email) && isNullableText(value.phone);
}

function isNote(value: unknown): value is Note {
  if (!isRecord(value)) return false;
  if (!isPresentText(value.id) || !isPresentText(value.dealId) || !isPresentText(value.body)) return false;
  return isInstant(value.createdAt);
}

function isProjectTask(value: unknown): value is ProjectTask {
  if (!isRecord(value)) return false;
  if (!isPresentText(value.id) || !isPresentText(value.dealId) || !isPresentText(value.title)) return false;
  if (value.parentId !== null && typeof value.parentId !== "string") return false;
  if (typeof value.done !== "boolean" || typeof value.blocker !== "boolean") return false;
  if (value.owner !== undefined && value.owner !== null && value.owner !== "us" && value.owner !== "them") return false;
  if (value.assigneeId !== undefined && !isNullableText(value.assigneeId)) return false;
  if (value.dueDate !== undefined && value.dueDate !== null && (typeof value.dueDate !== "string" || !isValidDateOnly(value.dueDate))) return false;
  if (value.current !== undefined && typeof value.current !== "boolean") return false;
  return typeof value.position === "number" && Number.isFinite(value.position);
}

export function isDataset(value: unknown): value is Dataset {
  if (!isRecord(value) || value.version !== 1) return false;
  if (!Array.isArray(value.deals) || !Array.isArray(value.contacts) || !Array.isArray(value.notes)) return false;
  if (value.tasks !== undefined && (!Array.isArray(value.tasks) || !value.tasks.every(isProjectTask))) return false;
  if (value.teamMembers !== undefined && (!Array.isArray(value.teamMembers) || !value.teamMembers.every(isTeamMember))) return false;
  if (value.users !== undefined && (!Array.isArray(value.users) || !value.users.every(isAccountUser))) return false;
  return value.deals.every(isDeal) && value.contacts.every(isContact) && value.notes.every(isNote);
}
