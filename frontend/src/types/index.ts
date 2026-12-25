export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface Resume {
  id: string;
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  skills: string[];
  experience: ResumeExperience[];
}

export interface ResumeExperience {
  company: string;
  role: string;
  duration: string;
  description: string;
}

export interface InterviewSession {
  id: string;
  role: string;
  company: string;
  persona: 'analytical' | 'challenging' | 'conversational';
  rigorLevel: number;
  duration: number;
  status: 'setup' | 'active' | 'completed';
  score?: number;
  createdAt: string;
}

export interface Question {
  id: string;
  sessionId: string;
  category: string;
  text: string;
  subPrompt?: string;
  timeLimit: number;
  order: number;
}

export interface Answer {
  id: string;
  questionId: string;
  text: string;
  confidence: 'low' | 'medium' | 'high';
  duration: number;
  score?: number;
  feedback?: string;
  skipped?: boolean;
}

export interface FeedbackReport {
  id: string;
  sessionId: string;
  overallScore: number;
  overallAssessment: string;
  strengths: FeedbackItem[];
  improvements: FeedbackItem[];
  recommendedActions: RecommendedAction[];
  vocalConfidenceData: { label: string; value: number }[];
  confidenceSource?: string;
  scoreSource?: string;
}

export interface FeedbackItem {
  title: string;
  description: string;
}

export interface RecommendedAction {
  title: string;
  link: string;
}

export interface AnalyticsData {
  readinessScore: number;
  readinessTrend: number;
  criticalGaps: number;
  avgResolutionTime: string;
  weakTopics: WeakTopic[];
  heatmapData: HeatmapRow[];
  progressionData: { week: string; value: number }[];
  sessionHistory: SessionHistoryItem[];
}

export interface WeakTopic {
  name: string;
  description: string;
  severity: number;
  level: 'low' | 'medium' | 'high';
}

export interface HeatmapRow {
  label: string;
  cells: number[];
}

export interface SessionHistoryItem {
  id: string;
  type: string;
  icon: string;
  title: string;
  date: string;
  duration: string;
  score: number;
}

export interface NavItem {
  icon: string;
  label: string;
  path: string;
}

export interface SessionRecord {
  id: string;
  role: string;
  company: string;
  persona: string;
  score: number | null;
  duration: number; // Seconds, not minutes.
  status: 'completed';
  createdAt: string;
}

export interface SetupInput {
  role: string;
  company: string;
  persona: string;
  rigorLevel: number;
  skills?: string[];
  consent: boolean;
}

export interface AnswerInput {
  text: string;
  confidence: Answer['confidence'];
  duration: number;
  consent: boolean;
  skipped?: boolean;
}

export interface AnswerResult {
  id?: string;
  status: string;
  score: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
}

export interface ResumeAnalysis {
  atsScore: number;
  impactScore: number;
  brevityScore: number;
  latexStructureScore: number;
  overallSummary: string;
  voiceSummary: string;
  strengths: string[];
  weaknesses: string[];
  metricsDetected: string[];
  allLinksFound: string[];
  projects: { name: string; github: string; live: string; stack: string; impact: string }[];
  recommendedRoles: string[];
  criticalFixes: string[];
}

export interface MatchAnalysis {
  rejectionProbability: number;
  matchScore: number;
  topRejectionReasons: string[];
  gapReport: { missingSkill: string; importance: string; fixAction: string }[];
  killRatioVerdict: string;
}

export interface ResumeMetadata {
  id: string;
  fileName: string;
  fileSize: string;
  fileSizeBytes?: number;
  skills: string[];
  uploadedAt: string;
  analysis?: ResumeAnalysis | null;
}

export interface ActiveSession {
  sessionId: string;
  role: string;
  company: string;
  persona: string;
  rigorLevel: number;
  status: 'setup' | 'active' | 'completed';
  questions: Question[];
  answers: Answer[];
}

export interface CompanyPrepData {
  company: string;
  description: string;
  corePhilosophy: { title: string; desc: string; icon: string }[];
  targetedScenarios: { title: string; category: string; time: string; desc: string }[];
  isFallback?: boolean;
}
