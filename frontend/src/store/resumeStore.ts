import { create } from 'zustand';
import { resumeAPI, apiErrorMessage } from '../api/client';
import { getSessionGeneration, getSessionIdentity } from '../lib/session';
import type { ResumeAnalysis, MatchAnalysis, ResumeMetadata } from '../types';

export type { ResumeAnalysis, MatchAnalysis };
interface ParsedResume {
  skills: string[];
  experience: { title: string; company: string; duration: string }[];
}
const initial = {
  id: null as string | null,
  file: null as { name: string; size: number } | null,
  parsedData: null as ParsedResume | null,
  analysis: null as ResumeAnalysis | null,
  matchAnalysis: null as MatchAnalysis | null,
  isUploading: false, isParsing: false, isAnalyzing: false, isMatching: false,
  loading: false, error: null as string | null,
};
interface ResumeState {
  id: string | null; file: { name: string; size: number } | null; parsedData: ParsedResume | null;
  analysis: ResumeAnalysis | null; matchAnalysis: MatchAnalysis | null;
  isUploading: boolean; isParsing: boolean; isAnalyzing: boolean; isMatching: boolean;
  loading: boolean; error: string | null;
  setResumeId: (id: string | null) => void;
  setFile: (file: { name: string; size: number } | null) => void;
  setParsedData: (data: ParsedResume | null) => void;
  setAnalysis: (analysis: ResumeAnalysis | null) => void;
  setMatchAnalysis: (analysis: MatchAnalysis | null) => void;
  setUploading: (value: boolean) => void;
  setParsing: (value: boolean) => void;
  setAnalyzing: (value: boolean) => void;
  setMatching: (value: boolean) => void;
  clearResume: () => void;
  clearAccount: () => void;
  applyUpload: (metadata: ResumeMetadata, exactSize?: number) => void;
  loadLatest: () => Promise<ResumeMetadata | null>;
  deleteResume: (id?: string) => Promise<void>;
}
function byteEstimate(metadata: ResumeMetadata): number {
  if (metadata.fileSizeBytes !== undefined) return metadata.fileSizeBytes;
  const parts = metadata.fileSize.trim().match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)?$/i);
  if (!parts) return 0;
  const units = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };
  return Math.round(Number(parts[1]) * units[(parts[2]?.toUpperCase() || 'B') as keyof typeof units]);
}
let revision = 0;
export const useResumeStore = create<ResumeState>((set, get) => ({
  ...initial,
  setResumeId: id => set({ id }),
  setFile: file => set({ file }),
  setParsedData: parsedData => set({ parsedData }),
  setAnalysis: analysis => set({ analysis }),
  setMatchAnalysis: matchAnalysis => set({ matchAnalysis }),
  setUploading: isUploading => set({ isUploading }),
  setParsing: isParsing => set({ isParsing }),
  setAnalyzing: isAnalyzing => set({ isAnalyzing }),
  setMatching: isMatching => set({ isMatching }),
  clearResume: () => { revision += 1; set(initial); },
  clearAccount: () => { revision += 1; set(initial); },
  applyUpload: (metadata, exactSize) => {
    revision += 1;
    set({ id: metadata.id, file: { name: metadata.fileName, size: exactSize ?? byteEstimate(metadata) },
      parsedData: { skills: metadata.skills, experience: [] }, analysis: metadata.analysis ?? null,
      matchAnalysis: null, loading: false, error: null });
  },
  loadLatest: async () => {
    if (!getSessionIdentity()) return null;
    const epoch = getSessionGeneration();
    const current = ++revision;
    set({ loading: true, error: null });
    try {
      const { data } = await resumeAPI.latest();
      if (epoch !== getSessionGeneration() || current !== revision) return null;
      if (data) get().applyUpload(data);
      else set(initial);
      return data;
    } catch (error) {
      if (epoch === getSessionGeneration() && current === revision) set({ loading: false, error: apiErrorMessage(error) });
      throw error;
    }
  },
  deleteResume: async requestedId => {
    const id = requestedId ?? get().id;
    if (!id) return;
    const epoch = getSessionGeneration();
    const current = ++revision;
    set({ loading: true, error: null });
    try {
      await resumeAPI.delete(id);
      if (epoch === getSessionGeneration() && current === revision) {
        if (get().id === id) set(initial);
        else set({ loading: false });
      }
    } catch (error) {
      if (epoch === getSessionGeneration() && current === revision) set({ loading: false, error: apiErrorMessage(error) });
      throw error;
    }
  },
}));
