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
      createdAt: "2026-12-06T15:00:00.000Z",
      updatedAt: "2026-12-06T16:00:00.000Z",
    });
  });
});
