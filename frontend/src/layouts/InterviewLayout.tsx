import { Outlet, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Loading } from '../components/common/Workbench';
export default function InterviewLayout() {
  const { isAuthenticated, initialized } = useAuthStore();
  if (!initialized) return <Loading label="Opening your interview…" />;
  return isAuthenticated ? (
    <div className="interview-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Outlet />
    </div>
  ) : (
    <Navigate to="/login" replace />
  );
}
