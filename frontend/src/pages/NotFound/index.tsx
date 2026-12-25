import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Icon } from '../../components/common/Workbench';
export default function NotFoundPage() {
  const signedIn = useAuthStore((s) => s.isAuthenticated);
  return (
    <main className="public-content" style={{ paddingBlock: 90 }}>
      <div className="stack">
        <div className="eyebrow">404 / Not found</div>
        <h1>This page isn't here.</h1>
        <p>Return to your practice workspace, or head back to the home page.</p>
        <div>
          <Link className="button" to={signedIn ? '/dashboard' : '/'}>
            Return {signedIn ? 'to workspace' : 'home'} <Icon name="arrow" />
          </Link>
        </div>
      </div>
    </main>
  );
}
