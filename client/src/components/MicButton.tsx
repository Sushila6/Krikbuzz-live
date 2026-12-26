import { useSpeechInput } from "../hooks/useVoice";

// A microphone button. Tap, speak your question, and the finished sentence is sent to `onFinal`.
export default function MicButton({
  onInterim,
  onFinal,
  disabled,
}: {
  onInterim: (t: string) => void;
  onFinal: (t: string) => void;
  disabled?: boolean;
}) {
  const { supported, listening, error, start, stop } = useSpeechInput(onInterim, onFinal);
  if (!supported) return null; // for example Firefox: typing still works
  return (
    <>
      <button
        type="button"
        className={listening ? "mic on" : "mic"}
        onClick={listening ? stop : start}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={listening ? "Stop listening" : "Ask by voice"}
        title={listening ? "Listening… tap to stop" : "Ask by voice"}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="12" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </button>
      <span className="sr-only" role="status">
        {listening ? "Listening" : ""}
      </span>
      {error && (
        <span className="voice-err" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
