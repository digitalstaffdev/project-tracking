import { describe, expect, it } from "vitest";
import { emptyDataset } from "../src/storage.ts";
import type { Dataset, Deal } from "../src/types.ts";
import { runReminders } from "./reminderRun.ts";
import type { TrackerStore } from "./tracker.ts";
import type { TextMessage } from "./twilio.ts";

const now = "2026-12-08T15:00:00.000Z";

function deal(partial: Partial<Deal>): Deal {
  return {
    id: partial.id ?? "d1",
    title: partial.title ?? "Halley Integration",
    company: partial.company ?? "Asthma and Allergy",
    stage: "in_conversation",
    nextAction: partial.nextAction ?? "Review the contract",
    nextActionOwner: "us",
    dueDate: partial.dueDate ?? "2026-12-13",
    description: null,
    startDate: null,
    projectDueDate: null,
    nextTask: null,
    responsibleName: partial.responsibleName ?? "Kenny",
    assigneeId: partial.assigneeId ?? "u-kenny",
    taskDueDate: partial.taskDueDate ?? "2026-12-13",
    lastReminderAt: null,
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

function seeded(initial: Dataset): TrackerStore & { read: () => Dataset } {
  let current = initial;
  return {
    read: () => current,
    async load() {
      return structuredClone(current);
    },
    async commit(mutate) {
      const result = mutate(structuredClone(current));
      if (!result.ok) return { ok: false, errors: result.errors };
      current = result.data;
      return { ok: true, data: structuredClone(result.data) };
    },
  };
}

describe("reminder run", () => {
  it("sends one text per person covering every project due that day", async () => {
    const messages: TextMessage[] = [];
    const data = emptyDataset();
    data.users = [
      { id: "u-kenny", name: "Kenny", email: "kenny@digitalstaff.dev", phone: "5551234567" },
      { id: "u-vuk", name: "Vuk", email: "vuk@digitalstaff.dev", phone: "5559876543" },
    ];
    data.deals = [
      deal({ id: "a", title: "Halley Integration", assigneeId: "u-kenny", taskDueDate: "2026-12-13", dueDate: "2026-12-13" }),
      deal({
        id: "b",
        title: "EMR Buildout",
        company: "Kapid Care",
        assigneeId: "u-kenny",
        responsibleName: "Kenny",
        taskDueDate: "2026-12-07",
        dueDate: "2026-12-07",
        nextAction: "Need Dr. Ikes feedback",
      }),
      deal({
        id: "c",
        title: "Custom Programming Project",
        company: null,
        assigneeId: "u-vuk",
        responsibleName: "Vuk",
        taskDueDate: "2026-12-11",
        dueDate: "2026-12-11",
      }),
      deal({ id: "d", title: "Too soon", assigneeId: "u-kenny", taskDueDate: "2026-12-20", dueDate: "2026-12-20" }),
    ];

    const tracker = seeded(data);
    const summary = await runReminders({
      tracker,
      now,
      sendSms: async (message) => {
        messages.push(message);
      },
    });

    expect(messages).toHaveLength(2);
    const kenny = messages.find((message) => message.to === "+15551234567");
    const vuk = messages.find((message) => message.to === "+15559876543");
    expect(kenny?.body).toContain("Halley Integration");
    expect(kenny?.body).toContain("EMR Buildout");
    expect(kenny?.body).not.toContain("Too soon");
    expect(vuk?.body).toContain("Custom Programming Project");
    expect(vuk?.body).not.toContain("Halley Integration");
    expect(summary.sent.map((item) => item.title).sort()).toEqual([
      "Custom Programming Project",
      "EMR Buildout",
      "Halley Integration",
    ]);
    const saved = tracker.read().deals;
    expect(saved.find((item) => item.id === "a")?.lastReminderAt).toBe(now);
    expect(saved.find((item) => item.id === "b")?.lastReminderAt).toBe(now);
    expect(saved.find((item) => item.id === "c")?.lastReminderAt).toBe(now);
    expect(saved.find((item) => item.id === "d")?.lastReminderAt).toBeNull();
  });
});
