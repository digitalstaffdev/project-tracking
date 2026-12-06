import type { Contact, Deal } from "./types";

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function dealMatchesQuery(deal: Deal, contacts: Contact[], query: string): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return true;

  const fields = [deal.title, deal.company ?? "", deal.description ?? "", deal.responsibleName ?? "", deal.nextTask ?? "", deal.nextAction ?? ""];
  for (const contact of contacts) {
    fields.push(contact.name, contact.email ?? "", contact.phone ?? "");
  }
  if (fields.some((field) => field.toLowerCase().includes(text))) return true;

  const queryDigits = digitsOnly(text);
  if (!queryDigits) return false;
  return contacts.some((contact) => digitsOnly(contact.phone ?? "").includes(queryDigits));
}
