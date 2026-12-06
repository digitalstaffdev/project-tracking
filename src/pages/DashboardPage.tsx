import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { OwnerBadge, StageBadge, UrgencyBadge } from "../components/Badges";
import { CreateDealDialog } from "../components/CreateDealDialog";
import { ReminderPanel } from "../components/ReminderPanel";
import { dueStatus, formatDateOnly, formatUpdated } from "../dates";
import { assigneeOf, taskDue } from "../reminders";
import { parseDashboard, rememberDashboardQuery, selectionSearch } from "../dashboardState";
import { hasNextAction, overviewCounts, selectDeals, stageChoiceCounts, type QuickView } from "../queries";
import { lifecycleOf, STAGE_LABEL, stagesIn, type Lifecycle } from "../stages";
import { useStore } from "../store";
import type { AccountUser, Deal } from "../types";

const QUICK_VIEWS: { id: QuickView; label: string; hint: string }[] = [
  { id: "work_today", label: "Work today", hint: "Ours, due today or overdue" },
  { id: "our_court", label: "Our court", hint: "Active actions owned by us" },
  { id: "waiting", label: "Waiting on them", hint: "Active actions owned by them" },
  { id: "needs_step", label: "Needs next step", hint: "Active deals with no next action" },
];

const TABS: { id: Lifecycle; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "on_hold", label: "On hold" },
  { id: "closed", label: "Closed" },
];

export function DashboardPage() {
  const { data, today } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const selection = parseDashboard(location.search);
  const [creating, setCreating] = useState(false);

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

  const counts = overviewCounts(data.deals, today);
  const stageCounts = stageChoiceCounts(data.deals, selection.tab, selection.view, today);
  const rows = selectDeals(data, selection, today);
  const stageOptions = selection.tab === "on_hold" ? [] : stagesIn(selection.tab);

  return (
    <div className="app">
      <AppHeader>
        <button className="header-action" type="button" onClick={() => setCreating(true)}>
          Add deal
        </button>
      </AppHeader>
      <main className="shell">
        <div className="page-intro">
          <h1>What needs attention</h1>
          <p className="quiet">Active work, who has the ball, and what is due. Work today is also counted in Our court.</p>
        </div>
        <ReminderPanel />
        <div className="overview" role="group" aria-label="Morning overview">
          {QUICK_VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              className="overview-card"
              aria-pressed={selection.view === view.id}
              onClick={() => show({ tab: "active", view: view.id, stage: null, query: "" })}
            >
              <span className="overview-label">{view.label}</span>
              <span className="overview-count">{counts[view.id]}</span>
              <span className="overview-hint">{view.hint}</span>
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
              {tab.label} ({counts[tab.id]})
            </button>
          ))}
        </div>
        <label className="search">
          <span>Search</span>
          <input
            type="search"
            value={selection.query}
            placeholder="Title, company, name, email, or phone"
            onChange={(event) => show({ ...selection, query: event.target.value })}
          />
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
                onClick={() => show({ ...selection, stage })}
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
          <ul className="deal-list">
            {rows.map((deal) => (
              <li key={deal.id}>
                <DealRow deal={deal} today={today} users={data.users} />
              </li>
            ))}
          </ul>
        )}
      </main>
      {creating ? <CreateDealDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}

function emptyMessage(total: number, query: string): string {
  if (total === 0) return "No deals yet. Add a deal to see what is active and what needs a next step.";
  if (query.trim()) return "No deals match this search.";
  return "No deals in this view.";
}

function DealRow({ deal, today, users }: { deal: Deal; today: string; users: AccountUser[] }) {
  const active = lifecycleOf(deal.stage) === "active";
  const assignee = assigneeOf(deal, users);
  const due = taskDue(deal);
  const status = deal.nextActionOwner === "us" && due ? dueStatus(due, today) : "none";
  return (
    <Link className="deal-link" to={`/deals/${deal.id}`}>
      <div className="deal-top">
        <h2>{deal.title}</h2>
        <StageBadge stage={deal.stage} />
      </div>
      {deal.company ? <p className="company">{deal.company}</p> : null}
      {assignee ? <p className="project-line">Assignee: {assignee.name}</p> : null}
      {deal.nextTask ? <p className="project-line quiet">Next: {deal.nextTask}</p> : null}
      {active ? (
        <div className="deal-meta">
          {hasNextAction(deal) && deal.nextAction ? <span className="action">{deal.nextAction}</span> : <span className="needs">Needs next step</span>}
          {deal.nextActionOwner ? <OwnerBadge owner={deal.nextActionOwner} /> : null}
          {due ? (
            <>
              {status === "overdue" || status === "today" ? <UrgencyBadge status={status} /> : null}
              <time dateTime={due}>{formatDateOnly(due)}</time>
            </>
          ) : null}
          {deal.nextActionOwner === "us" && !due ? <span className="quiet">No due date</span> : null}
        </div>
      ) : (
        <p className="deal-meta quiet">
          Updated <time dateTime={deal.updatedAt}>{formatUpdated(deal.updatedAt)}</time>
        </p>
      )}
    </Link>
  );
}
