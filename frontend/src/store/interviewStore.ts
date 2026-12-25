import { create } from 'zustand';
import type { Question, Answer, SessionRecord, ActiveSession } from '../types';
import { analyticsAPI, interviewAPI, apiErrorMessage } from '../api/client';
import { getSessionIdentity, getSessionGeneration } from '../lib/session';
import { safeReadJSON, safeRemoveItem, safeSetItem } from '../utils/safeStorage';

const POINTER_KEY = 'roundcraft-active-session';
const PAGE_SIZE = 100;
const activeDefaults = {
  sessionId: null as string | null, role: '', company: '', persona: '',
  questions: [] as Question[], answers: [] as Answer[], currentQuestionIndex: 0,
  timeRemaining: 0, isActive: false, status: null as ActiveSession['status'] | null,
};
function rememberSession(sessionId: string) {
  const owner = getSessionIdentity();
  if (owner) safeSetItem(POINTER_KEY, JSON.stringify({ owner, sessionId }), 'session');
}
function savedSession(owner = getSessionIdentity()): string | null {
  const pointer = safeReadJSON(POINTER_KEY, 'session');
  if (!owner || !pointer || typeof pointer !== 'object' || !('owner' in pointer) || !('sessionId' in pointer)) return null;
  return pointer.owner === owner && typeof pointer.sessionId === 'string' ? pointer.sessionId : null;
}

interface InterviewState {
  sessionId: string | null;
  role: string; company: string; persona: string; questions: Question[]; answers: Answer[];
  currentQuestionIndex: number; timeRemaining: number; isActive: boolean; loading: boolean;
  status: ActiveSession['status'] | null;
  sessions: SessionRecord[]; historyError: string | null; hasMore: boolean; restoring: boolean;
  setupSession: (data: { sessionId: string; role: string; company: string; persona: string }) => void;
  setQuestions: (questions: Question[]) => void;
  addAnswer: (answer: Answer) => void;
  nextQuestion: () => void;
  setTimeRemaining: (time: number) => void;
  startSession: () => void;
  endSession: (score: number) => void;
  reset: () => void;
  clearAccount: (keepOwner?: string) => void;
  restoreSession: (sessionId?: string) => Promise<ActiveSession | null>;
  fetchSessions: () => Promise<void>;
  fetchMoreSessions: () => Promise<void>;
  setLoading: (loading: boolean) => void;
}

let historyRequest = 0;
let restoreRequest = 0;
export const useInterviewStore = create<InterviewState>((set, get) => ({
  ...activeDefaults, loading: false, sessions: [], historyError: null, hasMore: false, restoring: false,

  setupSession: ({ sessionId, role, company, persona }) => {
    restoreRequest += 1;
    rememberSession(sessionId);
    set({ ...activeDefaults, sessionId, role, company, persona, status: 'active', restoring: false });
  },
  setQuestions: questions => set({ questions: [...questions].sort((a, b) => a.order - b.order),
    currentQuestionIndex: 0, timeRemaining: questions[0]?.timeLimit ?? 0, isActive: questions.length > 0 }),
  addAnswer: answer => set(state => ({ answers: [...state.answers.filter(a => a.questionId !== answer.questionId), answer] })),
  nextQuestion: () => set(state => {
    const index = Math.min(state.currentQuestionIndex + 1, Math.max(0, state.questions.length - 1));
    return { currentQuestionIndex: index, timeRemaining: state.questions[index]?.timeLimit ?? 0 };
  }),
  setTimeRemaining: time => set({ timeRemaining: Number.isFinite(time) ? Math.max(0, Math.floor(time)) : 0 }),
  startSession: () => set({ isActive: true }),
  endSession: _score => {
    safeRemoveItem(POINTER_KEY, 'session');
    set({ isActive: false, status: 'completed', timeRemaining: 0 });
    // Do not fabricate a local completed record. The server owns scores/history.
  },
  reset: () => {
    restoreRequest += 1;
    safeRemoveItem(POINTER_KEY, 'session');
    set({ ...activeDefaults, restoring: false });
  },
  clearAccount: keepOwner => {
    historyRequest += 1; restoreRequest += 1;
    if (!keepOwner || !savedSession(keepOwner)) safeRemoveItem(POINTER_KEY, 'session');
    set({ ...activeDefaults, loading: false, sessions: [], historyError: null, hasMore: false, restoring: false });
  },
  restoreSession: async requestedId => {
    const epoch = getSessionGeneration();
    const request = ++restoreRequest;
    const sessionId = requestedId ?? savedSession();
    if (!getSessionIdentity() || !sessionId) return null;
    set({ restoring: true });
    try {
      const { data } = await interviewAPI.getSession(sessionId);
      if (epoch !== getSessionGeneration() || request !== restoreRequest) return null;
      const firstUnanswered = data.questions.findIndex(q => !data.answers.some(a => a.questionId === q.id));
      const currentQuestionIndex = firstUnanswered === -1 ? Math.max(0, data.questions.length - 1) : firstUnanswered;
      if (data.status === 'active') rememberSession(sessionId);
      else safeRemoveItem(POINTER_KEY, 'session');
      set({ ...data, currentQuestionIndex, timeRemaining: data.questions[currentQuestionIndex]?.timeLimit ?? 0,
        isActive: data.status === 'active', restoring: false });
      return data;
    } catch (error) {
      if (epoch === getSessionGeneration() && request === restoreRequest) {
        set({ restoring: false });
        // Allow transient failures to be retried; only discard permanent missing/forbidden sessions.
        if (error && typeof error === 'object' && 'response' in error) {
          const status = (error.response as { status?: number } | undefined)?.status;
          if (status === 404 || status === 403) safeRemoveItem(POINTER_KEY, 'session');
        }
      }
      throw error;
    }
  },
  setLoading: loading => set({ loading }),
  fetchSessions: async () => {
    const epoch = getSessionGeneration();
    const request = ++historyRequest;
    if (!getSessionIdentity()) return;
    set({ loading: true, historyError: null });
    try {
      const { data } = await analyticsAPI.getHistory(0, PAGE_SIZE);
      if (epoch === getSessionGeneration() && request === historyRequest) {
        set({ sessions: data, hasMore: data.length === PAGE_SIZE });
      }
    } catch (error) {
      if (epoch === getSessionGeneration() && request === historyRequest) set({ historyError: apiErrorMessage(error) });
    } finally {
      if (epoch === getSessionGeneration() && request === historyRequest) set({ loading: false });
    }
  },
  fetchMoreSessions: async () => {
    if (get().loading || !get().hasMore || !getSessionIdentity()) return;
    const epoch = getSessionGeneration();
    const request = ++historyRequest;
    set({ loading: true, historyError: null });
    try {
      const { data } = await analyticsAPI.getHistory(get().sessions.length, PAGE_SIZE);
      if (epoch === getSessionGeneration() && request === historyRequest) {
        const records = new Map([...get().sessions, ...data].map(row => [row.id, row]));
        set({ sessions: [...records.values()], hasMore: data.length === PAGE_SIZE });
      }
    } catch (error) {
      if (epoch === getSessionGeneration() && request === historyRequest) set({ historyError: apiErrorMessage(error) });
    } finally {
      if (epoch === getSessionGeneration() && request === historyRequest) set({ loading: false });
    }
  },
}));
