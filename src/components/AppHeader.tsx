import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { dashboardReturnPath } from "../dashboardState";
import { useStore } from "../store";

export function AppHeader({ children }: { children?: ReactNode }) {
  const { user, logout } = useStore();
  return (
    <header className="app-header">
      <div className="shell header-inner">
        <Link to={dashboardReturnPath()} className="brand">
          Deal Tracker
        </Link>
        <div className="header-tools">
          {user ? <span className="account-email">{user.email}</span> : null}
          {user ? (
            <button className="header-action" type="button" onClick={() => void logout()}>
              Sign out
            </button>
          ) : null}
          {children}
        </div>
      </div>
    </header>
  );
}
