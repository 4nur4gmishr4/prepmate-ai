import { create } from 'zustand';
import type { AnalyticsData } from '../types';
interface AnalyticsState {
  data: AnalyticsData | null; isLoading: boolean; error: string | null;
  setData: (data: AnalyticsData) => void;
  setLoading: (value: boolean) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}
export const useAnalyticsStore = create<AnalyticsState>(set => ({
  data: null, isLoading: false, error: null,
  setData: data => set({ data, error: null }),
  setLoading: isLoading => set({ isLoading }),
  setError: error => set({ error }),
  reset: () => set({ data: null, error: null, isLoading: false }),
}));
