import { Outlet, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Loading } from '../components/common/Workbench';
export default function AuthLayout() {
  const { isAuthenticated, initialized } = useAuthStore();
  if (!initialized) return <Loading label="Checking your account…" />;
  return isAuthenticated ? (
    <Navigate to="/dashboard" replace />
  ) : (
    <main id="main-content" className="auth-shell">
      <aside className="auth-aside">
        <div className="eyebrow">The interview practice room</div>
        <h1>
          Confidence is <br />
          built in practice.
        </h1>
        <p>
          Take your time, work through real questions, and learn where your answers can be stronger.
        </p>
        <div
          style={{ marginTop: 26, borderTop: '1px solid var(--line)', paddingTop: 18 }}
          className="eyebrow"
        >
          01 Prepare · 02 Practice · 03 Reflect
        </div>
      </aside>
      <Outlet />
    </main>
  );
}
