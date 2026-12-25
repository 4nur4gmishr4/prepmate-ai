import { NavLink, Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Brand, Icon, Loading } from '../components/common/Workbench';
import { ThemeButton } from '../components/common/Navbar';
const links = [
  { to: '/dashboard', label: 'Overview', icon: 'grid' },
  { to: '/interview/setup', label: 'Practice', icon: 'practice' },
  { to: '/resume', label: 'Resume review', icon: 'document' },
  { to: '/analytics', label: 'Progress', icon: 'chart' },
  { to: '/company-prep', label: 'Company prep', icon: 'briefcase' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
] as const;
export default function AppLayout() {
  const { isAuthenticated, initialized, user, logout } = useAuthStore();
  const location = useLocation(),
    navigate = useNavigate();
  if (!initialized) return <Loading label="Opening your workspace…" />;
  if (!isAuthenticated)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  const active = links.find((l) => location.pathname.startsWith(l.to))?.label ?? 'Session report';
  const nav = links.map((l) => (
    <NavLink key={l.to} to={l.to}>
      <Icon name={l.icon} />
      {l.label}
    </NavLink>
  ));
  const signOut = async () => {
    await logout();
    navigate('/');
  };
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="app-sidebar">
        <Brand />
        <div className="stack compact">
          <span className="sidebar-caption">Practice workspace</span>
          <nav className="app-nav" aria-label="Workspace">
            {nav}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <NavLink className="button secondary" to="/help">
            <Icon name="book" /> Help & guides
          </NavLink>
          <div className="profile-line">
            <div className="avatar">{user?.firstName?.slice(0, 1).toUpperCase() || 'R'}</div>
            <div className="profile-info">
              <strong>{user?.firstName || 'Account'}</strong>
              <small>{user?.email || ''}</small>
            </div>
          </div>
          <button className="button ghost" onClick={signOut}>
            <Icon name="logout" /> Sign out
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="workspace-top">
          <div className="mobile-brand">
            <Brand />
          </div>
          <div className="desktop-breadcrumb eyebrow">Workspace / {active}</div>
          <div className="row">
            <ThemeButton />
            <button
              className="icon-button mobile-brand"
              type="button"
              aria-label="Sign out"
              onClick={signOut}
            >
              <Icon name="logout" />
            </button>
          </div>
        </header>
        <nav className="mobile-app-nav" aria-label="Mobile workspace">
          {nav}
        </nav>
        <main id="main-content" className="workspace-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
