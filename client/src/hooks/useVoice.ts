import { useCallback, useEffect, useRef, useState } from "react";

// Voice for "Ask the match", using the browser's own speech tools (nothing is installed or paid for).
//  - Speech to text: Chrome, Edge and Safari have it. Firefox does not, so the mic button is hidden there.
//  - Text to speech: read the answer aloud with speechSynthesis.
// The browser may send the audio to its own speech service (Chrome uses Google's). Our server only ever
// receives the question as text, the same as when you type it.

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERROR_TEXT: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in the browser's address bar and try again.",
  "service-not-allowed": "The microphone is blocked. Allow it in the browser's address bar and try again.",
  "no-speech": "I did not hear anything. Tap the mic and try again.",
  "audio-capture": "No microphone was found.",
  network: "Voice needs an internet connection.",
};

/** Speech to text. `onInterim` gets the words while you speak, `onFinal` gets the finished sentence. */
export function useSpeechInput(onInterim: (t: string) => void, onFinal: (t: string) => void) {
  const supported = recognitionCtor() !== null;
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const cbs = useRef({ onInterim, onFinal });
  cbs.current = { onInterim, onFinal };

  const stop = useCallback(() => recRef.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || recRef.current) return;
    setError(null);
    const rec = new Ctor();
    rec.lang = navigator.language?.startsWith("en") ? navigator.language : "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const piece = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += piece;
        else interim += piece;
      }
      if (interim) cbs.current.onInterim((finalText + interim).trim());
    };
    rec.onerror = (e) => {
      if (e.error !== "aborted") setError(ERROR_TEXT[e.error] ?? "Voice input failed. You can type your question instead.");
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      const t = finalText.trim();
      if (t) cbs.current.onFinal(t);
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      recRef.current = null;
      setError("Could not start the microphone.");
    }
  }, []);

  useEffect(() => () => recRef.current?.abort(), []);

  return { supported, listening, error, start, stop };
}

const KEY = "krikbuzz.readAloud";

/** Text to speech for the answers, with an on/off switch that is remembered. */
export function useReadAloud() {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });

  const toggle = useCallback(() => {
    setEnabled((on) => {
      const next = !on;
      try {
        localStorage.setItem(KEY, next ? "1" : "0");
      } catch {
        /* private mode: the setting just is not remembered */
      }
      if (!next && "speechSynthesis" in window) window.speechSynthesis.cancel();
      return next;
    });
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!supported || !enabled) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = navigator.language?.startsWith("en") ? navigator.language : "en-IN";
      u.rate = 1;
      window.speechSynthesis.speak(u);
    },
    [supported, enabled]
  );

  const stopSpeaking = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);

  useEffect(() => () => {
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);

  return { supported, enabled, toggle, speak, stopSpeaking };
}
