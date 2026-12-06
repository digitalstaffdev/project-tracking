import type { AuthStore } from "./auth.ts";
import type { TrackerStore } from "./tracker.ts";

export const LOGIN_NAMES = ["Miljan", "Vuk", "Kenny"] as const;

export function canonicalLoginName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return LOGIN_NAMES.find((name) => name.toLowerCase() === trimmed) ?? null;
}

/** Attach sign-in accounts to the deal set so an assignee can only be one of those people. */
export function withAccounts(tracker: TrackerStore, auth: AuthStore): TrackerStore {
  return {
    async load() {
      const data = await tracker.load();
      return { ...data, users: await auth.listUsers() };
    },
    async commit(mutate) {
      const users = await auth.listUsers();
      const result = await tracker.commit((current) => mutate({ ...current, users }));
      if (!result.ok) return result;
      return { ok: true, data: { ...result.data, users: await auth.listUsers() }, createdId: result.createdId };
    },
  };
}
