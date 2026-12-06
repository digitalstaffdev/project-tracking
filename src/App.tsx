import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { AppHeader } from "./components/AppHeader";
import { DashboardPage } from "./pages/DashboardPage";
import { DealPage } from "./pages/DealPage";
import { StoreProvider } from "./store";
import { dashboardReturnPath } from "./dashboardState";

export function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/deals/:dealId" element={<DealPage />} />
          <Route path="*" element={<MissingPage />} />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  );
}

function MissingPage() {
  return (
    <div className="app">
      <AppHeader />
      <main className="shell">
        <h1>That page is not part of the tracker</h1>
        <p>
          <Link className="text-link" to={dashboardReturnPath()}>
            Back to dashboard
          </Link>
        </p>
      </main>
    </div>
  );
}
