import { useEffect } from 'react';
import { useInterviewStore } from '../../store/interviewStore';
import { useAuthStore } from '../../store/authStore';
import { completedOnly, History } from '../../components/common/History';
import {
  PageHeading,
  Panel,
  Metric,
  Loading,
  Notice,
  Empty,
  duration,
  dateLabel,
} from '../../components/common/Workbench';
export default function AnalyticsPage() {
  const userId = useAuthStore((s) => s.user?.id);
  const {
    sessions: history,
    loading,
    historyError: error,
    fetchSessions,
    fetchMoreSessions,
    hasMore,
  } = useInterviewStore();
  useEffect(() => {
    void fetchSessions();
  }, [userId, fetchSessions]);
  const retry = fetchSessions;
  const sessions = completedOnly(history),
    ordered = [...sessions]
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(-12);
  const average = sessions.length
    ? Math.round(sessions.reduce((a, s) => a + (s.score ?? 0), 0) / sessions.length)
    : null;
  return (
    <>
      <PageHeading
        kicker="Progress journal"
        title="Your progress"
        description="A record of your completed practice. Scores are generated feedback, not hiring predictions."
      />
      <div className="metric-grid">
        <Metric label="Recent sessions" value={loading || error ? '—' : sessions.length} />
        <Metric label="Average score" value={average === null ? '—' : average + ' / 100'} />
        <Metric
          label="Total answer time"
          value={
            loading || error
              ? '—'
              : duration(
                  sessions.reduce((a, s) => a + (Number.isFinite(s.duration) ? s.duration : 0), 0),
                )
          }
        />
      </div>
      <div className="stack">
        {error ? (
          <div className="stack">
            <Notice kind="error">{error}</Notice>
            <button className="button secondary" onClick={retry}>
              Retry
            </button>
          </div>
        ) : loading ? (
          <Panel>
            <Loading label="Loading progress…" />
          </Panel>
        ) : (
          <>
            <Panel
              title="Score history"
              note="Most recent 12 completed interviews, in chronological order."
            >
              {ordered.length ? (
                <>
                  <div className="chart-bars" aria-label="Score chart" role="img">
                    {ordered.map((s) => (
                      <div
                        key={s.id}
                        className="chart-column"
                        title={`${dateLabel(s.createdAt)} — ${s.score}/100`}
                      >
                        <span>{Math.round(s.score ?? 0)}</span>
                        <div
                          className="chart-bar"
                          style={{ height: `${Math.max(0, Math.min(92, (s.score ?? 0) * 0.92))}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="row between helper" style={{ paddingTop: 8 }}>
                    <span>{dateLabel(ordered[0].createdAt)}</span>
                    <span>{dateLabel(ordered[ordered.length - 1].createdAt)}</span>
                  </div>
                </>
              ) : (
                <Empty
                  title="Your score history starts with a round."
                  detail="Complete a practice session to see scores plotted here."
                  link="/interview/setup"
                  label="Start practice"
                />
              )}
            </Panel>
            <Panel title="Interview history" note="Completed sessions only.">
              <History sessions={sessions} />
              {hasMore && (
                <button
                  className="button secondary"
                  style={{ marginTop: 16 }}
                  onClick={fetchMoreSessions}
                  disabled={loading}
                >
                  Load more sessions
                </button>
              )}
            </Panel>
          </>
        )}
      </div>
    </>
  );
}
