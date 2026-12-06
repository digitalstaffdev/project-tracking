import type { DashboardSelection, QuickView } from "./queries";
import { isStage, lifecycleOf, type Lifecycle } from "./stages";

export const DASHBOARD_QUERY_KEY = "deal-tracker:dashboard-query";

const TABS: readonly Lifecycle[] = ["active", "on_hold", "closed"];
const VIEWS: readonly QuickView[] = ["my_tasks", "work_today", "our_court", "waiting", "needs_step"];

export function parseDashboard(search: string): DashboardSelection {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const tabParam = params.get("tab");
  const tab: Lifecycle = TABS.includes(tabParam as Lifecycle) ? (tabParam as Lifecycle) : "active";
  const viewParam = params.get("view");
  const view = VIEWS.includes(viewParam as QuickView) ? (viewParam as QuickView) : null;
  const stageParam = params.get("stage");
  const stage = isStage(stageParam) && lifecycleOf(stageParam) === tab ? stageParam : null;
  return {
    tab,
    view: tab === "active" ? view : null,
    stage,
    query: params.get("q") ?? "",
  };
}

export function toSearchParams(selection: DashboardSelection): URLSearchParams {
  const params = new URLSearchParams();
  if (selection.tab !== "active") params.set("tab", selection.tab);
  if (selection.tab === "active" && selection.view) params.set("view", selection.view);
  if (selection.stage) params.set("stage", selection.stage);
  if (selection.query) params.set("q", selection.query);
  return params;
}

export function selectionSearch(selection: DashboardSelection): string {
  const value = toSearchParams(selection).toString();
  return value ? `?${value}` : "";
}

export function rememberDashboardQuery(search: string): void {
  try {
    const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    params.delete("sample");
    const next = params.toString();
    sessionStorage.setItem(DASHBOARD_QUERY_KEY, next ? `?${next}` : "");
  } catch {
    // Returning from a deal still works through browser history.
  }
}

export function dashboardReturnPath(): string {
  try {
    const search = sessionStorage.getItem(DASHBOARD_QUERY_KEY) ?? "";
    return search ? `/${search}` : "/";
  } catch {
    return "/";
  }
}
