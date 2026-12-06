import { describe, expect, it } from "vitest";
import { reminderIsDue, reminderMessage, reminderTarget, toE164 } from "./reminders";
import type { Deal } from "./types";

const deal: Deal = {
  id: "d1",
  title: "Halley Integration",
  company: "Asthma and Allergy",
  stage: "in_conversation",
  nextAction: "Review the contract and figure out next steps",
  nextActionOwner: "us",
  dueDate: "2026-12-13",
  description: "Integrating Halley into their system plus Eclinicalworks",
  startDate: "2026-10-16",
  projectDueDate: "2026-10-07",
  nextTask: "Turn on hailey",
  responsibleName: "Kenny",
  taskDueDate: "2026-12-13",
  lastReminderAt: null,
  createdAt: "2026-12-06T18:00:00.000Z",
  updatedAt: "2026-12-06T18:00:00.000Z",
};

describe("project reminders", () => {
  it("turns a 10-digit number into a US text number", () => {
    expect(toE164("(555) 019-2200")).toBe("+15550192200");
    expect(toE164("")).toBeNull();
  });

  it("texts an active project every other day", () => {
    expect(reminderIsDue(deal, "2026-12-06T15:00:00.000Z")).toBe(true);
    const sent = { ...deal, lastReminderAt: "2026-12-05T15:00:00.000Z" };
    expect(reminderIsDue(sent, "2026-12-06T15:00:00.000Z")).toBe(false);
    expect(reminderIsDue({ ...sent, lastReminderAt: "2026-12-04T15:00:00.000Z" }, "2026-12-06T15:00:00.000Z")).toBe(true);
    expect(reminderIsDue({ ...deal, stage: "on_hold" }, "2026-12-06T15:00:00.000Z")).toBe(false);
  });

  it("texts Kenny's saved mobile, or the client's number when the client is responsible", () => {
    const kenny = reminderTarget(deal, [], [{ id: "t1", name: "Kenny", phone: "5551234567", updatedAt: deal.updatedAt }]);
    expect(kenny).toMatchObject({ name: "Kenny", phone: "+15551234567", reason: null });

    const missing = reminderTarget(deal, [], [{ id: "t1", name: "Kenny", phone: null, updatedAt: deal.updatedAt }]);
    expect(missing.reason).toBe("Add a mobile number for Kenny.");

    const clientDeal = { ...deal, responsibleName: "Client", nextActionOwner: "them" as const, company: "Allthea" };
    const client = reminderTarget(
      clientDeal,
      [{ id: "c1", dealId: deal.id, name: "Dr. Dane", role: null, email: null, phone: "555-010-1000" }],
      [],
    );
    expect(client).toMatchObject({ name: "Dr. Dane", phone: "+15550101000" });
    expect(reminderMessage(deal, "Kenny")).toContain("Turn on hailey");
    expect(reminderMessage(deal, "Kenny")).toContain("Asthma and Allergy");
  });
});
