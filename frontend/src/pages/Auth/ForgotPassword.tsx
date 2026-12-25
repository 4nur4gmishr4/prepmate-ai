import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { isFirebaseConfigured } from '../../lib/firebase';
import { Notice } from '../../components/common/Workbench';
export default function ForgotPasswordPage() {
  const send = useAuthStore((s) => s.sendPasswordReset),
    [email, setEmail] = useState(''),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await send(email.trim());
      if (r.error) setError(r.error);
      else setDone(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-form">
      <div className="eyebrow">Account access</div>
      <h1>Reset your password.</h1>
      {!isFirebaseConfigured() ? (
        <Notice>
          Self-service password reset is unavailable for local accounts. Contact the maintainer of
          this deployment.
        </Notice>
      ) : done ? (
        <Notice kind="success">
          If the account exists, look for a password reset message in your inbox.
        </Notice>
      ) : (
        <form className="stack" onSubmit={submit}>
          <p>Enter the email address associated with your account.</p>
          {error && <Notice kind="error">{error}</Notice>}
          <label className="field">
            <span>Email address</span>
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button className="button" disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
      )}
      <footer>
        <Link to="/login" className="text-link">
          Back to sign in
        </Link>
      </footer>
    </div>
  );
}
