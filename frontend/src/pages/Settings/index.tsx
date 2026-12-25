import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore, type ThemeMode } from '../../store/settingsStore';
import { authAPI } from '../../api/client';
import { PageHeading, Panel, Notice, Icon, message } from '../../components/common/Workbench';
export default function SettingsPage() {
  const navigate = useNavigate(),
    { user, logout, updateUser } = useAuthStore(),
    settings = useSettingsStore();
  const [first, setFirst] = useState(user?.firstName ?? ''),
    [last, setLast] = useState(user?.lastName ?? ''),
    [role, setRole] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [status, setStatus] = useState(''),
    [confirmDelete, setConfirmDelete] = useState(false),
    [deleteText, setDeleteText] = useState(''),
    [deleting, setDeleting] = useState(false),
    [deleteError, setDeleteError] = useState('');
  useEffect(() => {
    setFirst(user?.firstName ?? '');
    setLast(user?.lastName ?? '');
  }, [user?.id, user?.firstName, user?.lastName]);
  const deleteAccount = async () => {
    if (deleteText !== 'DELETE' || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await authAPI.deleteAccount();
      await logout();
      navigate('/', { replace: true });
    } catch (e) {
      setDeleteError(message(e, 'Roundcraft could not delete your account.'));
    } finally {
      setDeleting(false);
    }
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!first.trim() || !last.trim()) return setError('Please enter both names.');
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const r = await authAPI.updateProfile({ firstName: first.trim(), lastName: last.trim() });
      updateUser({
        firstName: r.data?.firstName || first.trim(),
        lastName: r.data?.lastName || last.trim(),
      });
      setStatus('Profile updated.');
    } catch (e) {
      setError(message(e, 'Could not update your profile.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeading
        kicker="Workspace / Preferences"
        title="Settings"
        description="Manage your account and the defaults for your next practice session."
      />
      <div className="grid-two">
        <div className="stack">
          <Panel title="Your profile">
            <div className="profile-line" style={{ borderTop: 0, paddingTop: 0, marginBottom: 20 }}>
              <span className="avatar">{user?.firstName?.[0] || 'R'}</span>
              <div>
                <strong>
                  {user?.firstName} {user?.lastName}
                </strong>
                <small>{user?.email}</small>
              </div>
            </div>
            <form className="stack" onSubmit={save}>
              {error && <Notice kind="error">{error}</Notice>}
              {status && <Notice kind="success">{status}</Notice>}
              <label className="field">
                <span>First name</span>
                <input
                  required
                  maxLength={80}
                  autoComplete="given-name"
                  value={first}
                  onChange={(e) => setFirst(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Last name</span>
                <input
                  required
                  maxLength={80}
                  autoComplete="family-name"
                  value={last}
                  onChange={(e) => setLast(e.target.value)}
                />
              </label>
              <button className="button" disabled={busy}>
                {busy ? 'Saving…' : 'Save profile'}
              </button>
            </form>
          </Panel>
          <Panel title="Resume and data">
            <div className="stack">
              <p>Review, replace or delete your saved resume from the resume workspace.</p>
              <Link to="/resume" className="button secondary">
                Manage resume <Icon name="arrow" />
              </Link>
              <Link className="text-link" to="/privacy">
                Read data processing details
              </Link>
            </div>
          </Panel>
          <Panel title="Sign out">
            <div className="row between">
              <p>End this browser session.</p>
              <button
                type="button"
                className="button danger"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
              >
                <Icon name="logout" /> Sign out
              </button>
            </div>
          </Panel>
          <Panel title="Delete account data">
            <div className="stack">
              <p>
                This permanently deletes your stored Roundcraft profile, sessions, feedback and
                resume data. It does not delete your external Firebase identity or data retained by
                model providers.
              </p>
              {confirmDelete ? (
                <>
                  <Notice>Deletion cannot be undone.</Notice>
                  <label className="field">
                    <span>Type DELETE to confirm</span>
                    <input
                      value={deleteText}
                      onChange={(e) => setDeleteText(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                  {deleteError && <Notice kind="error">{deleteError}</Notice>}
                  <div className="row">
                    <button
                      className="button danger"
                      type="button"
                      disabled={deleteText !== 'DELETE' || deleting}
                      onClick={deleteAccount}
                    >
                      {deleting ? 'Deleting…' : 'Permanently delete account data'}
                    </button>
                    <button
                      className="button secondary"
                      type="button"
                      onClick={() => {
                        setConfirmDelete(false);
                        setDeleteText('');
                        setDeleteError('');
                      }}
                      disabled={deleting}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  className="button danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete account data
                </button>
              )}
            </div>
          </Panel>
        </div>
        <div className="stack">
          <Panel title="Practice defaults">
            <div className="stack">
              <div>
                <div className="eyebrow" style={{ marginBottom: 9 }}>
                  Difficulty
                </div>
                <div className="segmented">
                  {(['beginner', 'intermediate', 'advanced'] as const).map((d) => (
                    <button
                      type="button"
                      key={d}
                      aria-pressed={settings.difficulty === d}
                      onClick={() => settings.setDifficulty(d)}
                    >
                      {d[0].toUpperCase() + d.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="eyebrow" style={{ marginBottom: 8 }}>
                  Target roles
                </div>
                <div className="tags">
                  {settings.targetRoles.map((r) => (
                    <span key={r} className="tag">
                      {r}
                      <button
                        type="button"
                        aria-label={'Remove role ' + r}
                        onClick={() => settings.removeRole(r)}
                      >
                        <Icon name="close" size={13} />
                      </button>
                    </span>
                  ))}
                </div>
                <form
                  className="row"
                  style={{ marginTop: 10 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const r = role.trim();
                    if (r && !settings.targetRoles.includes(r)) {
                      settings.addRole(r);
                      setRole('');
                    }
                  }}
                >
                  <label className="field" style={{ flex: 1 }}>
                    <span className="sr-only">Add target role</span>
                    <input
                      placeholder="Add a role"
                      maxLength={80}
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    />
                  </label>
                  <button className="button secondary" disabled={!role.trim()}>
                    Add
                  </button>
                </form>
              </div>
              <div className="setting-row">
                <div>
                  <strong>Strict timing</strong>
                  <p>Conclude editing when a question timer ends.</p>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Strict timing"
                  aria-checked={settings.strictTiming}
                  onClick={settings.toggleStrictTiming}
                />
              </div>
              <div className="setting-row">
                <div>
                  <strong>Audio feedback</strong>
                  <p>Read evaluated answers aloud when supported.</p>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Audio feedback"
                  aria-checked={settings.audioFeedback}
                  onClick={settings.toggleAudioFeedback}
                />
              </div>
            </div>
          </Panel>
          <Panel title="Appearance">
            <div className="segmented">
              {(['system', 'light', 'dark'] as ThemeMode[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={settings.theme === t}
                  onClick={() => settings.setTheme(t)}
                >
                  {t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
            <p className="helper" style={{ marginTop: 10 }}>
              Your preferences are saved in this browser where available.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}
