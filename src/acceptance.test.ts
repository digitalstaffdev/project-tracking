import { describe, expect, it } from "vitest";
import { addDays, dueStatus, isValidDateOnly, localToday } from "./dates";
import { parseDashboard, selectionSearch } from "./dashboardState";
import { buildSampleDataset, SAMPLE_IDS } from "./fixtures";
import {
  addContact,
  addNote,
  addProjectTask,
  completeNextMove,
  createDeal,
  removeContact,
  removeProjectTask,
  updateDealDetails,
  updateNextMove,
  updateProjectTask,
  type IdSource,
  type MutationResult,
} from "./mutations";
import { blockerForDeal, currentTaskAssigneeId, notesForDeal, overviewCounts, selectDeals, tasksForDeal, type DashboardSelection } from "./queries";
import { emptyDataset } from "./storage";
import type { Dataset, Deal } from "./types";

const today = "2026-12-06";

function clock(): IdSource {
  let n = 1;
  let time = Date.parse("2026-12-06T18:00:00.000Z");
  return {
    id: () => `00000000-0000-4000-8000-${String(n++).padStart(12, "0")}`,
    now: () => new Date(time++).toISOString(),
  };
}

function dataOf(result: MutationResult): Dataset {
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.data;
}

function deal(partial: Partial<Deal> & Pick<Deal, "id" | "title">): Deal {
  return {
    company: partial.company ?? null,
    stage: partial.stage ?? "new",
    nextAction: partial.nextAction ?? null,
    nextActionOwner: partial.nextActionOwner ?? null,
    dueDate: partial.dueDate ?? null,
    description: partial.description ?? null,
    startDate: partial.startDate ?? null,
    projectDueDate: partial.projectDueDate ?? null,
    nextTask: partial.nextTask ?? null,
    responsibleName: partial.responsibleName ?? null,
    assigneeId: partial.assigneeId ?? null,
    taskDueDate: partial.taskDueDate ?? null,
    lastReminderAt: partial.lastReminderAt ?? null,
    createdAt: partial.createdAt ?? "2026-12-01T00:00:00.000Z",
    updatedAt: partial.updatedAt ?? "2026-12-01T00:00:00.000Z",
    id: partial.id,
    title: partial.title,
  };
}

function dataset(deals: Deal[], extras: Partial<Dataset> = {}): Dataset {
  return {
    version: 1,
    deals,
    contacts: extras.contacts ?? [],
    notes: extras.notes ?? [],
    tasks: extras.tasks ?? [],
    teamMembers: extras.teamMembers ?? [],
    users: extras.users ?? [],
  };
}

function titles(data: Dataset, selection: DashboardSelection): string[] {
  return selectDeals(data, selection, today).map((item) => item.title);
}

const active = (view: DashboardSelection["view"] = null, extra: Partial<DashboardSelection> = {}): DashboardSelection => ({
  tab: "active",
  view,
  stage: null,
  query: "",
  ...extra,
});

describe("dates stay on the local calendar", () => {
  it("reads the local calendar date instead of a UTC date-only parse", () => {
    expect(localToday(new Date(2026, 11, 6, 0, 30))).toBe("2026-12-06");
    expect(dueStatus("2026-12-06", "2026-12-06")).toBe("today");
    expect(dueStatus("2026-12-05", "2026-12-06")).toBe("overdue");
    expect(dueStatus("2026-12-07", "2026-12-06")).toBe("scheduled");
    expect(isValidDateOnly("2026-02-31")).toBe(false);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("dashboard queues", () => {
  const rows = dataset([
    deal({ id: "y", title: "Yesterday", stage: "proposal", nextAction: "Send revised quote", nextActionOwner: "us", dueDate: "2026-12-05", updatedAt: "2026-12-06T15:00:00.000Z" }),
    deal({ id: "t", title: "Today", stage: "decision", nextAction: "Call", nextActionOwner: "us", dueDate: "2026-12-06", updatedAt: "2026-12-06T16:00:00.000Z" }),
    deal({ id: "n", title: "Tomorrow", stage: "proposal", nextAction: "Email", nextActionOwner: "us", dueDate: "2026-12-07", updatedAt: "2026-12-06T17:00:00.000Z" }),
    deal({ id: "u", title: "Undated", stage: "in_conversation", nextAction: "Draft questions", nextActionOwner: "us", dueDate: null, updatedAt: "2026-12-06T18:00:00.000Z" }),
    deal({ id: "w", title: "Waiting", stage: "in_conversation", nextAction: "Client to confirm", nextActionOwner: "them", dueDate: null, updatedAt: "2026-12-06T19:00:00.000Z" }),
    deal({ id: "e", title: "Empty", stage: "new", updatedAt: "2026-12-06T20:00:00.000Z" }),
    deal({ id: "older", title: "Older overdue", stage: "proposal", nextAction: "Chase", nextActionOwner: "us", dueDate: "2026-12-05", updatedAt: "2026-12-06T12:00:00.000Z" }),
  ]);

  it("puts overdue before due today and leaves tomorrow out of work today", () => {
    expect(titles(rows, active("work_today"))).toEqual(["Yesterday", "Older overdue", "Today"]);
    expect(titles(rows, active("our_court"))).toEqual(["Yesterday", "Older overdue", "Today", "Tomorrow", "Undated"]);
    expect(dueStatus("2026-12-05", today)).toBe("overdue");
    expect(dueStatus("2026-12-06", today)).toBe("today");
  });

  it("keeps an undated internal action in our court and a blank deal in needs next step", () => {
    expect(titles(rows, active("our_court"))).toContain("Undated");
    expect(titles(rows, active("work_today"))).not.toContain("Undated");
    expect(titles(rows, active("waiting"))).not.toContain("Undated");
    expect(titles(rows, active("needs_step"))).toEqual(["Empty"]);
    expect(titles(rows, active())).toEqual(["Empty", "Waiting", "Undated", "Tomorrow", "Today", "Yesterday", "Older overdue"]);
  });

  it("uses the latest update as the tie-breaker and ignores search in the counts", () => {
    const counts = overviewCounts(rows.deals, today);
    const searched = selectDeals(rows, active("work_today", { query: "Today" }), today);
    expect(searched.map((item) => item.title)).toEqual(["Today"]);
    expect(overviewCounts(rows.deals, today)).toEqual(counts);
    expect(counts.work_today).toBe(3);
    expect(counts.our_court).toBe(5);
  });

  it("shows active projects assigned to the signed-in person", () => {
    const data = dataset([
      deal({ id: "mine", title: "Mine", stage: "in_conversation", assigneeId: "u-miljan" }),
      deal({ id: "kenny", title: "Kennys", stage: "in_conversation", assigneeId: "u-kenny" }),
      deal({ id: "held", title: "Held", stage: "on_hold", assigneeId: "u-miljan" }),
    ]);
    expect(overviewCounts(data.deals, today, "u-miljan").my_tasks).toBe(1);
    expect(selectDeals(data, active("my_tasks"), today, "u-miljan").map((item) => item.title)).toEqual(["Mine"]);
    expect(selectDeals(data, active("my_tasks"), today, null)).toEqual([]);
  });
});

describe("stage changes, contacts, and notes", () => {
  const ids = clock();

  it("clears a due date when the action moves to them", () => {
    let data = dataset([
      deal({
        id: "d1",
        title: "Quote",
        stage: "proposal",
        nextAction: "Send quote",
        nextActionOwner: "us",
        dueDate: "2026-12-05",
      }),
    ]);
    data = dataOf(updateNextMove(data, "d1", { nextAction: "Client to review quote", nextActionOwner: "them", dueDate: "2026-12-05" }, ids));
    const dealRow = data.deals[0]!;
    expect(dealRow.dueDate).toBeNull();
    expect(dealRow.nextActionOwner).toBe("them");
    expect(titles(data, active("work_today"))).toEqual([]);
    expect(titles(data, active("our_court"))).toEqual([]);
    expect(titles(data, active("waiting"))).toEqual(["Quote"]);
  });

  it("requires a person when the next step is in our court", () => {
    const data = dataset(
      [deal({ id: "d1", title: "Quote", stage: "proposal", nextAction: "Send quote", nextActionOwner: "us" })],
      { users: [{ id: "u-miljan", name: "Miljan", email: "miljan@example.com", phone: null }] },
    );
    expect(updateNextMove(data, "d1", { nextAction: "Send the contract", nextActionOwner: "us", dueDate: "2026-12-13" }, ids).ok).toBe(false);
    const saved = dataOf(
      updateNextMove(data, "d1", { nextAction: "Send the contract", nextActionOwner: "us", dueDate: "2026-12-13", assigneeId: "u-miljan" }, ids),
    );
    expect(saved.deals[0]).toMatchObject({
      nextAction: "Send the contract",
      nextActionOwner: "us",
      dueDate: "2026-12-13",
      assigneeId: "u-miljan",
      responsibleName: "Miljan",
    });
  });

  it("pauses and closes deals, then reopens without restoring the old step", () => {
    let data = dataset([
      deal({ id: "pause", title: "Pause me", stage: "decision", nextAction: "Wait for legal", nextActionOwner: "us", dueDate: "2026-12-06" }),
      deal({ id: "win", title: "Win me", stage: "proposal", nextAction: "Send contract", nextActionOwner: "us", dueDate: "2026-12-06" }),
      deal({ id: "lose", title: "Lose me", stage: "new", nextAction: "Follow up", nextActionOwner: "us", dueDate: "2026-12-04" }),
      deal({ id: "stop", title: "Stop me", stage: "in_conversation", nextAction: "Intro call", nextActionOwner: "them" }),
    ]);
    data = {
      ...data,
      contacts: [{ id: "c1", dealId: "pause", name: "Ada", role: null, email: null, phone: null }],
      notes: [{ id: "n1", dealId: "pause", body: "Kept", createdAt: "2026-12-01T00:00:00.000Z" }],
    };
    const details = (id: string, stage: string, note = "", nextAction = "", owner: "" | "us" | "them" = "") =>
      dataOf(updateDealDetails(data, id, { title: data.deals.find((item) => item.id === id)!.title, company: "", stage, note, nextAction, nextActionOwner: owner, dueDate: "" }, ids));

    data = details("pause", "on_hold", "Paused for budget.");
    data = details("win", "won");
    data = details("lose", "lost", "They chose someone else.");
    data = details("stop", "shut_down", "Poor fit.");

    expect(titles(data, { tab: "on_hold", view: null, stage: null, query: "" })).toEqual(["Pause me"]);
    expect(titles(data, { tab: "closed", view: null, stage: "won", query: "" })).toEqual(["Win me"]);
    expect(titles(data, { tab: "closed", view: null, stage: "lost", query: "" })).toEqual(["Lose me"]);
    expect(titles(data, { tab: "closed", view: null, stage: "shut_down", query: "" })).toEqual(["Stop me"]);
    expect(titles(data, active("work_today"))).toEqual([]);
    expect(data.deals.find((item) => item.id === "pause")).toMatchObject({ nextAction: null, nextActionOwner: null, dueDate: null });
    expect(data.contacts.map((item) => item.name)).toEqual(["Ada"]);
    expect(notesForDeal(data, "pause").map((item) => item.body)).toContain("Kept");
    expect(notesForDeal(data, "pause").map((item) => item.body)).toContain("Paused for budget.");

    data = dataOf(
      updateDealDetails(data, "pause", {
        title: "Pause me",
        company: "",
        stage: "in_conversation",
        note: "",
        nextAction: "Send a fresh outline",
        nextActionOwner: "us",
        dueDate: "2026-12-08",
      }, ids),
    );
    expect(titles(data, active())).toEqual(["Pause me"]);
    expect(data.deals.find((item) => item.id === "pause")).toMatchObject({
      nextAction: "Send a fresh outline",
      nextActionOwner: "us",
      dueDate: "2026-12-08",
    });
    expect(data.contacts).toHaveLength(1);

    data = dataOf(updateDealDetails(data, "win", {
      title: "Win me",
      company: "",
      stage: "new",
      note: "",
      nextAction: "",
      nextActionOwner: "",
      dueDate: "",
    }, ids));
    expect(data.deals.find((item) => item.id === "win")).toMatchObject({
      stage: "new",
      nextAction: null,
      nextActionOwner: null,
      dueDate: null,
    });
    expect(titles(data, active("needs_step"))).toContain("Win me");
  });

  it("does not restore a legacy action when a closed deal is reopened blank", () => {
    const data = dataset([
      deal({ id: "old", title: "Legacy", stage: "on_hold", nextAction: "Old step", nextActionOwner: "us", dueDate: "2026-01-01" }),
    ]);
    const next = dataOf(updateDealDetails(data, "old", {
      title: "Legacy",
      company: "",
      stage: "new",
      note: "",
      nextAction: "",
      nextActionOwner: "",
      dueDate: "",
    }, ids));
    expect(next.deals[0]).toMatchObject({ nextAction: null, nextActionOwner: null, dueDate: null, stage: "new" });
  });

  it("keeps the current action when the stage stays active", () => {
    const data = dataset([
      deal({ id: "a", title: "Keep", stage: "new", nextAction: "Send quote", nextActionOwner: "us", dueDate: "2026-12-06" }),
    ]);
    const next = dataOf(updateDealDetails(data, "a", {
      title: "Keep renamed",
      company: "Acme",
      stage: "proposal",
      note: "Moved to proposal.",
      nextAction: "",
      nextActionOwner: "",
      dueDate: "",
    }, ids));
    expect(next.deals[0]).toMatchObject({
      title: "Keep renamed",
      company: "Acme",
      stage: "proposal",
      nextAction: "Send quote",
      dueDate: "2026-12-06",
    });
    expect(notesForDeal(next, "a").map((item) => item.body)).toEqual(["Moved to proposal."]);
  });

  it("finds a deal from the second contact and lists notes newest first", () => {
    let data = dataOf(createDeal(emptyDataset(), { title: "Rollout", company: "Maple Row Dental" }, ids));
    const id = data.deals[0]!.id;
    data = dataOf(addContact(data, id, { name: "Priya Shah", role: "Office manager", email: "priya@maplerow.example", phone: "+1 555-014-4820" }, ids));
    data = dataOf(addContact(data, id, { name: "Jonah Ellis", role: "Operations", email: "jonah@maplerow.example", phone: "(555) 019-2200" }, ids));
    data = dataOf(addNote(data, id, "Intro call.\nThree locations.", ids));
    data = dataOf(addNote(data, id, "Asked for a revised quote.", ids));
    expect(data.contacts.map((item) => item.name)).toEqual(["Priya Shah", "Jonah Ellis"]);
    expect(titles(data, active(null, { query: "jonah" }))).toEqual(["Rollout"]);
    expect(titles(data, active(null, { query: "555-019" }))).toEqual(["Rollout"]);
    expect(titles(data, active(null, { query: "MAPLEROW" }))).toEqual(["Rollout"]);
    expect(notesForDeal(data, id).map((item) => item.body)).toEqual(["Asked for a revised quote.", "Intro call.\nThree locations."]);
    expect(data.deals[0]).toMatchObject({ stage: "new", nextAction: null, nextActionOwner: null });
    const removed = dataOf(removeContact(data, data.contacts[1]!.id, ids));
    expect(removed.contacts.map((item) => item.name)).toEqual(["Priya Shah"]);
  });

  it("rejects an owner or due date without a next action", () => {
    const data = dataset([deal({ id: "d", title: "Bare", stage: "new" })]);
    const missing = updateNextMove(data, "d", { nextAction: "", nextActionOwner: "us", dueDate: "" }, ids);
    expect(missing.ok).toBe(false);
    const badEmail = addContact(data, "d", { name: "Ada", role: "", email: "not-an-email", phone: "+44 20 7946 0991 ext 2" }, ids);
    expect(badEmail.ok).toBe(false);
    const phone = dataOf(addContact(data, "d", { name: "Ada", role: "", email: "", phone: "+44 20 7946 0991 ext 2" }, ids));
    expect(phone.contacts[0]?.phone).toBe("+44 20 7946 0991 ext 2");
  });
});

describe("sample data and dashboard address", () => {
  it("matches the morning overview with fictional deals", () => {
    const data = buildSampleDataset(today);
    expect(titles(data, active("work_today"))).toEqual(["Revised warehouse quote", "Pricing confirmation"]);
    expect(titles(data, active("our_court"))).toEqual([
      "Revised warehouse quote",
      "Pricing confirmation",
      "Three-location rollout",
      "Spring proposal",
      "Discovery questions",
    ]);
    expect(titles(data, active("waiting"))).toEqual(["Location count"]);
    expect(titles(data, active("needs_step"))).toEqual(["New Wharf Studio"]);
    expect(titles(data, { tab: "closed", view: null, stage: null, query: "" }).sort()).toEqual(["Brand retainer", "Catering pilot", "Lobby refresh"].sort());
    expect(titles(data, active(null, { query: "Jonah" }))).toEqual(["Three-location rollout"]);
    expect(notesForDeal(data, SAMPLE_IDS.maple).map((item) => item.body)[0]).toContain("revised quote");
    const counts = overviewCounts(data.deals, today);
    expect(counts).toMatchObject({ work_today: 2, our_court: 5, waiting: 1, needs_step: 1, active: 7, on_hold: 1, closed: 3, won: 1, lost: 1, shut_down: 1 });
  });

  it("keeps one open blocker and nests a subtask under a task", () => {
    const ids = clock();
    const base = dataset([deal({ id: "job", title: "Buildout" })]);
    const withParent = dataOf(addProjectTask(base, "job", { title: "Waiting on the clinic", owner: "them", dueDate: "2026-12-20" }, ids));
    const parent = tasksForDeal(withParent, "job")[0]!;
    const withChild = dataOf(addProjectTask(withParent, "job", { title: "Send the form", parentId: parent.id, owner: "them", dueDate: "2026-12-21" }, ids));
    const marked = dataOf(updateProjectTask(withChild, parent.id, { blocker: true }, ids));
    const child = tasksForDeal(marked, "job").find((task) => task.parentId === parent.id)!;
    const switched = dataOf(updateProjectTask(marked, child.id, { blocker: true }, ids));
    expect(blockerForDeal(switched, "job")?.title).toBe("Send the form");
    const ours = dataOf(updateProjectTask(switched, child.id, { current: true, owner: "us", assigneeId: "u-miljan", dueDate: "2026-12-21" }, ids));
    const project = ours.deals[0]!;
    project.assigneeId = "u-kenny";
    expect(currentTaskAssigneeId(ours, project)).toBe("u-miljan");
    const theirs = dataOf(updateProjectTask(ours, child.id, { owner: "them", current: true }, ids));
    expect(currentTaskAssigneeId(theirs, { ...theirs.deals[0]!, assigneeId: "u-kenny" })).toBeNull();
    expect(tasksForDeal(switched, "job").filter((task) => task.blocker)).toHaveLength(1);
    expect(addProjectTask(switched, "job", { title: "Too deep", parentId: child.id, owner: "them", dueDate: "2026-12-22" }, ids)).toMatchObject({ ok: false });
    const removed = dataOf(removeProjectTask(switched, parent.id, ids));
    expect(tasksForDeal(removed, "job")).toEqual([]);
  });

  it("asks for a person when the task is for us, then follows the task chosen next", () => {
    const ids = clock();
    const users = [{ id: "u-miljan", name: "Miljan", email: "miljan@example.com", phone: null }];
    const base = dataset([deal({ id: "job", title: "Buildout", stage: "in_conversation" })], { users });
    expect(addProjectTask(base, "job", { title: "Call", owner: "us", dueDate: "2026-12-20" }, ids).ok).toBe(false);
    const added = dataOf(addProjectTask(base, "job", { title: "Call the clinic", owner: "us", assigneeId: "u-miljan", dueDate: "2026-12-20" }, ids));
    const task = tasksForDeal(added, "job")[0]!;
    const chosen = dataOf(updateProjectTask(added, task.id, { current: true }, ids));
    expect(chosen.deals[0]).toMatchObject({
      nextAction: "Call the clinic",
      nextActionOwner: "us",
      assigneeId: "u-miljan",
      taskDueDate: "2026-12-20",
    });
    const done = dataOf(updateProjectTask(chosen, task.id, { done: true }, ids));
    expect(done.deals[0]).toMatchObject({ nextAction: null, nextActionOwner: null, taskDueDate: null, dueDate: null });
    expect(tasksForDeal(done, "job")[0]).toMatchObject({ done: true, current: false });
  });

  it("archives the step sitting in next move", () => {
    const ids = clock();
    const users = [{ id: "u-miljan", name: "Miljan", email: "miljan@example.com", phone: null }];
    const base = dataset(
      [deal({ id: "job", title: "Buildout", stage: "in_conversation", nextAction: "Send the form", nextActionOwner: "us", dueDate: "2026-12-20", assigneeId: "u-miljan" })],
      { users },
    );
    const done = dataOf(completeNextMove(base, "job", ids));
    expect(done.deals[0]).toMatchObject({ nextAction: null, nextActionOwner: null, dueDate: null, taskDueDate: null });
    expect(tasksForDeal(done, "job")[0]).toMatchObject({ title: "Send the form", done: true, current: false, owner: "us", assigneeId: "u-miljan", dueDate: "2026-12-20" });
  });

  it("parses tabs, views, and stages", () => {
    expect(parseDashboard("")).toEqual({ tab: "active", view: null, stage: null, query: "" });
    expect(selectionSearch({ tab: "active", view: "work_today", stage: null, query: "" })).toBe("?view=work_today");
    expect(parseDashboard("?tab=closed&stage=won")).toMatchObject({ tab: "closed", stage: "won", view: null });
    expect(parseDashboard("?tab=active&stage=won").stage).toBeNull();
    expect(parseDashboard("?tab=closed&view=work_today").view).toBeNull();
    expect(parseDashboard("?q=Ada").query).toBe("Ada");
  });
});
