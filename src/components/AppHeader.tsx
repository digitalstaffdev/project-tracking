import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { dashboardReturnPath } from "../dashboardState";

export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="app-header">
      <div className="shell header-inner">
        <Link to={dashboardReturnPath()} className="brand">
          Deal Tracker
        </Link>
        {children}
      </div>
    </header>
  );
}
