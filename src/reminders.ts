import { isActiveStage } from "./stages";
import type { AccountUser, Deal } from "./types";

export const REMINDER_TIME_ZONE = "America/Chicago";
export const REMINDER_INTERVAL_DAYS = 2;

export function assigneeOf(deal: Deal, users: AccountUser[]): AccountUser | null {
  if (deal.assigneeId) return users.find((user) => user.id === deal.assigneeId) ?? null;
  const name = deal.responsibleName?.trim().toLowerCase();
  if (!name) return null;
  return users.find((user) => user.name.toLowerCase() === name) ?? null;
}

export function taskDue(deal: Deal): string | null {
  return deal.taskDueDate ?? deal.dueDate ?? null;
}

export function toE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (phone.trim().startsWith("+") && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return null;
}

export function calendarDay(instant: string, timeZone = REMINDER_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(instant));
}

export function daysBetween(earlier: string, later: string): number {
  const start = Date.parse(`${earlier}T00:00:00Z`);
  const end = Date.parse(`${later}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

export function reminderIsDue(deal: Deal, nowIso: string, timeZone = REMINDER_TIME_ZONE): boolean {
  if (!isActiveStage(deal.stage)) return false;
  if (!deal.assigneeId) return false;
  if (!deal.lastReminderAt) return true;
  const last = calendarDay(deal.lastReminderAt, timeZone);
  const today = calendarDay(nowIso, timeZone);
  return daysBetween(last, today) >= REMINDER_INTERVAL_DAYS;
}

export type ReminderTarget = {
  name: string;
  phone: string | null;
  reason: string | null;
};

export function reminderTarget(deal: Deal, users: AccountUser[]): ReminderTarget {
  const assignee = assigneeOf(deal, users);
  if (!assignee) return { name: "Someone", phone: null, reason: "No assignee is set." };
  const phone = toE164(assignee.phone);
  if (!phone) return { name: assignee.name, phone: null, reason: `Add a mobile number for ${assignee.name}.` };
  return { name: assignee.name, phone, reason: null };
}

export function reminderMessage(deal: Deal, recipient: string): string {
  const client = deal.company ? ` (${deal.company})` : "";
  const due = taskDue(deal);
  const next = deal.nextTask ? ` Next: ${deal.nextTask}.` : "";
  const current = deal.nextAction ?? "No current task";
  return `${deal.title}${client}. ${recipient} is responsible. Current: ${current}. Due: ${due ?? "no date"}.${next}`;
}
