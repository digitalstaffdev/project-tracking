import type { MutationResult } from "../src/mutations.ts";
import type { Dataset } from "../src/types.ts";
import type { FieldErrors } from "../src/validation.ts";

export type TrackerCommit =
  | { ok: true; data: Dataset; createdId?: string }
  | { ok: false; errors: FieldErrors };

export type TrackerStore = {
  load(): Promise<Dataset>;
  commit(mutate: (current: Dataset) => MutationResult): Promise<TrackerCommit>;
};
