import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import api, { interviewAPI, companyAPI, resumeAPI } from '../src/api/client';
import { closeRequestSession, openRequestSession, setUnauthorizedHandler } from '../src/lib/session';

const originalAdapter = api.defaults.adapter;
function response(config: InternalAxiosRequestConfig, data: unknown, status = 200): AxiosResponse {
  return { config, data, status, statusText: '', headers: new AxiosHeaders() };
}
afterEach(() => {
  closeRequestSession(); api.defaults.adapter = originalAdapter; setUnauthorizedHandler(() => closeRequestSession());
});

describe('authenticated API requests', () => {
  it('uses memory credentials and refreshes one rejected Firebase request once', async () => {
    let token = 'old';
    const refresh = vi.fn(async (force?: boolean) => { if (force) token = 'fresh'; return token; });
    openRequestSession('user', refresh);
    const seen: unknown[] = [];
    api.defaults.adapter = async config => {
      seen.push(config.headers.get('Authorization'));
      if (seen.length === 1) throw new AxiosError('Unauthorized', undefined, config, undefined, response(config, {}, 401));
      return response(config, { sessionId: 's', status: 'active', questionCount: 5 });
    };
    const result = await interviewAPI.setup({ role: 'Developer', company: 'Example', persona: 'analytical', rigorLevel: 3, consent: true });
    expect(seen).toEqual(['Bearer old', 'Bearer fresh']);
    expect(result.data.sessionId).toBe('s');
    expect(refresh.mock.calls.filter(([force]) => force)).toHaveLength(1);
  });

  it('does not cross accounts when response arrives after logout', async () => {
    openRequestSession('a', async () => 'token-a');
    let resolve!: (r: AxiosResponse) => void;
    let called!: () => void;
    const started = new Promise<void>(done => { called = done; });
    api.defaults.adapter = config => new Promise(done => {
      resolve = done; called();
      setTimeout(() => done(response(config, { sessionId: 's', status: 'active', questionCount: 5 })), 10);
    });
    const request = interviewAPI.setup({ role: 'Developer', company: 'Example', persona: 'analytical', rigorLevel: 3, consent: true });
    await started;
    openRequestSession('b', async () => 'token-b');
    // Resolve with old response if the adapter has not settled yet.
    expect(resolve).toBeTypeOf('function');
    await expect(request).rejects.toThrow();
  });

  it('encodes company path and transmits consent only if explicitly provided', async () => {
    openRequestSession('a', async () => 'a');
    api.defaults.adapter = async config => {
      expect(config.url).toBe('/interview/company/A%2FB');
      expect(config.params.consent).toBe(false);
      return response(config, { company: 'A/B', description: 'Generated', corePhilosophy: [], targetedScenarios: [] });
    };
    await companyAPI.getPrep('A/B');
  });

  it('explicitly transmits multipart document consent', async () => {
    openRequestSession('a', async () => 'a');
    api.defaults.adapter = async config => {
      expect(config.data.get('consent')).toBe('true');
      expect(config.data.get('file')).toBeDefined();
      return response(config, { id: 'r', fileName: 'fixture.pdf', fileSize: '1 KB', uploadedAt: '2026-01-01', skills: [] });
    };
    await resumeAPI.upload(new File(['test'], 'fixture.pdf', { type: 'application/pdf' }), true);
  });
});
