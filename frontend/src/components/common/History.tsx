import { Link } from 'react-router-dom';
import { dateLabel, duration, Empty, Icon } from './Workbench';
export interface HistoryRecord {
  id: string;
  role: string;
  company: string;
  score: number | null;
  duration: number;
  createdAt: string;
  status?: string;
  persona?: string;
}
export const completedOnly = (data: unknown): HistoryRecord[] =>
  Array.isArray(data)
    ? data.filter(
        (s): s is HistoryRecord =>
          s &&
          typeof s.id === 'string' &&
          typeof s.role === 'string' &&
          typeof s.company === 'string' &&
          typeof s.score === 'number' &&
          Number.isFinite(s.score) &&
          (!s.status || s.status === 'completed'),
      )
    : [];
export function History({ sessions }: { sessions: HistoryRecord[] }) {
  return sessions.length ? (
    <div className="history-list">
      {sessions.map((s) => (
        <Link className="history-row" key={s.id} to={'/feedback/' + encodeURIComponent(s.id)}>
          <div>
            <strong>{s.role}</strong>
            <small>{s.company}</small>
          </div>
          <div className="history-date">
            <small>{dateLabel(s.createdAt)}</small>
            <small>{duration(s.duration)}</small>
          </div>
          <div className="row history-score">
            {Math.round(s.score ?? 0)} <Icon name="chevron" size={14} />
          </div>
        </Link>
      ))}
    </div>
  ) : (
    <Empty
      title="No completed practice sessions yet"
      detail="Finish an interview to see your first result here."
      link="/interview/setup"
      label="Start practice"
    />
  );
}
