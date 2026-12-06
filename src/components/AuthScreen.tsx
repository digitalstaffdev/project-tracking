import { useId, useState } from "react";
import type { FormEvent } from "react";
import { useStore } from "../store";
import type { FieldErrors } from "../validation";
import { FieldError, FormAlert } from "./Dialog";
import { ThemeButton } from "./ThemeButton";

export function AuthScreen() {
  const { signIn } = useStore();
  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const nameErrorId = useId();
  const emailErrorId = useId();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const result = await signIn(mode, email, password, name);
    setPending(false);
    if (!result.ok) setErrors(result.errors ?? { form: result.message ?? "Could not sign in." });
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="shell header-inner">
          <span className="brand">Deal Tracker</span>
          <ThemeButton />
        </div>
      </header>
      <main className="shell">
        <h1>{mode === "register" ? "Create an account" : "Sign in"}</h1>
        <p className="quiet">Everyone who signs in sees the same deals. Accounts are Miljan, Vuk, and Kenny.</p>
        <form className="form auth-form" onSubmit={onSubmit}>
          <FormAlert message={errors.form} />
          {mode === "register" ? (
            <div className="field">
              <label htmlFor={nameId}>Name</label>
              <input
                id={nameId}
                autoComplete="name"
                autoFocus
                value={name}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? nameErrorId : undefined}
                onChange={(event) => setName(event.target.value)}
              />
              <FieldError id={nameErrorId} message={errors.name} />
            </div>
          ) : null}
          <div className="field">
            <label htmlFor={emailId}>Email</label>
            <input
              id={emailId}
              type="email"
              autoComplete="email"
              autoFocus={mode === "login"}
              value={email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? emailErrorId : undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
            <FieldError id={emailErrorId} message={errors.email} />
          </div>
          <div className="field">
            <label htmlFor={passwordId}>Password</label>
            <input
              id={passwordId}
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div className="actions">
            <button className="primary" type="submit" disabled={pending}>
              {mode === "register" ? "Create account" : "Sign in"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode(mode === "register" ? "login" : "register");
                setErrors({});
              }}
            >
              {mode === "register" ? "I already have an account" : "Create an account"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
