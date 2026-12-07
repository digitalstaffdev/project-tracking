import { useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { OwnerBadge, StageBadge, UrgencyBadge } from "../components/Badges";
import { dueStatus, formatDateOnly, formatUpdated } from "../dates";
import { taskDue } from "../reminders";
import { parseDashboard, rememberDashboardQuery, selectionSearch } from "../dashboardState";
import { blockerForDeal, currentTaskAssigneeId, hasNextAction, overviewCounts, selectDeals, stageChoiceCounts, type QuickView } from "../queries";
import { lifecycleOf, STAGE_LABEL, stagesIn, type Lifecycle } from "../stages";
import { useStore } from "../store";
import type { AccountUser, Deal } from "../types";

const QUICK_VIEWS: { id: QuickView; label: string; hint: string }[] = [
  { id: "my_tasks", label: "My tasks", hint: "Assigned to you" },
  { id: "work_today", label: "Work today", hint: "Due today or overdue" },
  { id: "our_court", label: "Our court", hint: "Active actions with us" },
  { id: "waiting", label: "Waiting on them", hint: "Active actions with them" },
  { id: "needs_step", label: "Needs next step", hint: "Active deals without an action" },
];

const TABS: { id: Lifecycle; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "on_hold", label: "On hold" },
  { id: "closed", label: "Closed" },
];

export function DashboardPage() {
  const { data, today, user } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const selection = parseDashboard(location.search);
  useEffect(() => {
    document.title = "Deal Tracker";
    rememberDashboardQuery(location.search);
  }, [location.search]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("sample") !== "1") return;
    params.delete("sample");
    const search = params.toString();
    navigate({ pathname: "/", search: search ? `?${search}` : "" }, { replace: true });
  }, [location.search, navigate]);

  function show(next: typeof selection) {
    navigate({ pathname: "/", search: selectionSearch(next) }, { replace: true });
  }

  const signedInId =
    data.users.find((account) => user && account.email.toLowerCase() === user.email.toLowerCase())?.id ?? null;
  const counts = overviewCounts(data.deals, today, signedInId);
  const stageCounts = stageChoiceCounts(data.deals, selection.tab, selection.view, today, signedInId);
  const rows = selectDeals(data, selection, today, signedInId);
  const stageOptions = selection.tab === "on_hold" ? [] : stagesIn(selection.tab);

  return (
    <div className="app">
      <AppHeader />
      <main className="shell">
        <div className="page-intro">
          <h1>What needs attention</h1>
          <p className="quiet">Active work, who has the ball, and what is due.</p>
        </div>
        <div className="overview" role="group" aria-label="Morning overview">
          {QUICK_VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              className="overview-card"
              aria-pressed={selection.view === view.id}
              onClick={() =>
                show(
                  selection.view === view.id
                    ? { ...selection, tab: "active", view: null }
                    : { tab: "active", view: view.id, stage: null, query: "" },
                )
              }
            >
              <span className={`overview-icon view-${view.id}`} aria-hidden="true"><ViewIcon id={view.id} /></span>
              <span className="overview-copy">
                <span className="overview-label">{view.label}</span>
                <span className="overview-hint">{view.hint}</span>
              </span>
              <span className="overview-count">{counts[view.id]}</span>
            </button>
          ))}
        </div>
        <div className="tabs" role="group" aria-label="Lifecycle">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={selection.tab === tab.id}
              onClick={() => show({ tab: tab.id, view: null, stage: null, query: selection.query })}
            >
              {tab.label} <span className="tab-count">{counts[tab.id]}</span>
            </button>
          ))}
        </div>
        <label className="search">
          <span className="sr-only">Search</span>
          <span className="search-field">
            <SearchIcon />
            <input
              type="search"
              value={selection.query}
              placeholder="Title, company, name, email, or phone"
              onChange={(event) => show({ ...selection, query: event.target.value })}
            />
          </span>
        </label>
        {stageOptions.length > 0 ? (
          <div className="stage-filters" role="group" aria-label="Stage">
            <button type="button" aria-pressed={selection.stage === null} onClick={() => show({ ...selection, stage: null })}>
              All
            </button>
            {stageOptions.map((stage) => (
              <button
                key={stage}
                type="button"
                aria-pressed={selection.stage === stage}
                onClick={() => show({ ...selection, stage: selection.stage === stage ? null : stage })}
              >
                {STAGE_LABEL[stage]} ({stageCounts[stage] ?? 0})
              </button>
            ))}
          </div>
        ) : null}
        {selection.view === "work_today" ? <p className="quiet">Overdue first, then due today.</p> : null}
        {selection.view === "our_court" ? <p className="quiet">Soonest due date first. Undated actions are last.</p> : null}
        {rows.length === 0 ? (
          <p className="empty" role="status">
            {emptyMessage(data.deals.length, selection.query)}
          </p>
        ) : (
          <div className="issue-scroll">
            <table className="issue-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Client</th>
                  <th>Status</th>
                  <th>Assignee</th>
                  <th>Current task</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((deal) => (
                  <DealRow
                    key={deal.id}
                    deal={deal}
                    today={today}
                    users={data.users}
                    assigneeId={currentTaskAssigneeId(data, deal)}
                    blocker={blockerForDeal(data, deal.id)?.title ?? null}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function ViewIcon({ id }: { id: QuickView }) {
  if (id === "my_tasks") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5 19c1.2-3 3.6-4.5 7-4.5S17.8 16 19 19" />
      </svg>
    );
  }
  if (id === "work_today") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M4 10h16" />
      </svg>
    );
  }
  if (id === "our_court") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M7 7h11M14 4l4 3-4 3M17 17H6M10 14l-4 3 4 3" />
      </svg>
    );
  }
  if (id === "waiting") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v5l3 2" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="5" y="4" width="14" height="16" rx="2" />
      <path d="M8 9h8M8 13h5" />
    </svg>
  );
}

function emptyMessage(total: number, query: string): string {
  if (total === 0) return "No deals yet. Add a deal to see what is active and what needs a next step.";
  if (query.trim()) return "No deals match this search.";
  return "No deals in this view.";
}

function DealRow({
  deal,
  today,
  users,
  assigneeId,
  blocker,
}: {
  deal: Deal;
  today: string;
  users: AccountUser[];
  assigneeId: string | null;
  blocker: string | null;
}) {
  const active = lifecycleOf(deal.stage) === "active";
  const assignee = assigneeId ? users.find((user) => user.id === assigneeId) : undefined;
  const due = taskDue(deal);
  const status = deal.nextActionOwner === "us" && due ? dueStatus(due, today) : "none";
  return (
    <tr>
      <td>
        <Link className="issue-link" to={`/deals/${deal.id}`}>
          {deal.title}
        </Link>
        {blocker ? (
          <p className="blocker-line">
            Blocked by <strong>{blocker}</strong>
          </p>
        ) : null}
        {deal.nextTask ? <p className="project-line quiet">Next: {deal.nextTask}</p> : null}
      </td>
      <td>{deal.company ?? "—"}</td>
      <td>
        <StageBadge stage={deal.stage} />
      </td>
      <td className={assignee ? undefined : "quiet"}>{assignee?.name ?? "—"}</td>
      <td>
        <div className="task-cell">
          {active && hasNextAction(deal) && deal.nextAction ? (
            <span>{deal.nextAction}</span>
          ) : active ? (
            <span className="quiet">Needs next step</span>
          ) : (
            <span className="quiet">Updated {formatUpdated(deal.updatedAt)}</span>
          )}
          {deal.nextActionOwner ? <OwnerBadge owner={deal.nextActionOwner} /> : null}
        </div>
      </td>
      <td>
        {due ? (
          <span className="deal-meta">
            {status === "overdue" || status === "today" ? <UrgencyBadge status={status} /> : null}
            <time dateTime={due}>{formatDateOnly(due)}</time>
          </span>
        ) : (
          <span className="quiet">—</span>
        )}
      </td>
    </tr>
  );
}
