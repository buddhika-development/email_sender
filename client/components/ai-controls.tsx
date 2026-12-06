"use client";

/** The parts of the AI writing box that replies and new emails share. */

import Link from "next/link";

import { Icon } from "@/components/icon";
import { Alert, primaryButton, secondaryButton } from "@/components/ui";
import { ListeningPanel, MicButton, VoiceNotice } from "@/components/voice";
import type { AiProvider, AiSettings, Tone } from "@/lib/api";
import type { useVoice } from "@/lib/use-voice";

export type Mode = "manual" | "ai";

/** The two boxes voice can write into. */
export type VoiceTarget = "request" | "message";

type Voice = ReturnType<typeof useVoice<VoiceTarget>>;

const TONES: { value: Tone; label: string }[] = [
  { value: "professional", label: "Professional" },
  { value: "friendly", label: "Friendly" },
  { value: "short", label: "Short" },
];

export function ModeSwitch({
  mode,
  onChange,
  disabled,
}: {
  mode: Mode;
  onChange: (mode: Mode) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label="How to write" className="flex gap-0.5 rounded-[10px] bg-subtle p-1">
      {(["manual", "ai"] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={mode === option}
          disabled={disabled}
          onClick={() => onChange(option)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium ${
            mode === option ? "bg-surface shadow-sm" : "text-muted"
          }`}
        >
          <Icon
            name={option === "manual" ? "pencil" : "sparkles"}
            className={`size-3.5 ${mode === option ? "text-accent" : ""}`}
          />
          {option === "manual" ? "Write myself" : "Generate with AI"}
        </button>
      ))}
    </div>
  );
}

/** What to tell the AI, typed or spoken, with the button that asks it. */
export function RequestBox({
  value,
  onChange,
  placeholder,
  action,
  canWrite,
  generating,
  onWrite,
  onStop,
  voice,
  mic,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** the label of the button */
  action: string;
  canWrite: boolean;
  generating: boolean;
  onWrite: () => void;
  onStop: () => void;
  voice: Voice;
  /** whether voice can be offered */
  mic: boolean;
  disabled?: boolean;
}) {
  const listening = voice.active?.target === "request" ? voice.active : null;

  return (
    <>
      {listening ? (
        <ListeningPanel voice={listening} onDone={voice.done} onCancel={voice.cancel} />
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="flex min-w-0 items-start gap-2 rounded-lg border border-line-strong bg-surface pr-1 pl-3 focus-within:border-accent sm:flex-1">
            <Icon name="sparkles" className="mt-3 size-4 text-accent" />
            <textarea
              value={value}
              onChange={(event) => onChange(event.target.value)}
              rows={1}
              maxLength={2000}
              disabled={generating}
              aria-label="Instructions for the AI"
              placeholder={placeholder}
              className="field-sizing-content max-h-32 min-h-10 min-w-0 flex-1 resize-none bg-transparent py-2 text-sm leading-5.5 outline-none"
            />
            {mic && (
              <span className="mt-1">
                <MicButton
                  label="Speak your request"
                  onClick={() => voice.start("request")}
                  disabled={generating || disabled || voice.active !== null}
                />
              </span>
            )}
          </div>
          {generating ? (
            <button type="button" onClick={onStop} className={secondaryButton}>
              <Icon name="stop" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={onWrite}
              disabled={disabled || !canWrite || voice.active !== null}
              className={primaryButton}
            >
              <Icon name="sparkles" />
              {action}
            </button>
          )}
        </div>
      )}
      {voice.problem?.target === "request" && (
        <VoiceNotice problem={voice.problem} onRetry={() => voice.start("request")} />
      )}
    </>
  );
}

export function ToneChips({
  tone,
  onChange,
  disabled,
}: {
  tone: Tone;
  onChange: (tone: Tone) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label="Tone" className="flex flex-wrap items-center gap-2">
      <span aria-hidden="true" className="text-[13px] font-medium text-muted">
        Tone
      </span>
      {TONES.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={tone === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={`rounded-full border px-3 py-1 text-[13px] font-medium disabled:opacity-60 ${
            tone === option.value
              ? "border-primary bg-primary text-white"
              : "border-line-strong bg-surface"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Says why the AI cannot be used, if it cannot. */
export function ProviderProblem({
  settings,
  provider,
  failed,
  reload,
}: {
  settings: AiSettings | null;
  provider: AiProvider | undefined;
  failed: boolean;
  reload: () => void;
}) {
  if (settings && !provider) {
    return (
      <>
        <Alert>
          {settings.providers.length
            ? "The AI service you chose is not available. Choose another one in Settings."
            : "AI writing is not set up on the server."}
        </Alert>
        {settings.providers.length > 0 && (
          <Link href="/settings" className={`${secondaryButton} self-start hover:bg-subtle`}>
            Open Settings
          </Link>
        )}
      </>
    );
  }
  if (!settings && failed) {
    return (
      <>
        <Alert>Could not load the AI services.</Alert>
        <button type="button" onClick={reload} className={`${secondaryButton} self-start`}>
          Try again
        </button>
      </>
    );
  }
  return null;
}
