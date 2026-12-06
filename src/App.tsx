import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { usesApi } from "./api";
import { AppHeader } from "./components/AppHeader";
import { AuthScreen } from "./components/AuthScreen";
import { DashboardPage } from "./pages/DashboardPage";
import { DealPage } from "./pages/DealPage";
import { dashboardReturnPath } from "./dashboardState";
import { StoreProvider, useStore } from "./store";

export function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Gate />
      </BrowserRouter>
    </StoreProvider>
  );
}

function Gate() {
  const { user } = useStore();
  if (usesApi() && !user) return <AuthScreen />;
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/deals/:dealId" element={<DealPage />} />
      <Route path="*" element={<MissingPage />} />
    </Routes>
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
