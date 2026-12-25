import { create } from 'zustand';
import { safeId } from '../utils/safeId';
export type ToastType = 'success' | 'error' | 'info' | 'neural';
interface Toast { id: string; message: string; type: ToastType; }
interface UIState {
  toasts: Toast[];
  addToast: (message: string, type?: ToastType) => void;
  removeToast: (id: string) => void;
  clearToasts: () => void;
}
const timers = new Map<string, ReturnType<typeof setTimeout>>();
export const useUIStore = create<UIState>((set, get) => ({
  toasts: [],
  addToast: (message, type = 'info') => {
    const id = safeId();
    const existing = get().toasts;
    if (existing.length >= 5) get().removeToast(existing[0].id);
    set(state => ({ toasts: [...state.toasts, { id, message, type }] }));
    timers.set(id, setTimeout(() => get().removeToast(id), 5000));
  },
  removeToast: id => {
    clearTimeout(timers.get(id)); timers.delete(id);
    set(state => ({ toasts: state.toasts.filter(t => t.id !== id) }));
  },
  clearToasts: () => {
    timers.forEach(timer => clearTimeout(timer)); timers.clear();
    set({ toasts: [] });
  },
}));
