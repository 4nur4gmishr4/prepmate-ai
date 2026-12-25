import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { getSessionGeneration, getSessionSignal, getSessionToken, invalidateSession } from '../lib/session';
import type { AnswerInput, SetupInput } from '../types';
import {
  parseActiveSession, parseAnswerResult, parseAuth, parseCompany, parseFeedback, parseHistory,
  parseMatch, parseQuestions, parseResume, parseResumeAnalysis, parseSetup, parseUser,
} from './validation';

type RequestConfig = InternalAxiosRequestConfig & { skipAuth?: boolean; generation?: number; retried?: boolean };

function apiBaseURL(): string {
  const configured = import.meta.env?.VITE_API_URL?.trim();
  if (configured && !/^(https?:\/\/)?(your-|example|<)/i.test(configured)) {
    if (configured.startsWith('/') && !configured.startsWith('//')) return configured.replace(/\/$/, '');
    try {
      const url = new URL(configured);
      if (/^https?:$/.test(url.protocol) && (!import.meta.env?.PROD || url.protocol === 'https:') && !url.username && !url.password) return url.href.replace(/\/$/, '');
    } catch { /* Use the safe, same-origin fallback. */ }
  }
  if (!import.meta.env?.PROD && typeof window !== 'undefined') return `http://${window.location.hostname}:8000/api`;
  return '/api';
}

const api = axios.create({ baseURL: apiBaseURL(), timeout: 75_000, headers: { Accept: 'application/json' } });
const publicAPI = axios.create({ baseURL: apiBaseURL(), timeout: 15_000, headers: { Accept: 'application/json' } });

// Authenticated requests can never outlive the user session that initiated them.
api.interceptors.request.use(async (input) => {
  const config = input as RequestConfig;
  if (!config.url?.startsWith('/') || config.url.startsWith('//')) throw new Error('Invalid API endpoint.');
  const generation = config.generation ?? getSessionGeneration();
  if (generation !== getSessionGeneration()) throw new axios.CanceledError('Session changed.');
  config.generation = generation;
  const token = await getSessionToken();
  if (generation !== getSessionGeneration()) throw new axios.CanceledError('Session changed.');
  if (!token) throw new Error('Please sign in to continue.');
  config.headers.set('Authorization', `Bearer ${token}`);
  const sessionSignal = getSessionSignal();
  if (typeof AbortSignal.any === 'function' && config.signal) {
    config.signal = AbortSignal.any([config.signal as AbortSignal, sessionSignal]);
  } else if (!config.signal) config.signal = sessionSignal;
  return config;
});

api.interceptors.response.use(
  (response) => {
    if ((response.config as RequestConfig).generation !== getSessionGeneration()) {
      throw new axios.CanceledError('Session changed.');
    }
    return response;
  },
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.config) throw error;
    const config = error.config as RequestConfig;
    const generation = config.generation;
    if (generation !== getSessionGeneration()) throw new axios.CanceledError('Session changed.');
    if (error.response?.status !== 401 || generation === undefined) throw error;
    const previousToken = config.headers.get('Authorization');
    if (!config.retried) {
      config.retried = true;
      let refreshed: string | null = null;
      try { refreshed = await getSessionToken(true); } catch { /* Session expiry handled below. */ }
      if (generation !== getSessionGeneration()) throw new axios.CanceledError('Session changed.');
      if (refreshed && `Bearer ${refreshed}` !== previousToken) {
        // Firebase may have refreshed the token. Reuse precisely this request once.
        return api.request(config);
      }
    }
    invalidateSession(generation);
    throw error;
  }
);

export function apiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isCancel(error)) return 'The request was cancelled.';
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : fallback;
  if (error.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  if (!error.response) return 'Could not reach the server. Check your connection and try again.';
  switch (error.response.status) {
    case 401: return 'Your session has expired. Please sign in again.';
    case 403: return 'You do not have access to this resource.';
    case 404: return 'This item was not found.';
    case 409: return 'This action conflicts with the current state. Please refresh or try again.';
    case 413: return 'The file exceeds the upload limit.';
    case 422: return 'Check the supplied input and try again.';
    case 429: return 'Request limit reached. Please wait before trying again.';
    case 503: return 'The AI service is unavailable right now. Please try again later.';
    default: return fallback;
  }
}

async function validated<T>(request: Promise<AxiosResponse<unknown>>, parse: (value: unknown) => T): Promise<AxiosResponse<T>> {
  const response = await request;
  return { ...response, data: parse(response.data) };
}
const segment = encodeURIComponent;
function consentBody(consent: boolean = false) { return { consent }; }

export default api;
export const authAPI = {
  login: (email: string, password: string) =>
    validated(publicAPI.post('/auth/login', { email, password }), parseAuth),
  register: (data: { email: string; password: string; firstName: string; lastName: string }) =>
    validated(publicAPI.post('/auth/register', data), parseAuth),
  me: () => validated(api.get('/auth/me'), parseUser),
  // Bootstrap verified identity without trusting a cached user object.
  verify: (token: string) => validated(publicAPI.get('/auth/me', { headers: { Authorization: `Bearer ${token}` } }), parseUser),
  updateProfile: (data: { firstName: string; lastName: string }) =>
    validated(api.put('/auth/update-profile', data), parseUser),
  deleteAccount: () => api.delete('/auth/me'),
};
export const resumeAPI = {
  upload: (file: File, consent = false) => {
    const body = new FormData();
    body.append('file', file);
    body.append('consent', String(consent));
    return validated(api.post('/resume/upload', body), parseResume);
  },
  latest: () => validated(api.get('/resume/latest'), value => value === null ? null : parseResume(value)),
  delete: (resumeId: string) => api.delete(`/resume/${segment(resumeId)}`),
  analyze: (resumeId: string, consent = false) =>
    validated(api.post(`/resume/analyze/${segment(resumeId)}`, consentBody(consent)), parseResumeAnalysis),
  match: (resumeId: string, jobDescription: string, consent = false) =>
    validated(api.post(`/resume/match/${segment(resumeId)}`, { jobDescription, consent }), parseMatch),
  getSkills: () => api.get<{ skills: string[]; fileName?: string }>('/resume/skills'),
};
export const interviewAPI = {
  setup: (config: Omit<SetupInput, 'consent'> & { consent?: boolean }) =>
    validated(api.post('/interview/setup', { ...config, consent: config.consent === true }), parseSetup),
  getQuestions: (sessionId: string) =>
    validated(api.get(`/interview/${segment(sessionId)}/questions`), value => parseQuestions(value, sessionId)),
  getSession: (sessionId: string) =>
    validated(api.get(`/interview/${segment(sessionId)}/session`), parseActiveSession),
  submitAnswer: (questionId: string, answer: Omit<AnswerInput, 'consent'> & { consent?: boolean }) =>
    validated(api.post(`/interview/answer/${segment(questionId)}`, { ...answer, consent: answer.consent === true }), parseAnswerResult),
  finalize: (sessionId: string, consent = false) =>
    validated(api.post(`/interview/${segment(sessionId)}/finalize`, consentBody(consent)), parseFeedback),
  getFeedback: (sessionId: string) =>
    validated(api.get(`/interview/${segment(sessionId)}/feedback`), parseFeedback),
};
export const analyticsAPI = {
  getReadiness: () => api.get<{ readinessScore: number; trend: number; criticalGaps: number; avgResolutionTime: string }>('/analytics/readiness'),
  getWeaknesses: () => api.get<{ topics: { name: string; description: string; severity: number }[] }>('/analytics/weaknesses'),
  getHistory: (skip = 0, limit = 100) => validated(api.get('/analytics/history', { params: { skip, limit } }), parseHistory),
};
export const companyAPI = {
  getPrep: (company: string, consent = false, signal?: AbortSignal) =>
    validated(api.get(`/interview/company/${segment(company)}`, { params: { consent }, signal }), parseCompany),
};
