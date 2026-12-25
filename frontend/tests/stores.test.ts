// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../src/store/authStore';
import { useResumeStore } from '../src/store/resumeStore';
import { useInterviewStore } from '../src/store/interviewStore';
import { useSettingsStore } from '../src/store/settingsStore';
import { useUIStore } from '../src/store/uiStore';
import { useAnalyticsStore } from '../src/store/analyticsStore';
import { interviewAPI, resumeAPI } from '../src/api/client';
import type { User, ActiveSession, ResumeMetadata } from '../src/types';

const user = (id: string): User => ({ id, email: 'fixture@example.org', firstName: 'Fixture', lastName: 'User', createdAt: '2026-01-01T00:00:00Z' });
const resume: ResumeMetadata = { id: 'r1', fileName: 'fixture.pdf', fileSize: '1 MB', skills: ['TypeScript'], uploadedAt: '2026-01-01T00:00:00Z' };
const response = <T>(data: T) => ({ data, status: 200, statusText: '', headers: {}, config: {} }) as any;

afterEach(async () => { vi.restoreAllMocks(); await useAuthStore.getState().logout(); sessionStorage.clear(); localStorage.clear(); });

describe('account-scoped stores', () => {
  it('clears candidate state on logout and leaves only device theme preference', async () => {
    useAuthStore.getState().login(user('a'), 'token-a');
    useResumeStore.getState().applyUpload(resume);
    useInterviewStore.getState().setupSession({ sessionId: 's1', role: 'Dev', company: 'Example', persona: 'analytical' });
    useInterviewStore.getState().addAnswer({ id: 'a1', questionId: 'q1', text: 'Sample answer', duration: 9, confidence: 'medium' });
    useSettingsStore.getState().addRole('Dev');
    useSettingsStore.getState().setTheme('dark');
    useUIStore.getState().addToast('Sample');
    await useAuthStore.getState().logout();
    expect(useResumeStore.getState().id).toBeNull();
    expect(useInterviewStore.getState().answers).toEqual([]);
    expect(useInterviewStore.getState().sessions).toEqual([]);
    expect(useSettingsStore.getState().targetRoles).toEqual([]);
    expect(useSettingsStore.getState().theme).toBe('dark');
    expect(useUIStore.getState().toasts).toEqual([]);
    expect(useAnalyticsStore.getState().data).toBeNull();
    expect(sessionStorage.getItem('roundcraft-active-session')).toBeNull();
    expect(sessionStorage.getItem('roundcraft-local-token')).toBeNull();
  });
  it('recovers only the active session pointer belonging to the verified owner', async () => {
    sessionStorage.setItem('roundcraft-active-session', JSON.stringify({ owner: 'a', sessionId: 's1' }));
    useAuthStore.getState().login(user('a'), 'token-a');
    const session: ActiveSession = {
      sessionId: 's1', role: 'Dev', company: 'Example', persona: 'analytical', rigorLevel: 3, status: 'active',
      questions: [{ id: 'q1', sessionId: 's1', category: 'Technical', text: 'First', timeLimit: 120, order: 1 },
        { id: 'q2', sessionId: 's1', category: 'Technical', text: 'Second', timeLimit: 120, order: 2 }],
      answers: [{ id: 'a1', questionId: 'q1', text: '', confidence: 'medium', duration: 30, score: 0, skipped: true }],
    };
    const request = vi.spyOn(interviewAPI, 'getSession').mockResolvedValue(response(session));
    await useInterviewStore.getState().restoreSession();
    expect(request).toHaveBeenCalledWith('s1');
    expect(useInterviewStore.getState().currentQuestionIndex).toBe(1);
    useAuthStore.getState().login(user('b'), 'token-b');
    expect(useInterviewStore.getState().sessionId).toBeNull();
    expect(sessionStorage.getItem('roundcraft-active-session')).toBeNull();
    expect(await useInterviewStore.getState().restoreSession()).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('ignores stale resume restoration after account change', async () => {
    useAuthStore.getState().login(user('a'), 'token-a');
    let resolve!: (r: any) => void;
    vi.spyOn(resumeAPI, 'latest').mockImplementation(() => new Promise(done => { resolve = done; }));
    const pending = useResumeStore.getState().loadLatest();
    useAuthStore.getState().login(user('b'), 'token-b');
    resolve(response(resume));
    await expect(pending).resolves.toBeNull();
    expect(useResumeStore.getState().id).toBeNull();
  });
  it('loads server resume metadata instead of cached candidate content', async () => {
    useAuthStore.getState().login(user('a'), 'token-a');
    vi.spyOn(resumeAPI, 'latest').mockResolvedValue(response(resume));
    await useResumeStore.getState().loadLatest();
    expect(useResumeStore.getState()).toMatchObject({ id: 'r1', file: { name: 'fixture.pdf', size: 1024 ** 2 }, parsedData: { skills: ['TypeScript'] } });
    expect(localStorage.getItem('prepmate-resume')).toBeNull();
    vi.spyOn(resumeAPI, 'delete').mockResolvedValue(response(undefined));
    await useResumeStore.getState().deleteResume();
    expect(useResumeStore.getState().id).toBeNull();
  });
});
