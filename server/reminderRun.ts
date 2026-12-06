import { reminderIsDue, reminderMessage, reminderTarget, taskDue } from "../src/reminders.ts";
import { stampReminders } from "../src/mutations.ts";
import type { Deal } from "../src/types.ts";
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
  const groups = new Map<string, Deal[]>();
  for (const deal of due) {
    const assigneeId = deal.assigneeId;
    if (!assigneeId) continue;
    const list = groups.get(assigneeId) ?? [];
    list.push(deal);
    groups.set(assigneeId, list);
  }

  if (!input.sendSms) {
    return {
      configured: false,
      sent: [],
      skipped: due.map((deal) => ({ title: deal.title, reason: "Twilio is not configured yet." })),
    };
  }

  const sent: ReminderSummary["sent"] = [];
  const skipped: ReminderSummary["skipped"] = [];
  for (const deals of groups.values()) {
    const ordered = [...deals].sort((left, right) => (taskDue(left) ?? "").localeCompare(taskDue(right) ?? ""));
    const target = reminderTarget(ordered[0]!, current.users ?? []);
    if (!target.phone || target.reason) {
      for (const deal of ordered) skipped.push({ title: deal.title, reason: target.reason ?? "No mobile number." });
      continue;
    }
    try {
      await input.sendSms({ to: target.phone, body: reminderMessage(ordered, input.now) });
    } catch {
      for (const deal of ordered) skipped.push({ title: deal.title, reason: "The text could not be sent." });
      continue;
    }
    await input.tracker.commit((data) => stampReminders(data, ordered.map((deal) => deal.id), input.now));
    for (const deal of ordered) sent.push({ title: deal.title, to: target.name });
  }
  return { configured: true, sent, skipped };
}
