import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { isFirebaseConfigured } from '../../lib/firebase';
import { Icon, Notice } from '../../components/common/Workbench';
export default function SignupPage() {
  const { signUpWithEmail, signInWithGoogle, loading } = useAuthStore(),
    navigate = useNavigate();
  const [mode, setMode] = useState<'local' | 'firebase'>(
    isFirebaseConfigured() ? 'firebase' : 'local',
  );
  const [firstName, setFirst] = useState(''),
    [lastName, setLast] = useState(''),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState('');
  const register = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!firstName.trim() || !lastName.trim())
      return setError('Please enter your first and last name.');
    const r = await signUpWithEmail(
      email.trim(),
      password,
      firstName.trim(),
      lastName.trim(),
      mode,
    );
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
      <div className="eyebrow">Your first round</div>
      <h1>Create your workspace.</h1>
      <p>An account keeps your practice sessions and reviews together.</p>
      {error && <Notice kind="error">{error}</Notice>}
      {isFirebaseConfigured() && (
        <>
          <button className="button secondary" type="button" onClick={google} disabled={loading}>
            Continue with Google
          </button>
          <div className="auth-divider">or register with email</div>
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
      <form className="stack" onSubmit={register}>
        <div className="equal-grid">
          <label className="field">
            <span>First name</span>
            <input
              autoComplete="given-name"
              required
              value={firstName}
              onChange={(e) => setFirst(e.target.value)}
              maxLength={80}
            />
          </label>
          <label className="field">
            <span>Last name</span>
            <input
              autoComplete="family-name"
              required
              value={lastName}
              onChange={(e) => setLast(e.target.value)}
              maxLength={80}
            />
          </label>
        </div>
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
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <small>At least 8 characters. Use a password unique to this account.</small>
        </label>
        <p className="helper">
          By creating an account, you agree to the{' '}
          <Link className="text-link" to="/terms">
            terms
          </Link>{' '}
          and acknowledge our{' '}
          <Link className="text-link" to="/privacy">
            privacy notice
          </Link>
          .
        </p>
        <button className="button" type="submit" disabled={loading}>
          {loading ? 'Creating account…' : 'Create account'} <Icon name="arrow" />
        </button>
      </form>
      <footer>
        Already have an account?{' '}
        <Link className="text-link" to="/login">
          Sign in
        </Link>
      </footer>
    </div>
  );
}
