import type { Dataset } from "./types";
import type { FieldErrors } from "./validation";

export function apiBase(): string | null {
  const value = import.meta.env.VITE_API_URL;
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\/$/, "");
  if (!trimmed) return null;
  // "proxy" means the Vite dev server forwards /api to the deployed API.
  if (trimmed === "proxy") return "";
  return trimmed;
}

export function usesApi(): boolean {
  return apiBase() !== null;
}

export type RemoteWrite = {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
};

export type ApiPayload = {
  data?: Dataset;
  createdId?: string;
  user?: { email: string };
  errors?: FieldErrors;
};

export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const base = apiBase();
  if (base === null) throw new Error("API address is not configured.");
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) headers.set("content-type", "application/json");
  return fetch(`${base}${path}`, { ...init, headers, credentials: "include" });
}

export async function readApi(response: Response): Promise<ApiPayload> {
  try {
    return (await response.json()) as ApiPayload;
  } catch {
    return {};
  }
}
