import { describe, expect, it } from "vitest";
import { reminderIsDue, reminderMessage, reminderTarget, toE164 } from "./reminders";
import type { AccountUser, Deal } from "./types";

const kenny: AccountUser = {
  id: "u-kenny",
  name: "Kenny",
  email: "kenny@digitalstaff.dev",
  phone: "5551234567",
};

const now = "2026-12-08T15:00:00.000Z";

function project(partial: Partial<Deal> = {}): Deal {
  return {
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
    assigneeId: kenny.id,
    taskDueDate: "2026-12-13",
    lastReminderAt: null,
    createdAt: "2026-12-06T18:00:00.000Z",
    updatedAt: "2026-12-06T18:00:00.000Z",
    ...partial,
  };
}

describe("project reminders", () => {
  it("turns a 10-digit number into a US text number", () => {
    expect(toE164("(555) 019-2200")).toBe("+15550192200");
    expect(toE164("")).toBeNull();
  });

  it("texts 5, 3, and 1 day before the due date, then every overdue day", () => {
    expect(reminderIsDue(project({ taskDueDate: "2026-12-13", dueDate: "2026-12-13" }), now)).toBe(true);
    expect(reminderIsDue(project({ taskDueDate: "2026-12-11", dueDate: "2026-12-11" }), now)).toBe(true);
    expect(reminderIsDue(project({ taskDueDate: "2026-12-09", dueDate: "2026-12-09" }), now)).toBe(true);
    expect(reminderIsDue(project({ taskDueDate: "2026-12-07", dueDate: "2026-12-07" }), now)).toBe(true);
    expect(reminderIsDue(project({ taskDueDate: "2026-12-01", dueDate: "2026-12-01" }), now)).toBe(true);
    expect(reminderIsDue(project({ taskDueDate: "2026-12-12", dueDate: "2026-12-12" }), now)).toBe(false);
    expect(reminderIsDue(project({ taskDueDate: "2026-12-08", dueDate: "2026-12-08" }), now)).toBe(false);
    expect(reminderIsDue(project({ taskDueDate: null, dueDate: null }), now)).toBe(false);
    expect(reminderIsDue(project({ stage: "on_hold" }), now)).toBe(false);
    expect(reminderIsDue(project({ assigneeId: null }), now)).toBe(false);
    expect(reminderIsDue(project({ lastReminderAt: "2026-12-08T14:00:00.000Z" }), now)).toBe(false);
    expect(reminderIsDue(project({ taskDueDate: "2026-12-07", dueDate: "2026-12-07", lastReminderAt: "2026-12-07T15:00:00.000Z" }), now)).toBe(true);
  });

  it("puts every project for one person in a single message", () => {
    expect(reminderTarget(project(), [kenny])).toMatchObject({ name: "Kenny", phone: "+15551234567", reason: null });
    expect(reminderTarget(project(), [{ ...kenny, phone: null }]).reason).toBe("Add a mobile number for Kenny.");
    expect(reminderTarget(project({ assigneeId: null, responsibleName: null }), [kenny]).reason).toBe("No assignee is set.");
    const message = reminderMessage(
      [
        project(),
        project({
          id: "d2",
          title: "EMR Buildout",
          company: "Kapid Care",
          nextAction: "Need Dr. Ikes feedback on what he wants to do",
          taskDueDate: "2026-12-07",
          dueDate: "2026-12-07",
        }),
      ],
      now,
    );
    expect(message).toContain("Halley Integration");
    expect(message).toContain("Client: Asthma and Allergy");
    expect(message).toContain("Next step: Review the contract and figure out next steps");
    expect(message).toContain("Due: Dec 13, 2026 (in 5 days)");
    expect(message).toContain("EMR Buildout");
    expect(message).toContain("Client: Kapid Care");
    expect(message).toContain("1 day overdue");
    expect(message.indexOf("EMR Buildout")).toBeGreaterThan(message.indexOf("Halley Integration"));
  });
});
