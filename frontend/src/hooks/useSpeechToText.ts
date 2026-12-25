import { useState, useCallback, useRef, useEffect } from 'react';
interface UseSpeechToTextOptions { onResult?: (transcript: string) => void; lang?: string }
interface RecognitionResult {
  isFinal: boolean;
  [index: number]: { transcript: string };
}
interface RecognitionEvent { resultIndex: number; results: ArrayLike<RecognitionResult> }
interface Recognizer {
  continuous: boolean; interimResults: boolean; lang: string;
  onstart: (() => void) | null; onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  start: () => void; stop: () => void; abort: () => void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognizer;
  webkitSpeechRecognition?: new () => Recognizer;
};
function constructor() {
  if (typeof window === 'undefined') return undefined;
  const browser = window as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}
export function useSpeechToText(options: UseSpeechToTextOptions = {}) {
  const { lang = 'en-US' } = options;
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<Recognizer | null>(null);
  const onResultRef = useRef(options.onResult);
  const desired = useRef(false);
  const running = useRef(false);
  const committed = useRef('');
  const finalIndex = useRef(-1);
  const restart = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { onResultRef.current = options.onResult; }, [options.onResult]);
  useEffect(() => {
    const SpeechRecognition = constructor();
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    recognition.continuous = !isIOS;
    recognition.interimResults = true;
    recognition.lang = lang;
    recognition.onstart = () => {
      if (!desired.current) {
        try { recognition.abort(); } catch { /* Already stopped. */ }
        return;
      }
      running.current = true; finalIndex.current = -1; setIsListening(true);
    };
    recognition.onend = () => {
      running.current = false; finalIndex.current = -1;
      if (desired.current && isIOS) {
        restart.current = setTimeout(() => {
          restart.current = null;
          if (!desired.current || recognitionRef.current !== recognition) return;
          try { recognition.start(); running.current = true; }
          catch { desired.current = false; setIsListening(false); }
        }, 250);
      } else {
        desired.current = false;
        setIsListening(false);
      }
      setTranscript(committed.current);
    };
    recognition.onerror = event => {
      desired.current = false; running.current = false; setIsListening(false);
      setTranscript(committed.current);
      setError(event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Microphone permission was denied. You can still type your answer.'
        : event.error === 'no-speech' ? 'No speech detected. Try again or type your answer.'
        : event.error === 'aborted' ? null
        : 'Speech recognition is unavailable. You can still type your answer.');
    };
    recognition.onresult = event => {
      if (!desired.current) return;
      let interim = '';
      const newFinal: string[] = [];
      for (let index = 0; index < event.results.length; index++) {
        const result = event.results[index];
        const text = result[0]?.transcript?.trim() ?? '';
        if (result.isFinal && index > finalIndex.current) {
          finalIndex.current = index;
          if (text) newFinal.push(text);
        } else if (!result.isFinal && text) interim += ` ${text}`;
      }
      if (newFinal.length) {
        const chunk = newFinal.join(' ');
        committed.current = [committed.current, chunk].filter(Boolean).join(' ');
        onResultRef.current?.(chunk);
      }
      setTranscript([committed.current, interim.trim()].filter(Boolean).join(' '));
    };
    return () => {
      desired.current = false; running.current = false;
      if (restart.current !== null) clearTimeout(restart.current);
      restart.current = null;
      recognition.onstart = null; recognition.onend = null; recognition.onerror = null; recognition.onresult = null;
      try { recognition.abort(); } catch { /* Already stopped. */ }
      recognitionRef.current = null;
    };
  }, [lang]);
  const startListening = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition || desired.current || running.current) return;
    desired.current = true; committed.current = ''; finalIndex.current = -1;
    setError(null); setTranscript('');
    try { recognition.start(); running.current = true; }
    catch {
      desired.current = false; running.current = false;
      setError('Could not start speech recognition. Please try again or type your answer.');
    }
  }, []);
  const stopListening = useCallback(() => {
    desired.current = false;
    if (restart.current !== null) clearTimeout(restart.current);
    restart.current = null;
    if (recognitionRef.current && running.current) {
      try { recognitionRef.current.abort(); } catch { /* Already stopped. */ }
    }
    running.current = false; setIsListening(false); setTranscript(committed.current);
  }, []);
  const resetTranscript = useCallback(() => {
    committed.current = ''; setTranscript('');
  }, []);
  return { isListening, transcript, startListening, stopListening, resetTranscript, isSupported: Boolean(constructor()), error };
}
