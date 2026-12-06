import { describe, expect, it } from "vitest";
import { dateOnly, mapDeal } from "./rows.ts";

describe("database row mapping", () => {
  it("keeps a date-only value on that calendar day", () => {
    expect(dateOnly(new Date("2026-12-05T00:00:00.000Z"))).toBe("2026-12-05");
    expect(dateOnly("2026-12-05")).toBe("2026-12-05");
    expect(dateOnly(null)).toBeNull();
  });

  it("maps a deal row into the app record", () => {
    const deal = mapDeal({
      id: "10000000-0000-4000-8000-000000000001",
      title: "Revised warehouse quote",
      company: "Copperline Roofing",
      stage: "proposal",
      next_action: "Send revised quote",
      next_action_owner: "us",
      due_date: new Date("2026-12-05T00:00:00.000Z"),
      description: "Roof replacement",
      start_date: "2026-10-16",
      project_due_date: null,
      next_task: "Turn on scheduling",
      responsible_name: "Kenny",
      assignee_id: "10000000-0000-4000-8000-0000000000c0",
      task_due_date: new Date("2026-12-13T00:00:00.000Z"),
      last_reminder_at: null,
      created_at: new Date("2026-12-06T15:00:00.000Z"),
      updated_at: "2026-12-06T16:00:00.000Z",
    });
    expect(deal).toEqual({
      id: "10000000-0000-4000-8000-000000000001",
      title: "Revised warehouse quote",
      company: "Copperline Roofing",
      stage: "proposal",
      nextAction: "Send revised quote",
      nextActionOwner: "us",
      dueDate: "2026-12-05",
      description: "Roof replacement",
      startDate: "2026-10-16",
      projectDueDate: null,
      nextTask: "Turn on scheduling",
      responsibleName: "Kenny",
      assigneeId: "10000000-0000-4000-8000-0000000000c0",
      taskDueDate: "2026-12-13",
      lastReminderAt: null,
      createdAt: "2026-12-06T15:00:00.000Z",
      updatedAt: "2026-12-06T16:00:00.000Z",
    });
  });
});
