import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { analyticsAPI } from '../../api/client';
import { completedOnly, History } from '../../components/common/History';
import {
  PageHeading,
  Panel,
  Metric,
  Loading,
  Notice,
  Icon,
  duration,
  useRequest,
} from '../../components/common/Workbench';

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { value, loading, error, retry } = useRequest(
    () => analyticsAPI.getHistory().then((r) => completedOnly(r.data)),
    [user?.id],
  );
  const sessions = value ?? [],
    avg = sessions.length
      ? Math.round(sessions.reduce((a, s) => a + (s.score ?? 0), 0) / sessions.length)
      : null;
  const best = sessions.length ? Math.round(Math.max(...sessions.map((s) => s.score ?? 0))) : null;
  return (
    <>
      <PageHeading
        kicker="Your workspace"
        title={`Ready, ${user?.firstName || 'friend'}?`}
        description="A focused place to prepare, practice and review the work you've done."
        action={
          <Link className="button" to="/interview/setup">
            Start practice <Icon name="arrow" />
          </Link>
        }
      />
      <div className="metric-grid">
        <Metric
          label="Recent sessions"
          value={loading ? '…' : error ? '—' : sessions.length}
          detail="Completed interviews in recent history"
        />
        <Metric
          label="Average score"
          value={avg === null ? '—' : avg + ' / 100'}
          detail="Generated practice feedback"
        />
        <Metric
          label="Best recent score"
          value={best === null ? '—' : best + ' / 100'}
          detail="From completed practice sessions"
        />
      </div>
      <div className="grid-two">
        <Panel
          title="Recent practice"
          note="Review the feedback from each completed session."
          action={
            <Link to="/analytics" className="text-link">
              All progress
            </Link>
          }
        >
          {loading ? (
            <Loading label="Loading sessions…" />
          ) : error ? (
            <div className="stack">
              <Notice kind="error">{error}</Notice>
              <button className="button secondary" onClick={retry}>
                Retry
              </button>
            </div>
          ) : (
            <History sessions={sessions.slice(0, 5)} />
          )}
        </Panel>
        <div className="stack">
          <Panel title="What would you like to work on?">
            <div className="action-list">
              {(
                [
                  {
                    link: '/interview/setup',
                    name: 'Practice interview',
                    desc: 'Role-specific questions and feedback.',
                    icon: 'practice',
                  },
                  {
                    link: '/resume',
                    name: 'Review resume',
                    desc: 'Skills, structure and job comparison.',
                    icon: 'document',
                  },
                  {
                    link: '/company-prep',
                    name: 'Company preparation',
                    desc: 'Generate a focused practice brief.',
                    icon: 'briefcase',
                  },
                ] as const
              ).map((a) => (
                <Link key={a.link} className="action-item" to={a.link}>
                  <span className="action-icon">
                    <Icon name={a.icon} />
                  </span>
                  <div>
                    <strong>{a.name}</strong>
                    <p>{a.desc}</p>
                  </div>
                  <Icon name="chevron" size={15} />
                </Link>
              ))}
            </div>
          </Panel>
          <Panel title="Time in recent practice">
            <div style={{ font: '400 34px var(--display)', color: 'var(--accent)' }}>
              {loading || error
                ? '—'
                : duration(
                    sessions.reduce(
                      (n, s) => n + (Number.isFinite(s.duration) ? s.duration : 0),
                      0,
                    ),
                  )}
            </div>
            <p className="helper">From recorded answers in completed sessions.</p>
          </Panel>
        </div>
      </div>
    </>
  );
}
