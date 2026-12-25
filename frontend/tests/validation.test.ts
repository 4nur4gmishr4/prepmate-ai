import { describe, expect, it } from 'vitest';
import { parseActiveSession, parseFeedback, parseHistory, parseQuestions, parseUser } from '../src/api/validation';
import { safeExternalUrl } from '../src/utils/safeUrl';

const question = { id: 'q1', category: 'Technical', text: 'Question', timeLimit: 120, order: 1 };
describe('API response validation', () => {
  it('rejects empty or duplicate question lists', () => {
    expect(() => parseQuestions([], 's')).toThrow();
    expect(() => parseQuestions([question, question], 's')).toThrow();
  });
  it('rejects invalid duration and score', () => {
    expect(() => parseQuestions([{ ...question, timeLimit: -1 }], 's')).toThrow();
    expect(() => parseHistory([{ id: 's', role: '', company: '', persona: '', score: 101, duration: 4, createdAt: '2026-01-01' }])).toThrow();
  });
  it('preserves zero scores and timestamps', () => {
    expect(parseHistory([{ id: 's', role: '', company: '', persona: '', score: 0, duration: 30, createdAt: '2026-01-01', status: 'completed' }])[0]).toMatchObject({ score: 0, duration: 30, status: 'completed' });
  });
  it('restores a skipped answer without changing the skip state', () => {
    const session = parseActiveSession({
      sessionId: 's', role: 'Developer', company: 'Example', persona: 'analytical', rigorLevel: 2, status: 'active',
      questions: [question], answers: [{ id: 'a', questionId: 'q1', text: '', confidence: 'skipped', duration: 120, score: 0, feedback: 'Skipped', skipped: true }],
    });
    expect(session.answers[0]).toMatchObject({ skipped: true, confidence: 'medium' });
  });
  it('rejects answers not tied to an owned session question', () => {
    expect(() => parseActiveSession({
      sessionId: 's', role: 'Developer', company: 'Example', persona: 'analytical', rigorLevel: 2, status: 'active', questions: [question],
      answers: [{ questionId: 'other', text: '', confidence: 'medium', duration: 0 }],
    })).toThrow();
  });
  it('neutralizes untrusted action links', () => {
    const result = parseFeedback({ sessionId: 's', overallScore: 50, overallAssessment: 'Assessment', strengths: [], improvements: [],
      recommendedActions: [{ title: 'Unsafe link', link: 'javascript:void(0)' }, { title: 'Safe', link: 'https://example.org/path' }] });
    expect(result.recommendedActions.map(a => a.link)).toEqual(['#', 'https://example.org/path']);
  });
  it('rejects non-http protocols and embedded user credentials', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', '/internal', '//other.example', 'https://x:y@example.org']) {
      expect(safeExternalUrl(url)).toBeNull();
    }
    expect(safeExternalUrl('https://example.org/path')).toBe('https://example.org/path');
  });
  it('refuses malformed identity data', () => {
    expect(() => parseUser({ id: 'user-a', email: 'sample@example.org' })).toThrow();
  });
});
