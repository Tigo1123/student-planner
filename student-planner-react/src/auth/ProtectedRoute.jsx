import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./authContext.js";

export function ProtectedRoute({ onboarding = false }) {
  const { user, isAuthenticated, loading, connectionFailed } = useAuth();
  const location = useLocation();

  if (loading) return <AuthLoadingScreen />;
  if (connectionFailed) return <ConnectionErrorScreen />;

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  if (!user.onboardingCompleted && !onboarding) return <Navigate to="/onboarding" replace />;
  if (user.onboardingCompleted && onboarding) return <Navigate to="/app" replace />;
  return <Outlet />;
}

export function PublicOnlyRoute() {
  const location = useLocation();
  const { user, isAuthenticated, loading, connectionFailed } = useAuth();

  if (loading) return <AuthLoadingScreen />;
  if (connectionFailed) return <ConnectionErrorScreen />;

  return isAuthenticated
    ? <Navigate to={user.onboardingCompleted ? location.state?.from || "/app" : "/onboarding"} replace />
    : <Outlet />;
}

function ConnectionErrorScreen() {
  const { refreshUser } = useAuth();
  return (
    <main className="auth-loading">
      <div className="auth-loading__brand" aria-hidden="true">
        <span className="auth-loading__logo">SP</span>
      </div>
      <div className="auth-loading__content" role="alert">
        <h1>Can’t connect to Student Planner</h1>
        <p>You haven’t been signed out. Check your connection, or wait a moment and try again.</p>
      </div>
      <button className="primary-button" type="button" onClick={refreshUser}>Try again</button>
    </main>
  );
}

function AuthLoadingScreen() {
  return (
    <main
      className="auth-loading"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="auth-loading__brand" aria-hidden="true">
        <span className="auth-loading__logo">SP</span>
        <span className="auth-loading__pulse" />
      </div>

      <div className="auth-loading__content">
        <h1>Student Planner</h1>
        <p>Preparing your academic workspace…</p>
      </div>

      <div className="auth-loading__indicator" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </main>
  );
}
