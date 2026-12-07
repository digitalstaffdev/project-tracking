import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api, readApi, usesApi, type RemoteWrite } from "./api";
import { localToday } from "./dates";
import { buildSampleDataset } from "./fixtures";
import type { MutationResult } from "./mutations";
import { completeDataset, emptyDataset, loadDataset, saveDataset, SAVE_ERROR } from "./storage";
import type { Dataset } from "./types";
import { useToday } from "./useToday";
import type { FieldErrors } from "./validation";

export type CommitResult =
  | { ok: true; createdId?: string }
  | { ok: false; errors?: FieldErrors; message?: string };

type Account = { email: string };

type StoreValue = {
  data: Dataset;
  today: string;
  notice: string | null;
  user: Account | null;
  commit: (mutate: (current: Dataset) => MutationResult, remote?: RemoteWrite) => CommitResult | Promise<CommitResult>;
  signIn: (mode: "login" | "register", email: string, password: string, name?: string) => Promise<CommitResult>;
  logout: () => Promise<void>;
};

const StoreContext = createContext<StoreValue | null>(null);
const remoteMode = usesApi();

export function StoreProvider({ children }: { children: ReactNode }) {
  const today = useToday();
  const [data, setData] = useState<Dataset>(emptyDataset);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [user, setUser] = useState<Account | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const applyDataset = useCallback((next: Dataset) => {
    const filled = completeDataset(next);
    dataRef.current = filled;
    setData(filled);
  }, []);

  const loadRemoteDataset = useCallback(async () => {
    const response = await api("/api/dataset");
    const payload = await readApi(response);
    if (!response.ok || !payload.data) {
      setLoadError(payload.errors?.form ?? "The tracker could not be loaded.");
      return false;
    }
    applyDataset(payload.data);
    setLoadError(null);
    return true;
  }, [applyDataset]);

  useEffect(() => {
    if (!remoteMode) {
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
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const me = await api("/api/auth/me");
        if (cancelled) return;
        if (me.status === 401) {
          setUser(null);
          setReady(true);
          return;
        }
        const meBody = await readApi(me);
        if (!me.ok || !meBody.user?.email) {
          setLoadError(meBody.errors?.form ?? "The tracker could not be loaded.");
          setReady(true);
          return;
        }
        const loaded = await loadRemoteDataset();
        if (cancelled) return;
        if (loaded) setUser({ email: meBody.user.email });
      } catch {
        if (!cancelled) setLoadError("The tracker could not be loaded.");
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadRemoteDataset]);

  const commit = useCallback(
    (mutate: (current: Dataset) => MutationResult, remote?: RemoteWrite): CommitResult | Promise<CommitResult> => {
      if (loadError) return { ok: false, message: loadError };
      if (remoteMode) {
        if (!remote) return { ok: false, message: SAVE_ERROR };
        return persistRemote(remote, applyDataset);
      }
      const result = mutate(dataRef.current);
      if (!result.ok) return { ok: false, errors: result.errors };
      const saved = saveDataset(localStorage, result.data);
      if (!saved.ok) return { ok: false, message: saved.message || SAVE_ERROR };
      dataRef.current = result.data;
      setData(result.data);
      return { ok: true, createdId: result.createdId };
    },
    [applyDataset, loadError],
  );

  const signIn = useCallback(
    async (mode: "login" | "register", email: string, password: string, name?: string): Promise<CommitResult> => {
      try {
        const response = await api(mode === "register" ? "/api/auth/register" : "/api/auth/login", {
          method: "POST",
          body: JSON.stringify(mode === "register" ? { name, email, password } : { email, password }),
        });
        const payload = await readApi(response);
        if (!response.ok || !payload.user?.email) {
          return { ok: false, errors: payload.errors ?? { form: "Could not sign in." } };
        }
        const loaded = await loadRemoteDataset();
        if (!loaded) return { ok: false, message: "The account opened, but the deals could not be loaded." };
        setUser({ email: payload.user.email });
        setReady(true);
        return { ok: true };
      } catch {
        return { ok: false, message: "Could not reach the tracker." };
      }
    },
    [loadRemoteDataset],
  );

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // Clearing the local session still sends the user back to the sign-in form.
    }
    setUser(null);
    applyDataset(emptyDataset());
  }, [applyDataset]);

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
        <p>{remoteMode ? "Refresh the page to try again." : "Fix the saved value for this site, then reload. Nothing was overwritten."}</p>
      </main>
    );
  }

  const value: StoreValue = { data, today, notice, user, commit, signIn, logout };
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

async function persistRemote(remote: RemoteWrite, applyDataset: (next: Dataset) => void): Promise<CommitResult> {
  try {
    const response = await api(remote.path, {
      method: remote.method,
      body: remote.body === undefined ? undefined : JSON.stringify(remote.body),
    });
    const payload = await readApi(response);
    if (!response.ok || !payload.data) {
      return { ok: false, errors: payload.errors, message: payload.errors?.form ?? SAVE_ERROR };
    }
    applyDataset(payload.data);
    return { ok: true, createdId: payload.createdId };
  } catch {
    return { ok: false, message: SAVE_ERROR };
  }
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used within StoreProvider");
  return value;
}
