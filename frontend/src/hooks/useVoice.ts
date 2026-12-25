import { useState, useCallback, useRef, useEffect } from 'react';

interface UseVoiceOptions {
  rate?: number;
  pitch?: number;
  volume?: number;
  voiceName?: string;
  initialEnabled?: boolean;
}

function synthesizer(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'
    ? window.speechSynthesis ?? null : null;
}

export function useVoice(options: UseVoiceOptions = {}) {
  const { rate = 1, pitch = 1, volume = 0.9, voiceName, initialEnabled = true } = options;
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isEnabled, setEnabled] = useState(initialEnabled);
  const enabledRef = useRef(initialEnabled);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepAlive = useRef<ReturnType<typeof setInterval> | null>(null);
  const generation = useRef(0);

  const clearTimers = useCallback(() => {
    if (pending.current !== null) clearTimeout(pending.current);
    if (keepAlive.current !== null) clearInterval(keepAlive.current);
    pending.current = null; keepAlive.current = null;
  }, []);

  const cancel = useCallback(() => {
    generation.current += 1;
    clearTimers();
    if (utteranceRef.current) {
      utteranceRef.current.onstart = null;
      utteranceRef.current.onend = null;
      utteranceRef.current.onerror = null;
      try { synthesizer()?.cancel(); } catch { /* Browser may not provide speech. */ }
      utteranceRef.current = null;
    }
  }, [clearTimers]);

  const stop = useCallback(() => {
    cancel(); setIsSpeaking(false);
  }, [cancel]);

  const setIsEnabled = useCallback((value: boolean) => {
    enabledRef.current = value; setEnabled(value);
    if (!value) stop();
  }, [stop]);

  useEffect(() => {
    const speech = synthesizer();
    if (!speech) return;
    const load = () => { try { setVoices(speech.getVoices()); } catch { /* Voice list is optional. */ } };
    load();
    speech.addEventListener?.('voiceschanged', load);
    return () => {
      speech.removeEventListener?.('voiceschanged', load);
      cancel();
    };
  }, [cancel]);

  const speak = useCallback((text: string) => {
    const speech = synthesizer();
    if (!speech || !enabledRef.current || !text.trim()) return;
    stop();
    setError(null);
    const id = generation.current;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = Math.min(10, Math.max(0.1, rate));
    utterance.pitch = Math.min(2, Math.max(0, pitch));
    utterance.volume = Math.min(1, Math.max(0, volume));
    const voice = (voiceName ? voices.find(v => v.name.includes(voiceName)) : null)
      ?? voices.find(v => v.lang.startsWith('en') && v.localService)
      ?? voices.find(v => v.lang.startsWith('en')) ?? voices[0];
    if (voice) utterance.voice = voice;
    const finish = () => {
      if (generation.current !== id) return;
      clearTimers(); utteranceRef.current = null; setIsSpeaking(false);
    };
    utterance.onstart = () => { if (generation.current === id) setIsSpeaking(true); };
    utterance.onend = finish;
    utterance.onerror = () => {
      if (generation.current === id) setError('Speech playback is unavailable. You can read the question instead.');
      finish();
    };
    utteranceRef.current = utterance;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const start = () => {
      pending.current = null;
      if (generation.current !== id || !enabledRef.current) return;
      try {
        speech.speak(utterance);
        if (isIOS) {
          keepAlive.current = setInterval(() => {
            if (generation.current !== id) { clearTimers(); return; }
            if (speech.speaking && speech.paused) speech.resume();
          }, 10000);
        }
      } catch {
        setError('Speech playback is unavailable. You can read the question instead.');
        finish();
      }
    };
    if (isIOS) pending.current = setTimeout(start, 100);
    else start();
  }, [rate, pitch, volume, voiceName, voices, stop, clearTimers]);

  const toggle = useCallback(() => setIsEnabled(!enabledRef.current), [setIsEnabled]);
  return { speak, stop, toggle, isSpeaking, isEnabled, setIsEnabled, isSupported: synthesizer() !== null, error };
}
