import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { AccountUser } from "../src/types.ts";

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 32;

export type SessionUser = {
  id: string;
  email: string;
};

export type AuthStore = {
  createUser(input: {
    id: string;
    email: string;
    name: string;
    passwordHash: string;
    createdAt: string;
  }): Promise<"created" | "exists" | "name">;
  findUserByEmail(email: string): Promise<{ id: string; email: string; passwordHash: string } | null>;
  listUsers(): Promise<AccountUser[]>;
  updatePhone(id: string, phone: string | null): Promise<boolean>;
  createSession(input: { id: string; userId: string; tokenHash: string; expiresAt: string }): Promise<void>;
  findSession(tokenHash: string, now: string): Promise<SessionUser | null>;
  deleteSession(tokenHash: string): Promise<void>;
};

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, saltPart, keyPart] = stored.split("$");
  if (kind !== "scrypt" || !saltPart || !keyPart) return false;
  const salt = Buffer.from(saltPart, "base64url");
  const expected = Buffer.from(keyPart, "base64url");
  const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
