import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { localToday } from "./dates";
import { buildSampleDataset } from "./fixtures";
import type { MutationResult } from "./mutations";
import { emptyDataset, loadDataset, saveDataset, SAVE_ERROR } from "./storage";
import type { Dataset } from "./types";
import { useToday } from "./useToday";
import type { FieldErrors } from "./validation";

export type CommitResult =
  | { ok: true; createdId?: string }
  | { ok: false; errors?: FieldErrors; message?: string };

type StoreValue = {
  data: Dataset;
  today: string;
  notice: string | null;
  commit: (mutate: (current: Dataset) => MutationResult) => CommitResult;
};

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const today = useToday();
  const [data, setData] = useState<Dataset>(emptyDataset);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    const loaded = loadDataset(localStorage);
    if (loaded.status === "unreadable") {
      setLoadError(loaded.message);
      setReady(true);
      return;
    }

    let next = loaded.data;
    const params = new URLSearchParams(window.location.search);
    if (params.get("sample") === "1" && next.deals.length === 0) {
      const sample = buildSampleDataset(localToday());
      const saved = saveDataset(localStorage, sample);
      if (saved.ok) next = sample;
      else setNotice(saved.message);
    }

    dataRef.current = next;
    setData(next);
    setReady(true);
  }, []);

  const commit = useCallback((mutate: (current: Dataset) => MutationResult): CommitResult => {
    if (loadError) return { ok: false, message: loadError };
    const result = mutate(dataRef.current);
    if (!result.ok) return { ok: false, errors: result.errors };
    const saved = saveDataset(localStorage, result.data);
    if (!saved.ok) return { ok: false, message: saved.message || SAVE_ERROR };
    dataRef.current = result.data;
    setData(result.data);
    return { ok: true, createdId: result.createdId };
  }, [loadError]);

  if (!ready) {
    return (
      <p className="status" role="status">
        Loading deals…
      </p>
    );
  }

  if (loadError) {
    return (
      <main className="shell load-error">
        <h1>Deal Tracker</h1>
        <p className="error banner" role="alert">
          {loadError}
        </p>
        <p>Fix the saved value for this site, then reload. Nothing was overwritten.</p>
      </main>
    );
  }

  const value: StoreValue = { data, today, notice, commit };
  return (
    <StoreContext.Provider value={value}>
      {notice ? (
        <p className="shell error banner" role="alert">
          {notice}
        </p>
      ) : null}
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used within StoreProvider");
  return value;
}
