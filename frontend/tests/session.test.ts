import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  closeRequestSession, getSessionGeneration, getSessionIdentity, getSessionSignal,
  getSessionToken, invalidateSession, openRequestSession, setUnauthorizedHandler,
} from '../src/lib/session';

afterEach(() => { closeRequestSession(); setUnauthorizedHandler(() => { closeRequestSession(); }); });

describe('request session isolation', () => {
  it('returns an in-memory token without browser storage', async () => {
    openRequestSession('user-a', async () => 'sample-token');
    expect(await getSessionToken()).toBe('sample-token');
  });

  it('coalesces concurrent token refresh requests', async () => {
    const provider = vi.fn(async () => 'fresh-token');
    openRequestSession('user-a', provider);
    expect(await Promise.all([getSessionToken(true), getSessionToken(true)])).toEqual(['fresh-token', 'fresh-token']);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('aborts old requests and ignores late token resolution after account change', async () => {
    let resolve!: (token: string) => void;
    openRequestSession('user-a', () => new Promise(done => { resolve = done; }));
    const signal = getSessionSignal();
    const generation = getSessionGeneration();
    const pending = getSessionToken();
    openRequestSession('user-b', async () => 'new-token');
    expect(signal.aborted).toBe(true);
    expect(getSessionGeneration()).not.toBe(generation);
    resolve('old-token');
    expect(await pending).toBeNull();
    expect(getSessionIdentity()).toBe('user-b');
    expect(await getSessionToken()).toBe('new-token');
  });

  it('ignores invalidation from a previous session and de-duplicates current invalidation', () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    openRequestSession('user-a', async () => 'a');
    const old = getSessionGeneration();
    openRequestSession('user-b', async () => 'b');
    invalidateSession(old);
    invalidateSession(getSessionGeneration());
    invalidateSession(getSessionGeneration());
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
