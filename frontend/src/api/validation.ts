import type {
  ActiveSession, Answer, AnswerResult, CompanyPrepData, FeedbackReport,
  MatchAnalysis, Question, ResumeAnalysis, ResumeMetadata, SessionRecord, User,
} from '../types';
import { safeExternalUrl } from '../utils/safeUrl';

export class InvalidResponseError extends Error {
  constructor() { super('The server returned an unexpected response. Please try again.'); }
}
type RecordValue = Record<string, unknown>;
function invalid(): never { throw new InvalidResponseError(); }
function record(v: unknown): RecordValue {
  return v && typeof v === 'object' && !Array.isArray(v) ? v as RecordValue : invalid();
}
function string(v: unknown): string { return typeof v === 'string' ? v : invalid(); }
function id(v: unknown): string { const result = string(v); return result.trim() ? result : invalid(); }
function bounded(v: unknown, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : invalid();
}
function list<T>(v: unknown, parse: (item: unknown) => T, max = 100): T[] {
  return Array.isArray(v) && v.length <= max ? v.map(parse) : invalid();
}
function strings(v: unknown): string[] { return list(v, string); }
function score(v: unknown): number { return bounded(v, 0, 100); }
function date(v: unknown): string {
  const value = string(v);
  return Number.isFinite(Date.parse(value)) ? value : invalid();
}
function confidence(v: unknown): Answer['confidence'] {
  return v === 'low' || v === 'medium' || v === 'high' ? v : invalid();
}
export function parseUser(v: unknown): User {
  const d = record(v);
  return {
    id: id(d.id), email: string(d.email), firstName: string(d.firstName),
    lastName: string(d.lastName), createdAt: date(d.createdAt),
    ...(typeof d.avatarUrl === 'string' && safeExternalUrl(d.avatarUrl) ? { avatarUrl: safeExternalUrl(d.avatarUrl)! } : {}),
  };
}
export function parseAuth(v: unknown): { access_token: string; token_type: string; user: User } {
  const d = record(v);
  return { access_token: id(d.access_token), token_type: string(d.token_type), user: parseUser(d.user) };
}
function parseQuestion(v: unknown, sessionId: string): Question {
  const d = record(v);
  return { id: id(d.id), sessionId, category: id(d.category), text: id(d.text),
    ...(typeof d.subPrompt === 'string' ? { subPrompt: d.subPrompt } : {}),
    timeLimit: bounded(d.timeLimit, 1, 3600), order: bounded(d.order, 0, 100) };
}
export function parseQuestions(v: unknown, sessionId: string): Question[] {
  const questions = list(v, item => parseQuestion(item, sessionId), 20);
  if (!questions.length || new Set(questions.map(q => q.id)).size !== questions.length) invalid();
  return questions.sort((a, b) => a.order - b.order);
}
export function parseSetup(v: unknown): { sessionId: string; status: string; questionCount: number } {
  const d = record(v);
  return { sessionId: id(d.sessionId), status: string(d.status), questionCount: bounded(d.questionCount, 1, 20) };
}
export function parseAnswerResult(v: unknown): AnswerResult {
  const d = record(v);
  return {
    ...(typeof d.id === 'string' ? { id: d.id } : {}),
    status: string(d.status ?? 'submitted'), score: score(d.score),
    feedback: string(d.feedback), strengths: strings(d.strengths ?? []), improvements: strings(d.improvements ?? []),
  };
}
export function parseActiveSession(v: unknown): ActiveSession {
  const d = record(v);
  const sessionId = id(d.sessionId);
  const status = d.status;
  if (status !== 'active' && status !== 'completed' && status !== 'setup') invalid();
  const questions = parseQuestions(d.questions, sessionId);
  const answers = list(d.answers, value => {
    const a = record(value); const questionId = id(a.questionId);
    return { id: typeof a.id === 'string' ? a.id : questionId, questionId, text: string(a.text),
      confidence: a.skipped === true || a.confidence === 'skipped' ? 'medium' as const : confidence(a.confidence),
      ...(a.skipped === true || a.confidence === 'skipped' ? { skipped: true } : {}), duration: bounded(a.duration, 0, 86400),
      ...(a.score === null || a.score === undefined ? {} : { score: score(a.score) }),
      ...(typeof a.feedback === 'string' ? { feedback: a.feedback } : {}) };
  }, 20);
  if (new Set(answers.map(a => a.questionId)).size !== answers.length || answers.some(a => !questions.some(q => q.id === a.questionId))) invalid();
  return { sessionId, role: string(d.role), company: string(d.company), persona: string(d.persona),
    rigorLevel: bounded(d.rigorLevel, 1, 5), status, questions, answers };
}
export function parseFeedback(v: unknown): FeedbackReport {
  const d = record(v); const sessionId = id(d.sessionId);
  const entry = (v: unknown) => { const x = record(v); return { title: string(x.title), description: string(x.description) }; };
  return { ...(typeof d.confidenceSource === 'string' ? { confidenceSource: d.confidenceSource } : {}),
    ...(typeof d.scoreSource === 'string' ? { scoreSource: d.scoreSource } : {}),
    id: typeof d.id === 'string' ? d.id : sessionId, sessionId, overallScore: score(d.overallScore),
    overallAssessment: string(d.overallAssessment), strengths: list(d.strengths, entry),
    improvements: list(d.improvements, entry), recommendedActions: list(d.recommendedActions ?? [], v => {
      const x = record(v); return { title: string(x.title), link: safeExternalUrl(x.link) ?? '#' };
    }), vocalConfidenceData: list(d.vocalConfidenceData ?? [], v => {
      const x = record(v); return { label: string(x.label), value: score(x.value) };
    }) };
}
export function parseResumeAnalysis(v: unknown): ResumeAnalysis {
  const d = record(v);
  return { atsScore: score(d.atsScore), impactScore: score(d.impactScore), brevityScore: score(d.brevityScore),
    latexStructureScore: score(d.latexStructureScore), overallSummary: string(d.overallSummary), voiceSummary: string(d.voiceSummary),
    strengths: strings(d.strengths), weaknesses: strings(d.weaknesses), metricsDetected: strings(d.metricsDetected),
    allLinksFound: strings(d.allLinksFound).flatMap(link => safeExternalUrl(link) ?? []),
    projects: list(d.projects, v => {
      const p = record(v);
      return { name: string(p.name), github: safeExternalUrl(p.github) ?? 'Not Found', live: safeExternalUrl(p.live) ?? 'Not Found',
        stack: string(p.stack), impact: string(p.impact) };
    }), recommendedRoles: strings(d.recommendedRoles), criticalFixes: strings(d.criticalFixes) };
}
export function parseMatch(v: unknown): MatchAnalysis {
  const d = record(v);
  return { rejectionProbability: score(d.rejectionProbability), matchScore: score(d.matchScore),
    topRejectionReasons: strings(d.topRejectionReasons), gapReport: list(d.gapReport, value => {
      const x = record(value); return { missingSkill: string(x.missingSkill), importance: string(x.importance), fixAction: string(x.fixAction) };
    }), killRatioVerdict: string(d.killRatioVerdict) };
}
export function parseResume(v: unknown): ResumeMetadata {
  const d = record(v);
  let analysis: ResumeAnalysis | null = null;
  // Older cached reports may predate schema validation; leave them unavailable instead of crashing.
  if (d.analysis != null) {
    try { analysis = parseResumeAnalysis(d.analysis); } catch { /* User can request a new analysis. */ }
  }
  return { id: id(d.id), fileName: string(d.fileName), fileSize: string(d.fileSize), skills: strings(d.skills),
    uploadedAt: date(d.uploadedAt), ...(typeof d.fileSizeBytes === 'number' ? { fileSizeBytes: bounded(d.fileSizeBytes, 0, 5 * 1024 * 1024) } : {}),
    analysis };
}
export function parseHistory(v: unknown): SessionRecord[] {
  return list(v, value => {
    const d = record(value);
    if (d.status !== undefined && d.status !== 'completed') invalid();
    return { id: id(d.id), role: string(d.role), company: string(d.company), persona: string(d.persona),
      score: d.score === null || d.score === undefined ? null : score(d.score), duration: bounded(d.duration, 0, 86400 * 30),
      status: 'completed' as const, createdAt: date(d.createdAt) };
  });
}
export function parseCompany(v: unknown): CompanyPrepData {
  const d = record(v);
  return { company: string(d.company), description: string(d.description),
    corePhilosophy: list(d.corePhilosophy, value => { const x = record(value); return { title: string(x.title), desc: string(x.desc), icon: string(x.icon) }; }),
    targetedScenarios: list(d.targetedScenarios, value => { const x = record(value); return { title: string(x.title), desc: string(x.desc), category: string(x.category), time: string(x.time) }; }),
    ...(typeof d.isFallback === 'boolean' ? { isFallback: d.isFallback } : {}) };
}
