import { dueStatus } from "./dates";
import { dealMatchesQuery } from "./search";
import { isActiveStage, lifecycleOf, type Lifecycle, type Stage } from "./stages";
import type { Contact, Dataset, Deal, Note, ProjectTask } from "./types";

export type QuickView = "my_tasks" | "work_today" | "our_court" | "waiting" | "needs_step";

export type DashboardSelection = {
  tab: Lifecycle;
  view: QuickView | null;
  stage: Stage | null;
  query: string;
};

export function hasNextAction(deal: Deal): boolean {
  return Boolean(deal.nextAction?.trim());
}

export function inOurCourt(deal: Deal): boolean {
  return isActiveStage(deal.stage) && hasNextAction(deal) && deal.nextActionOwner === "us";
}

export function inWaiting(deal: Deal): boolean {
  return isActiveStage(deal.stage) && hasNextAction(deal) && deal.nextActionOwner === "them";
}

export function needsNextStep(deal: Deal): boolean {
  return isActiveStage(deal.stage) && !hasNextAction(deal);
}

export function isMyTask(deal: Deal, userId: string | null): boolean {
  return Boolean(userId) && isActiveStage(deal.stage) && deal.assigneeId === userId;
}

export function inWorkToday(deal: Deal, today: string): boolean {
  const status = dueStatus(deal.dueDate, today);
  return inOurCourt(deal) && (status === "overdue" || status === "today");
}

export function contactsForDeal(data: Dataset, dealId: string): Contact[] {
  return data.contacts.filter((contact) => contact.dealId === dealId);
}

export function tasksForDeal(data: Dataset, dealId: string): ProjectTask[] {
  return (data.tasks ?? [])
    .filter((task) => task.dealId === dealId)
    .sort((a, b) => a.position - b.position || a.title.localeCompare(b.title));
}

/** The open task that has to finish before the project can move forward. */
export function blockerForDeal(data: Dataset, dealId: string): ProjectTask | null {
  return tasksForDeal(data, dealId).find((task) => task.blocker && !task.done) ?? null;
}

/** Person responsible for the step sitting in Next move. Empty when that step is theirs or missing. */
export function currentTaskAssigneeId(data: Dataset, deal: Deal): string | null {
  const current = tasksForDeal(data, deal.id).find((task) => task.current && !task.done);
  if (current) return current.owner === "us" ? current.assigneeId : null;
  if (isActiveStage(deal.stage) && hasNextAction(deal) && deal.nextActionOwner === "us") return deal.assigneeId;
  return null;
}

export function notesForDeal(data: Dataset, dealId: string): Note[] {
  return data.notes
    .filter((note) => note.dealId === dealId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

export type OverviewCounts = Record<QuickView | Lifecycle | "won" | "lost" | "shut_down", number>;

export function overviewCounts(deals: Deal[], today: string, userId: string | null = null): OverviewCounts {
  const counts: OverviewCounts = {
    my_tasks: 0,
    work_today: 0,
    our_court: 0,
    waiting: 0,
    needs_step: 0,
    active: 0,
    on_hold: 0,
    closed: 0,
    won: 0,
    lost: 0,
    shut_down: 0,
  };
  for (const deal of deals) {
    counts[lifecycleOf(deal.stage)] += 1;
    if (deal.stage === "won" || deal.stage === "lost" || deal.stage === "shut_down") counts[deal.stage] += 1;
    if (isMyTask(deal, userId)) counts.my_tasks += 1;
    if (inWorkToday(deal, today)) counts.work_today += 1;
    if (inOurCourt(deal)) counts.our_court += 1;
    if (inWaiting(deal)) counts.waiting += 1;
    if (needsNextStep(deal)) counts.needs_step += 1;
  }
  return counts;
}

/** Stage totals for the current tab and quick view, ignoring search and the stage chip. */
export function stageChoiceCounts(
  deals: Deal[],
  tab: Lifecycle,
  view: QuickView | null,
  today: string,
  userId: string | null = null,
): Partial<Record<Stage, number>> {
  const counts: Partial<Record<Stage, number>> = {};
  for (const deal of deals) {
    if (lifecycleOf(deal.stage) !== tab) continue;
    if (tab === "active" && view && !matchesQuickView(deal, view, today, userId)) continue;
    counts[deal.stage] = (counts[deal.stage] ?? 0) + 1;
  }
  return counts;
}

export function selectDeals(data: Dataset, selection: DashboardSelection, today: string, userId: string | null = null): Deal[] {
  const view = selection.tab === "active" ? selection.view : null;
  const rows = data.deals.filter((deal) => {
    if (lifecycleOf(deal.stage) !== selection.tab) return false;
    if (view && !matchesQuickView(deal, view, today, userId)) return false;
    if (selection.stage && deal.stage !== selection.stage) return false;
    return dealMatchesQuery(deal, contactsForDeal(data, deal.id), selection.query);
  });
  return sortDeals(rows, view);
}

function matchesQuickView(deal: Deal, view: QuickView, today: string, userId: string | null): boolean {
  switch (view) {
    case "my_tasks":
      return isMyTask(deal, userId);
    case "work_today":
      return inWorkToday(deal, today);
    case "our_court":
      return inOurCourt(deal);
    case "waiting":
      return inWaiting(deal);
    case "needs_step":
      return needsNextStep(deal);
  }
}

function byUpdatedDesc(a: Deal, b: Deal): number {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? 1 : -1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function byDueThenUpdated(a: Deal, b: Deal): number {
  if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
  if (a.dueDate && !b.dueDate) return -1;
  if (!a.dueDate && b.dueDate) return 1;
  return byUpdatedDesc(a, b);
}

function sortDeals(deals: Deal[], view: QuickView | null): Deal[] {
  const copy = [...deals];
  if (view === "my_tasks" || view === "work_today" || view === "our_court") copy.sort(byDueThenUpdated);
  else copy.sort(byUpdatedDesc);
  return copy;
}
