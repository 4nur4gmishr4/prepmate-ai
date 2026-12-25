import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { isFirebaseConfigured } from '../../lib/firebase';
import { Icon, Notice } from '../../components/common/Workbench';
export default function LoginPage() {
  const { signInWithEmail, signInWithGoogle, loading } = useAuthStore(),
    navigate = useNavigate();
  const [mode, setMode] = useState<'local' | 'firebase'>(
    isFirebaseConfigured() ? 'firebase' : 'local',
  );
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState('');
  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const r = await signInWithEmail(email.trim(), password, mode);
    if (r.error) setError(r.error);
    else navigate('/dashboard', { replace: true });
  };
  const google = async () => {
    setError('');
    const r = await signInWithGoogle();
    if (r.error) setError(r.error);
    else navigate('/dashboard', { replace: true });
  };
  return (
    <div className="auth-form">
      <div className="eyebrow">Welcome back</div>
      <h1>Sign in to Roundcraft.</h1>
      <p>Continue your practice and revisit your progress.</p>
      {error && <Notice kind="error">{error}</Notice>}
      {isFirebaseConfigured() && (
        <>
          <button className="button secondary" type="button" onClick={google} disabled={loading}>
            Continue with Google
          </button>
          <div className="auth-divider">or sign in with email</div>
        </>
      )}
      {isFirebaseConfigured() && (
        <label className="field">
          <span>Account type</span>
          <select value={mode} onChange={(e) => setMode(e.target.value as 'local' | 'firebase')}>
            <option value="firebase">Email via Firebase</option>
            <option value="local">Local account</option>
          </select>
        </label>
      )}
      <form className="stack" onSubmit={signIn}>
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {mode === 'firebase' && isFirebaseConfigured() && (
          <Link className="text-link" to="/forgot" style={{ fontSize: 13 }}>
            Forgot password?
          </Link>
        )}
        <button className="button" disabled={loading} type="submit">
          {loading ? 'Signing in…' : 'Sign in'} <Icon name="arrow" />
        </button>
      </form>
      <footer>
        New to Roundcraft?{' '}
        <Link className="text-link" to="/signup">
          Create an account
        </Link>
      </footer>
    </div>
  );
}
