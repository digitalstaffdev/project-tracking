import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { dashboardReturnPath } from "../dashboardState";
import { useStore } from "../store";
import { CreateDealDialog } from "./CreateDealDialog";
import { ReminderPanel } from "./ReminderPanel";
import { ThemeButton } from "./ThemeButton";

export function AppHeader({ children }: { children?: ReactNode }) {
  const { user, logout } = useStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setSettingsOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSettingsOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [settingsOpen]);

  return (
    <header className="app-header">
      <div className="shell header-inner">
        <div className="brand-lockup">
          <Link to={dashboardReturnPath()} className="brand">
            <span className="mark" aria-hidden="true">ds</span>
            <span className="brand-name">Digital Staff</span>
          </Link>
          <Link to={dashboardReturnPath()} className="product-pill">Deal Tracker</Link>
        </div>
        <div className="header-tools">
          {user ? <span className="account-email">{user.email}</span> : null}
          <button className="primary header-add" type="button" onClick={() => setCreating(true)}>
            <PlusIcon /> Add deal
          </button>
          {children}
          <ThemeButton />
          <div className="settings" ref={rootRef}>
            <button
              className="icon-button"
              type="button"
              aria-label="Settings"
              aria-expanded={settingsOpen}
              aria-controls={menuId}
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <SettingsIcon />
            </button>
            {settingsOpen ? (
              <div className="settings-popover" id={menuId} role="dialog" aria-label="Settings">
                <ReminderPanel />
              </div>
            ) : null}
          </div>
          {user ? (
            <button className="sign-out" type="button" onClick={() => void logout()}>
              Sign out
            </button>
          ) : null}
        </div>
      </div>
      {creating ? <CreateDealDialog onClose={() => setCreating(false)} /> : null}
    </header>
  );
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.6.9 1 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}
