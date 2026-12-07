import { isValidDateOnly } from "./dates";
import type { Owner } from "./types";

export type FieldErrors = {
  title?: string;
  company?: string;
  stage?: string;
  nextAction?: string;
  nextActionOwner?: string;
  dueDate?: string;
  note?: string;
  name?: string;
  role?: string;
  email?: string;
  phone?: string;
  body?: string;
  form?: string;
  description?: string;
  startDate?: string;
  projectDueDate?: string;
  nextTask?: string;
  responsibleName?: string;
  assigneeId?: string;
  owner?: string;
  taskDueDate?: string;
};

export function parseOptionalDate(value: string): { ok: true; value: string | null } | { ok: false; message: string } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  if (!isValidDateOnly(trimmed)) return { ok: false, message: "Enter a valid date." };
  return { ok: true, value: trimmed };
}

export type NextMoveInput = {
  nextAction: string;
  nextActionOwner: "" | Owner;
  dueDate: string;
  assigneeId?: string;
};

export type ParsedNextMove = {
  nextAction: string | null;
  nextActionOwner: Owner | null;
  dueDate: string | null;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function parseNextMove(
  input: NextMoveInput,
): { ok: true; value: ParsedNextMove } | { ok: false; errors: FieldErrors } {
  const action = input.nextAction.trim();
  const owner = input.nextActionOwner;
  const dueRaw = input.dueDate.trim();
  const errors: FieldErrors = {};

  if (!action && !owner && !dueRaw) {
    return { ok: true, value: { nextAction: null, nextActionOwner: null, dueDate: null } };
  }

  if (!action) {
    errors.nextAction = "Enter a next action when an owner or due date is set.";
  }
  if (action && owner !== "us" && owner !== "them") {
    errors.nextActionOwner = "Choose who has the ball in court.";
  }
  if (owner === "us" && dueRaw && !isValidDateOnly(dueRaw)) {
    errors.dueDate = "Enter a valid due date.";
  }
  if (errors.nextAction || errors.nextActionOwner || errors.dueDate) {
    return { ok: false, errors };
  }

  const nextActionOwner: Owner = owner === "them" ? "them" : "us";
  return {
    ok: true,
    value: {
      nextAction: action,
      nextActionOwner,
      dueDate: nextActionOwner === "us" && dueRaw ? dueRaw : null,
    },
  };
}

export function parseEmail(value: string): { ok: true; email: string | null } | { ok: false; message: string } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, email: null };
  if (!EMAIL.test(trimmed)) return { ok: false, message: "Enter a valid email address." };
  return { ok: true, email: trimmed };
}
