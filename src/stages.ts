export const STAGE_ORDER = [
  "new",
  "in_conversation",
  "proposal",
  "decision",
  "on_hold",
  "won",
  "lost",
  "shut_down",
] as const;

export type Stage = (typeof STAGE_ORDER)[number];

export type Lifecycle = "active" | "on_hold" | "closed";

export const STAGE_LABEL: Record<Stage, string> = {
  new: "New",
  in_conversation: "In conversation",
  proposal: "Proposal / quote",
  decision: "Decision / negotiation",
  on_hold: "On hold",
  won: "Won",
  lost: "Lost",
  shut_down: "Shut down",
};

export function isStage(value: unknown): value is Stage {
  return STAGE_ORDER.some((stage) => stage === value);
}

export function lifecycleOf(stage: Stage): Lifecycle {
  if (stage === "on_hold") return "on_hold";
  if (stage === "won" || stage === "lost" || stage === "shut_down") return "closed";
  return "active";
}

export function isActiveStage(stage: Stage): boolean {
  return lifecycleOf(stage) === "active";
}

export function stagesIn(group: Lifecycle): Stage[] {
  return STAGE_ORDER.filter((stage) => lifecycleOf(stage) === group);
}

export function ownerLabel(owner: "us" | "them"): string {
  return owner === "us" ? "Us" : "Them";
}
