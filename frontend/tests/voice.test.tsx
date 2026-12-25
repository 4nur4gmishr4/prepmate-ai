// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useVoice } from '../src/hooks/useVoice';
import { useSpeechToText } from '../src/hooks/useSpeechToText';

let root: Root;
let host: HTMLDivElement;
let voice: ReturnType<typeof useVoice>;
let recognitionHook: ReturnType<typeof useSpeechToText>;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks();
});
describe('speech lifecycle', () => {
  it('cancels delayed iOS speech and detaches voice listeners on unmount', () => {
    vi.useFakeTimers();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone fixture');
    const speak = vi.fn();
    const add = vi.fn(), remove = vi.fn(), cancel = vi.fn();
    class Utterance { onstart = null; onend = null; onerror = null; }
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('speechSynthesis', { getVoices: () => [], speak, addEventListener: add, removeEventListener: remove, cancel });
    function Probe() { voice = useVoice(); return null; }
    act(() => root.render(<Probe />));
    act(() => voice.speak('Fixture question'));
    act(() => root.render(null));
    act(() => vi.advanceTimersByTime(1200));
    expect(speak).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
    expect(add.mock.calls[0]?.[0]).toBe('voiceschanged');
    expect(remove.mock.calls[0]?.[1]).toBe(add.mock.calls[0]?.[1]);
  });

  it('keeps finalized speech chunks exactly once and cancels recognition safely', () => {
    const received = vi.fn();
    let instance: any;
    class Recognition {
      continuous = false; lang = ''; interimResults = false;
      onstart: any = null; onend: any = null; onerror: any = null; onresult: any = null;
      start = vi.fn(() => this.onstart?.());
      abort = vi.fn(); stop = vi.fn();
      constructor() { instance = this; }
    }
    vi.stubGlobal('SpeechRecognition', Recognition);
    function Probe() { recognitionHook = useSpeechToText({ onResult: received }); return null; }
    act(() => root.render(<Probe />));
    act(() => recognitionHook.startListening());
    const one = { isFinal: true, 0: { transcript: 'first' } };
    const two = { isFinal: true, 0: { transcript: 'second' } };
    act(() => instance.onresult({ resultIndex: 0, results: [one] }));
    act(() => instance.onresult({ resultIndex: 1, results: [one, two] }));
    expect(received.mock.calls).toEqual([['first'], ['second']]);
    expect(recognitionHook.transcript).toBe('first second');
    act(() => recognitionHook.stopListening());
    expect(instance.abort).toHaveBeenCalled();
    expect(recognitionHook.isListening).toBe(false);
    act(() => root.render(null));
    expect(instance.onresult).toBeNull();
  });
});
