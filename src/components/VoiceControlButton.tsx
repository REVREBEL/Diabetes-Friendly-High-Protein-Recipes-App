import React, { useRef, useState } from 'react';
import { Check, Mic, X } from 'lucide-react';

interface VoiceControlButtonProps {
  label?: string;
  placeholder?: string;
  suggestedCommands?: string[];
  onConfirmTranscript: (transcript: string) => void;
  compact?: boolean;
}

/**
 * Push-to-Talk Hold-to-Speak Voice Control per AI_STUDIO_RULES.md:
 * Always uses hold-to-speak with explicit visual transcript confirmation
 * before executing—never continuous open-mic listening.
 */
export const VoiceControlButton: React.FC<VoiceControlButtonProps> = ({
  label = 'Hold to Speak',
  placeholder = 'Type or edit transcript before confirming...',
  suggestedCommands = [],
  onConfirmTranscript,
  compact = false,
}) => {
  const [listening, setListening] = useState(false);
  const [pendingTranscript, setPendingTranscript] = useState<string | null>(null);
  const [supportedHint, setSupportedHint] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const startHold = () => {
    setListening(true);
    setSupportedHint(null);
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (typeof SpeechRec === 'function') {
      try {
        const rec = new (SpeechRec as new () => {
          lang: string;
          interimResults: boolean;
          onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          onend: () => void;
          start: () => void;
          stop: () => void;
        })();
        rec.lang = 'en-US';
        rec.interimResults = false;
        rec.onresult = (ev) => {
          const text = ev.results?.[0]?.[0]?.transcript ?? '';
          if (text) setPendingTranscript(text);
        };
        rec.onerror = () => {
          setSupportedHint('Microphone unavailable — enter or pick a phrase below.');
          setPendingTranscript((prev) => prev ?? '');
        };
        rec.onend = () => {
          setListening(false);
        };
        recognitionRef.current = rec;
        rec.start();
        return;
      } catch {
        // Fallback to manual transcript confirmation prompt
      }
    }
    setSupportedHint('Voice preview mode — confirm or edit the command below.');
  };

  const endHold = () => {
    setListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setPendingTranscript((prev) => (prev === null ? '' : prev));
  };

  const confirm = () => {
    const cleaned = (pendingTranscript ?? '').trim();
    if (cleaned) {
      onConfirmTranscript(cleaned);
    }
    setPendingTranscript(null);
    setSupportedHint(null);
  };

  const cancel = () => {
    setPendingTranscript(null);
    setSupportedHint(null);
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerLeave={() => {
          if (listening) endHold();
        }}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            startHold();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            endHold();
          }
        }}
        className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors select-none ${
          listening
            ? 'border-[#0072B2] bg-[#0072B2] text-white'
            : 'border-[#0072B2]/45 bg-[#0072B2]/8 text-[#005485] hover:bg-[#0072B2]/15'
        } ${compact ? '' : 'w-full'}`}
        aria-pressed={listening}
      >
        <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{listening ? 'Listening… release to review' : label}</span>
      </button>

      {pendingTranscript !== null && (
        <div className="rounded-lg border border-[#0072B2]/40 bg-white p-3 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#005485]">
            Confirm voice transcript before running
          </p>
          {supportedHint && (
            <p className="mt-1 text-xs text-[#4B5563]">{supportedHint}</p>
          )}
          <input
            type="text"
            value={pendingTranscript}
            onChange={(e) => setPendingTranscript(e.target.value)}
            placeholder={placeholder}
            className="mt-2 min-h-[44px] w-full rounded-md border border-[#D1D5DB] px-3 text-sm text-[#111827]"
            autoFocus
          />
          {suggestedCommands.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestedCommands.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => setPendingTranscript(cmd)}
                  className="min-h-[36px] rounded border border-[#D1D5DB] bg-[#F7F8FA] px-2.5 text-xs font-medium text-[#374151] hover:bg-[#ECEFF3]"
                >
                  {cmd}
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={cancel}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#374151] hover:bg-[#F3F4F6]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={!pendingTranscript.trim()}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-md bg-[#0072B2] px-4 text-sm font-semibold text-white hover:bg-[#005485] disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              Confirm
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
