import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore } from '../../store/settingsStore';
import { Brand, Icon } from './Workbench';

export function ThemeButton() {
  const { theme, setTheme } = useSettingsStore();
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}
export default function Navbar() {
  const { isAuthenticated, logout } = useAuthStore();
  const navigate = useNavigate();
  return (
    <header className="public-nav">
      <div className="nav-inner">
        <Brand />
        <nav className="public-links" aria-label="Primary">
          <Link to="/#how-it-works">How it works</Link>
          <Link to="/system-design">Guides</Link>
          <Link to="/about">About</Link>
        </nav>
        <div className="nav-actions">
          <ThemeButton />
          {isAuthenticated ? (
            <>
              <Link className="button" to="/dashboard">
                Workspace <Icon name="arrow" />
              </Link>
              <button
                className="icon-button"
                type="button"
                aria-label="Sign out"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
              >
                <Icon name="logout" />
              </button>
            </>
          ) : (
            <>
              <Link className="button secondary" to="/login">
                Sign in
              </Link>
              <Link className="button" to="/signup">
                Get started <Icon name="arrow" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
