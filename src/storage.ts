import { isValidDateOnly } from "./dates";
import { isStage } from "./stages";
import type { Contact, Dataset, Deal, Note } from "./types";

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
  return { version: 1, deals: [], contacts: [], notes: [] };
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
    return { status: "ready", data: parsed };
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
  return isInstant(value.createdAt) && isInstant(value.updatedAt);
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

export function isDataset(value: unknown): value is Dataset {
  if (!isRecord(value) || value.version !== 1) return false;
  if (!Array.isArray(value.deals) || !Array.isArray(value.contacts) || !Array.isArray(value.notes)) return false;
  return value.deals.every(isDeal) && value.contacts.every(isContact) && value.notes.every(isNote);
}
