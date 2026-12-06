import { emptyDataset } from "../src/storage.ts";
import type { AuthStore, SessionUser } from "./auth.ts";
import type { TrackerStore } from "./tracker.ts";

export function memoryTracker(): TrackerStore {
  let data = emptyDataset();
  return {
    async load() {
      return structuredClone(data);
    },
    async commit(mutate) {
      const result = mutate(structuredClone(data));
      if (!result.ok) return { ok: false, errors: result.errors };
      data = result.data;
      return { ok: true, data: structuredClone(result.data), createdId: result.createdId };
    },
  };
}

export function memoryAuth(): AuthStore {
  const users: { id: string; email: string; passwordHash: string }[] = [];
  const sessions: { tokenHash: string; userId: string; expiresAt: string }[] = [];

  return {
    async createUser(input) {
      if (users.some((user) => user.email === input.email)) return "exists";
      users.push({ id: input.id, email: input.email, passwordHash: input.passwordHash });
      return "created";
    },
    async findUserByEmail(email) {
      return users.find((user) => user.email === email) ?? null;
    },
    async createSession(input) {
      sessions.push({ tokenHash: input.tokenHash, userId: input.userId, expiresAt: input.expiresAt });
    },
    async findSession(tokenHash, now): Promise<SessionUser | null> {
      const session = sessions.find((item) => item.tokenHash === tokenHash && item.expiresAt > now);
      if (!session) return null;
      const user = users.find((item) => item.id === session.userId);
      return user ? { id: user.id, email: user.email } : null;
    },
    async deleteSession(tokenHash) {
      const index = sessions.findIndex((item) => item.tokenHash === tokenHash);
      if (index >= 0) sessions.splice(index, 1);
    },
  };
}
