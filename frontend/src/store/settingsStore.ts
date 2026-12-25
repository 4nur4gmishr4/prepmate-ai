import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeStorage } from '../utils/safeStorage';
export type ThemeMode = 'light' | 'dark' | 'system';
type Difficulty = 'beginner' | 'intermediate' | 'advanced';
interface SettingsState {
  difficulty: Difficulty; targetRoles: string[]; strictTiming: boolean; audioFeedback: boolean; theme: ThemeMode;
  setDifficulty: (difficulty: Difficulty) => void;
  addRole: (role: string) => void;
  removeRole: (role: string) => void;
  toggleStrictTiming: () => void;
  toggleAudioFeedback: () => void;
  setTheme: (theme: ThemeMode) => void;
  resetAccount: () => void;
}
const preferences = { difficulty: 'intermediate' as Difficulty, strictTiming: true, audioFeedback: false, targetRoles: [] as string[] };
function validTheme(theme: unknown): ThemeMode { return theme === 'dark' || theme === 'light' ? theme : 'system'; }
function applyTheme(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const dark = theme === 'dark' || (theme === 'system' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}
export const useSettingsStore = create<SettingsState>()(persist(
  set => ({
    ...preferences, theme: 'system',
    setDifficulty: difficulty => set({ difficulty }),
    addRole: role => set(state => ({ targetRoles: [...new Set([...state.targetRoles, role.trim()].filter(Boolean))].slice(0, 20) })),
    removeRole: role => set(state => ({ targetRoles: state.targetRoles.filter(r => r !== role) })),
    toggleStrictTiming: () => set(state => ({ strictTiming: !state.strictTiming })),
    toggleAudioFeedback: () => set(state => ({ audioFeedback: !state.audioFeedback })),
    setTheme: theme => { applyTheme(theme); set({ theme }); },
    resetAccount: () => set(preferences),
  }),
  {
    name: 'roundcraft-settings', storage: safeStorage,
    // Only device-wide appearance persists. Other settings must not bleed across accounts.
    partialize: state => ({ theme: state.theme }),
    merge: (persisted, current) => ({ ...current, theme: validTheme((persisted as { theme?: unknown } | null)?.theme) }),
    onRehydrateStorage: () => state => { if (state) applyTheme(state.theme); },
  }
));
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (useSettingsStore.getState().theme === 'system') applyTheme('system');
  });
}
