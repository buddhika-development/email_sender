"use client";

import { useEffect, useState } from "react";

import { Icon } from "@/components/icon";
import { ghostButton, primaryButton } from "@/components/ui";
import type { ActiveVoice } from "@/lib/use-voice";
import type { VoiceProblem } from "@/lib/voice";

export function MicButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-accent enabled:hover:brightness-95 disabled:opacity-45"
    >
      <Icon name="mic" />
    </button>
  );
}

const STATUS = {
  asking: "Allow the microphone in the browser message to speak your email.",
  connecting: "Connecting… wait before you speak",
  finishing: "Writing down your last words…",
};

/** Takes the place of a box while the user speaks into it. */
export function ListeningPanel<Target>({
  voice,
  onDone,
  onCancel,
}: {
  voice: ActiveVoice<Target>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const listening = voice.phase === "listening";
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!listening) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [listening]);

  const seconds = listening ? Math.max(0, Math.floor((now - voice.startedAt) / 1000)) : 0;
  const left = voice.maxSeconds - seconds;
  // the newest words may still change, so they are shown fainter
  const settled =
    voice.latest && voice.text.endsWith(voice.latest)
      ? voice.text.slice(0, -voice.latest.length)
      : voice.text;

  return (
    <div
      role="group"
      aria-label="Voice typing"
      onKeyDown={(event) => event.key === "Escape" && onCancel()}
      className="flex w-full min-w-0 flex-col gap-2 rounded-lg border border-accent bg-surface p-3"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {listening ? (
          <>
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-danger" />
            <span role="status" className="text-[13px] font-medium">
              Listening
            </span>
            <span className="text-xs text-muted tabular-nums">
              {clock(seconds)} / {clock(voice.maxSeconds)}
            </span>
            <span aria-hidden="true" className="flex h-4 items-center gap-0.5">
              {voice.levels.map((level, index) => (
                <span
                  key={index}
                  className="w-0.5 rounded-full bg-accent"
                  style={{ height: `${20 + level * 80}%` }}
                />
              ))}
            </span>
          </>
        ) : (
          <p role="status" className="min-w-0 text-[13px] text-muted">
            {STATUS[voice.phase as keyof typeof STATUS]}
          </p>
        )}
        <div className="ml-auto flex gap-1">
          <button type="button" onClick={onCancel} className={ghostButton}>
            Cancel
          </button>
          {/* focused, so Enter finishes the recording */}
          <button type="button" autoFocus onClick={onDone} disabled={!listening} className={primaryButton}>
            <Icon name="check" />
            Done
          </button>
        </div>
      </div>
      {voice.text && (
        <p aria-live="polite" className="max-h-40 overflow-y-auto text-sm leading-6 break-words">
          {settled}
          {settled !== voice.text && <span className="text-muted">{voice.latest}</span>}
        </p>
      )}
      {listening && left <= 10 && (
        <p role="alert" className="text-xs text-warning">
          {Math.max(0, left)} seconds left. What you said so far will be kept.
        </p>
      )}
    </div>
  );
}

/** Why voice stopped or could not start. Typing keeps working either way. */
export function VoiceNotice({ problem, onRetry }: { problem: VoiceProblem; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] ${
        problem.limit ? "text-muted" : "text-danger"
      }`}
    >
      <p className="flex min-w-0 items-start gap-1.5">
        <Icon name="alert" className="mt-0.5 size-3.5" />
        {problem.message}
      </p>
      {problem.retry && (
        <button type="button" onClick={onRetry} className="font-medium text-accent underline">
          Try again
        </button>
      )}
    </div>
  );
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
