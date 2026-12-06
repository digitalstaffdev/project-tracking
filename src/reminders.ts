import { isActiveStage } from "./stages";
import type { Contact, Deal, TeamMember } from "./types";

export const REMINDER_TIME_ZONE = "America/Chicago";
export const REMINDER_INTERVAL_DAYS = 2;

export function isClientName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase() === "client";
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
  if (!deal.responsibleName && !deal.nextActionOwner) return false;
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

export function reminderTarget(deal: Deal, contacts: Contact[], team: TeamMember[]): ReminderTarget {
  const responsible = deal.responsibleName?.trim() || (deal.nextActionOwner === "them" ? "Client" : "");
  if (!responsible) return { name: "Someone", phone: null, reason: "No responsible person is set." };
  if (isClientName(responsible) || (!deal.responsibleName && deal.nextActionOwner === "them")) {
    const contact = contacts.find((item) => item.dealId === deal.id && toE164(item.phone));
    if (!contact) {
      return { name: contactName(contacts, deal.id) ?? "the client", phone: null, reason: "The client has no mobile number." };
    }
    return { name: contact.name, phone: toE164(contact.phone), reason: null };
  }
  const member = team.find((item) => item.name.trim().toLowerCase() === responsible.toLowerCase());
  if (!member) return { name: responsible, phone: null, reason: `Add a mobile number for ${responsible}.` };
  const phone = toE164(member.phone);
  if (!phone) return { name: member.name, phone: null, reason: `Add a mobile number for ${member.name}.` };
  return { name: member.name, phone, reason: null };
}

function contactName(contacts: Contact[], dealId: string): string | null {
  return contacts.find((item) => item.dealId === dealId)?.name ?? null;
}

export function reminderMessage(deal: Deal, recipient: string): string {
  const client = deal.company ? ` (${deal.company})` : "";
  const due = taskDue(deal);
  const next = deal.nextTask ? ` Next: ${deal.nextTask}.` : "";
  const current = deal.nextAction ?? "No current task";
  return `${deal.title}${client}. ${recipient} is responsible. Current: ${current}. Due: ${due ?? "no date"}.${next}`;
}
