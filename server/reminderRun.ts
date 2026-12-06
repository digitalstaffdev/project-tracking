import { reminderIsDue, reminderMessage, reminderTarget } from "../src/reminders.ts";
import { stampReminders } from "../src/mutations.ts";
import type { TrackerStore } from "./tracker.ts";
import type { TextMessage } from "./twilio.ts";

export type ReminderSummary = {
  configured: boolean;
  sent: { title: string; to: string }[];
  skipped: { title: string; reason: string }[];
};

export async function runReminders(input: {
  tracker: TrackerStore;
  now: string;
  sendSms?: (message: TextMessage) => Promise<void>;
}): Promise<ReminderSummary> {
  const current = await input.tracker.load();
  const due = current.deals.filter((deal) => reminderIsDue(deal, input.now));
  if (!input.sendSms) {
    return {
      configured: false,
      sent: [],
      skipped: due.map((deal) => ({ title: deal.title, reason: "Twilio is not configured yet." })),
    };
  }

  const sentIds: string[] = [];
  const sent: ReminderSummary["sent"] = [];
  const skipped: ReminderSummary["skipped"] = [];
  for (const deal of due) {
    const target = reminderTarget(deal, current.contacts, current.teamMembers);
    if (!target.phone || target.reason) {
      skipped.push({ title: deal.title, reason: target.reason ?? "No mobile number." });
      continue;
    }
    await input.sendSms({ to: target.phone, body: reminderMessage(deal, target.name) });
    sentIds.push(deal.id);
    sent.push({ title: deal.title, to: target.name });
  }
  if (sentIds.length > 0) await input.tracker.commit((data) => stampReminders(data, sentIds, input.now));
  return { configured: true, sent, skipped };
}
