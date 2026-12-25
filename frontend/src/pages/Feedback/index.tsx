import { Link, useParams } from 'react-router-dom';
import { interviewAPI } from '../../api/client';
import {
  PageHeading,
  Panel,
  Loading,
  Notice,
  SafeLink,
  Icon,
  Metric,
  useRequest,
} from '../../components/common/Workbench';
import type { FeedbackReport, FeedbackItem } from '../../types';
export default function FeedbackPage() {
  const { id } = useParams<{ id: string }>();
  const {
    value: data,
    loading,
    error,
    retry,
  } = useRequest(
    () =>
      id
        ? interviewAPI.getFeedback(id).then((r) => r.data as FeedbackReport)
        : Promise.reject(new Error('Missing session')),
    [id],
  );
  const exportReport = () => {
    if (!data) return;
    const lines = [
      'ROUNDCRAFT / SESSION REVIEW',
      `Overall practice score: ${data.overallScore}/100`,
      data.overallAssessment || '',
      'Strengths',
      ...(data.strengths || []).map((x) => `${x.title}: ${x.description}`),
      'Areas to work on',
      ...(data.improvements || []).map((x) => `${x.title}: ${x.description}`),
      'Suggested next steps',
      ...(data.recommendedActions || []).map((x) => x.title),
      '',
      'Scores and suggestions are model-generated practice guidance, not hiring predictions.',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'roundcraft-session-review.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const items = (entries: FeedbackItem[] | undefined) =>
    Array.isArray(entries) && entries.length ? (
      <ul className="feature-list">
        {entries.map((x, i) => (
          <li key={i}>
            <span className="tag">{String(i + 1).padStart(2, '0')}</span>
            <div>
              <strong>{x.title}</strong>
              <p>{x.description}</p>
            </div>
          </li>
        ))}
      </ul>
    ) : (
      <p>No feedback recorded for this section.</p>
    );
  return (
    <>
      <PageHeading
        kicker="Practice / Session review"
        title="Your round, reviewed."
        description="Use this report to decide what to practice next. These scores are generated practice guidance."
        action={
          data ? (
            <button className="button secondary" type="button" onClick={exportReport}>
              <Icon name="download" /> Export report
            </button>
          ) : undefined
        }
      />
      {loading ? (
        <Panel>
          <Loading label="Loading session report…" />
        </Panel>
      ) : error || !data ? (
        <Panel title="Report unavailable">
          <div className="stack">
            <Notice kind="error">{error || 'The session has no report yet.'}</Notice>
            <div className="row">
              <button className="button secondary" onClick={retry}>
                Retry
              </button>
              <Link className="button" to="/dashboard">
                Back to workspace
              </Link>
            </div>
          </div>
        </Panel>
      ) : (
        <div className="stack">
          <div className="grid-two">
            <Panel title="Overall feedback">
              <div className="row" style={{ alignItems: 'baseline', marginBottom: 18 }}>
                <strong className="score-large">
                  {typeof data.overallScore === 'number' ? Math.round(data.overallScore) : '—'}
                </strong>
                <span className="eyebrow">/ 100 practice score</span>
              </div>
              <p className="report-text">{data.overallAssessment}</p>
            </Panel>
            <Panel
              title="Self-reported confidence"
              note="Your own confidence ratings recorded during the round. Not an analysis of your voice."
            >
              {Array.isArray(data.vocalConfidenceData) && data.vocalConfidenceData.length ? (
                <div className="stack compact">
                  {data.vocalConfidenceData.map((x, i) => (
                    <div key={i}>
                      <div className="row between" style={{ marginBottom: 5 }}>
                        <span>{x.label}</span>
                        <small className="helper">
                          {x.value <= 25 ? 'Low' : x.value <= 60 ? 'Medium' : 'High'}
                        </small>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: Math.min(100, Math.max(0, Number(x.value) || 0)) + '%' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p>No confidence ratings were recorded.</p>
              )}
            </Panel>
          </div>
          <div className="equal-grid">
            <Panel title="What worked well">{items(data.strengths)}</Panel>
            <Panel title="What to improve">{items(data.improvements)}</Panel>
          </div>
          <Panel title="Suggested next steps">
            {Array.isArray(data.recommendedActions) && data.recommendedActions.length ? (
              <ul className="feature-list">
                {data.recommendedActions.map((x, i) => (
                  <li key={i}>
                    <Icon name="arrow" />
                    <SafeLink href={x.link}>{x.title}</SafeLink>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Review your feedback and try another practice round.</p>
            )}
          </Panel>
          <div className="row">
            <Link className="button" to="/interview/setup">
              Practice again <Icon name="arrow" />
            </Link>
            <Link className="button secondary" to="/analytics">
              View progress
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
