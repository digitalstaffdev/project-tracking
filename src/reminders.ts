import { isActiveStage } from "./stages";
import type { AccountUser, Deal } from "./types";

export const REMINDER_TIME_ZONE = "America/Chicago";
export const REMINDER_LEAD_DAYS = [5, 3, 1] as const;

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

/** Days from today until the task due date. Negative means overdue. */
export function daysUntilDue(deal: Deal, nowIso: string, timeZone = REMINDER_TIME_ZONE): number | null {
  const due = taskDue(deal);
  if (!due) return null;
  return daysBetween(calendarDay(nowIso, timeZone), due);
}

export function reminderIsDue(deal: Deal, nowIso: string, timeZone = REMINDER_TIME_ZONE): boolean {
  if (!isActiveStage(deal.stage)) return false;
  if (!deal.assigneeId) return false;
  const offset = daysUntilDue(deal, nowIso, timeZone);
  if (offset === null) return false;
  const onSchedule = REMINDER_LEAD_DAYS.some((day) => day === offset) || offset <= -1;
  if (!onSchedule) return false;
  if (!deal.lastReminderAt) return true;
  return calendarDay(deal.lastReminderAt, timeZone) !== calendarDay(nowIso, timeZone);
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

function formatDueDate(dateOnly: string): string {
  const [year, month, day] = dateOnly.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year!, month! - 1, day!)));
}

function duePhrase(offset: number): string {
  if (offset > 0) return `in ${offset} ${offset === 1 ? "day" : "days"}`;
  if (offset === -1) return "1 day overdue";
  return `${Math.abs(offset)} days overdue`;
}

export function reminderMessage(deals: Deal[], nowIso: string, timeZone = REMINDER_TIME_ZONE): string {
  const today = calendarDay(nowIso, timeZone);
  return deals
    .map((deal) => {
      const due = taskDue(deal) ?? "";
      const offset = daysBetween(today, due);
      const client = deal.company?.trim() || "No client";
      const step = deal.nextAction?.trim() || "No next step yet";
      return `${deal.title}\nClient: ${client}\nNext step: ${step}\nDue: ${formatDueDate(due)} (${duePhrase(offset)})`;
    })
    .join("\n\n");
}
