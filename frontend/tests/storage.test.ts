// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeGetItem, safeReadJSON, safeRemoveItem, safeSetItem, safeStorage } from '../src/utils/safeStorage';

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });
describe('safe storage', () => {
  it('handles corrupt JSON and deletes it without throwing', () => {
    localStorage.setItem('corrupt', '{');
    expect(safeReadJSON('corrupt')).toBeNull();
    expect(safeGetItem('corrupt')).toBeNull();
  });
  it('does not mix local and session storage', () => {
    safeSetItem('token', 'sample', 'session');
    expect(safeGetItem('token')).toBeNull();
    expect(safeGetItem('token', 'session')).toBe('sample');
    safeRemoveItem('token', 'session');
    expect(safeGetItem('token', 'session')).toBeNull();
  });
  it('recovers after storage becomes temporarily inaccessible', () => {
    const mock = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Quota', 'QuotaExceededError'); });
    expect(() => safeSetItem('theme', 'dark')).not.toThrow();
    mock.mockRestore();
    safeSetItem('theme', 'dark');
    expect(safeGetItem('theme')).toBe('dark');
  });
  it('rejects malformed persisted Zustand data', () => {
    safeSetItem('invalid', JSON.stringify({ wrong: true }));
    expect(safeStorage.getItem('invalid')).toBeNull();
  });
});
