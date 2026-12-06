import type { Owner } from "../types";
import { STAGE_LABEL, type Stage } from "../stages";

export function StageBadge({ stage }: { stage: Stage }) {
  return (
    <span className={`badge stage stage-${stage}`}>
      <span className="badge-dot" aria-hidden="true" />
      {STAGE_LABEL[stage]}
    </span>
  );
}

export function OwnerBadge({ owner }: { owner: Owner }) {
  return <span className={`badge owner owner-${owner}`}>Ball in court: {owner === "us" ? "Us" : "Them"}</span>;
}

export function UrgencyBadge({ status }: { status: "overdue" | "today" }) {
  return <span className={`badge urgency urgency-${status}`}>{status === "overdue" ? "Overdue" : "Due today"}</span>;
}
