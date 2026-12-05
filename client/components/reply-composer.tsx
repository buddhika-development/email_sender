"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icon";
import { SendDialog } from "@/components/send-dialog";
import { Alert, ghostButton, primaryButton, secondaryButton } from "@/components/ui";
import { ApiError, sendReply, streamDraft, type Message, type Tone } from "@/lib/api";
import { senderName } from "@/lib/format";
import { useMail } from "@/lib/mail-context";
import { useAiSettings } from "@/lib/use-ai-settings";

export type Mode = "manual" | "ai";

const MAX_DRAFT = 20000;
const TONES: { value: Tone; label: string }[] = [
  { value: "professional", label: "Professional" },
  { value: "friendly", label: "Friendly" },
  { value: "short", label: "Short" },
];

/** The reply box. Both modes edit the same draft; only the confirmed Send sends it. */
export function ReplyComposer({
  threadId,
  subject,
  message,
  userEmail,
  mode,
  onModeChange,
  fullScreen,
  onClose,
  onEdit,
  onSent,
}: {
  threadId: string;
  subject: string;
  message: Message;
  userEmail: string;
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  /** phones only: whether the reply screen is open */
  fullScreen: boolean;
  onClose: () => void;
  onEdit: () => void;
  onSent: () => void;
}) {
  const router = useRouter();
  const { drafts } = useMail();
  const [saved] = useState(() => drafts.get(threadId));
  const [draft, setDraft] = useState(saved?.draft ?? "");
  const [instructions, setInstructions] = useState(saved?.instructions ?? "");
  const [tone, setTone] = useState<Tone>(saved?.tone ?? "professional");
  const [previousDraft, setPreviousDraft] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  // the message the user is being asked to confirm; changing the target cancels it
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  // stop the AI if the user leaves the page
  useEffect(() => () => abort.current?.abort(), []);

  const ai = mode === "ai";
  const { settings, provider, failed, reload } = useAiSettings(ai);
  const confirming = confirmingId === message.id;
  const busy = generating || sending;

  // kept so that visiting Settings does not lose the reply
  useEffect(() => {
    drafts.set(threadId, { draft, instructions, tone, mode });
  }, [drafts, threadId, draft, instructions, tone, mode]);

  function showError(cause: unknown, fallback: string) {
    if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
    else setError(cause instanceof ApiError ? cause.message : fallback);
  }

  async function generate() {
    if (!provider) return;
    const before = draft;
    const controller = new AbortController();
    abort.current = controller;
    setGenerating(true);
    setError(null);
    setConfirmingId(null);
    onEdit();

    let written = "";
    try {
      await streamDraft(
        threadId,
        { message_id: message.id, instructions, tone, draft: before, provider: provider.id },
        (piece) => {
          written += piece;
          setDraft(written);
        },
        controller.signal,
      );
      setInstructions("");
    } catch (cause) {
      if (!controller.signal.aborted) {
        showError(cause, "Could not write the reply.");
        // the service may have stopped being available
        reload();
      }
    } finally {
      // the old text can be brought back if the new text replaced it
      if (written) setPreviousDraft(before);
      setGenerating(false);
    }
  }

  async function send() {
    setSending(true);
    setError(null);
    try {
      await sendReply(threadId, message.id, draft);
      setDraft("");
      setInstructions("");
      setPreviousDraft(null);
      onSent();
    } catch (cause) {
      showError(cause, "Could not confirm the send. Check your Sent folder before trying again.");
    } finally {
      setSending(false);
      setConfirmingId(null);
    }
  }

  return (
    <section
      aria-label="Write a reply"
      className={
        fullScreen
          ? "flex flex-col gap-2 max-md:fixed max-md:inset-0 max-md:z-20 max-md:gap-0 max-md:bg-surface"
          : "flex flex-col gap-2 max-md:hidden"
      }
    >
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-3 md:hidden">
        <button
          type="button"
          onClick={onClose}
          disabled={sending}
          aria-label="Back to the email"
          className="rounded-lg p-1.5"
        >
          <Icon name="back" className="size-5.5" />
        </button>
        <p className="min-w-0 truncate text-[15px] font-semibold">
          Reply to {senderName(message.reply_to) || "(no address)"}
        </p>
      </div>

      <div
        className={`flex min-h-0 flex-col overflow-hidden bg-surface max-md:flex-1 max-md:overflow-y-auto md:rounded-xl md:border md:shadow-lg md:shadow-black/5 ${
          ai ? "md:border-accent" : "md:border-line"
        }`}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <p className="flex min-w-0 items-center gap-2 text-[13px]">
            <span className="shrink-0 text-muted">Replying to</span>
            <span className="min-w-0 truncate rounded-full bg-subtle px-2.5 py-1 font-medium">
              {message.reply_to || "(no address)"}
            </span>
          </p>
          <div role="group" aria-label="How to write" className="flex gap-0.5 rounded-[10px] bg-subtle p-1">
            {(["manual", "ai"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => onModeChange(option)}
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
        </div>

        {ai && (
          <div className="flex shrink-0 flex-col gap-2.5 bg-primary-soft p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <textarea
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                rows={1}
                maxLength={2000}
                disabled={generating}
                aria-label="Instructions for the AI"
                placeholder={
                  draft
                    ? "What should change? For example: make it shorter"
                    : "What should the reply say? For example: accept and suggest Tuesday"
                }
                className="field-sizing-content max-h-32 min-h-10 min-w-0 resize-none rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-5.5 sm:flex-1"
              />
              {generating ? (
                <button type="button" onClick={() => abort.current?.abort()} className={secondaryButton}>
                  <Icon name="stop" />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={generate}
                  disabled={sending || !provider || !instructions.trim()}
                  className={primaryButton}
                >
                  <Icon name="sparkles" />
                  {draft ? "Update draft" : "Generate"}
                </button>
              )}
            </div>
            <div role="group" aria-label="Tone" className="flex flex-wrap items-center gap-2">
              <span aria-hidden="true" className="text-[13px] font-medium text-muted">
                Tone
              </span>
              {TONES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={tone === option.value}
                  disabled={generating}
                  onClick={() => setTone(option.value)}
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
            {settings && !provider && (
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
            )}
            {!settings && failed && (
              <>
                <Alert>Could not load the AI services.</Alert>
                <button type="button" onClick={reload} className={`${secondaryButton} self-start`}>
                  Try again
                </button>
              </>
            )}
          </div>
        )}

        <textarea
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setConfirmingId(null);
            onEdit();
          }}
          rows={9}
          maxLength={MAX_DRAFT}
          readOnly={busy}
          aria-label="Your reply"
          placeholder={generating ? "Writing…" : "Write your reply"}
          className="block min-h-48 w-full flex-1 resize-y bg-transparent p-4 text-sm leading-6 -outline-offset-2 max-md:resize-none"
        />

        {error && (
          <div className="shrink-0 px-4 pb-3">
            <Alert>{error}</Alert>
          </div>
        )}

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {generating ? (
              <p role="status" className="text-[13px] font-medium text-accent">
                Writing your draft…
              </p>
            ) : ai && previousDraft !== null ? (
              <>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    setDraft(previousDraft);
                    setPreviousDraft(null);
                    setConfirmingId(null);
                  }}
                  className={ghostButton}
                >
                  <Icon name="undo" />
                  Undo AI change
                </button>
                {!error && (
                  <p role="status" className="text-[13px] text-muted">
                    Check the draft before sending.
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-muted">
                {draft.length.toLocaleString("en-US")} / {MAX_DRAFT.toLocaleString("en-US")} characters
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setConfirmingId(message.id)}
            disabled={busy || !draft.trim() || !message.reply_to}
            className={`${primaryButton} ml-auto`}
          >
            <Icon name="send" />
            Send
          </button>
        </div>
      </div>

      {ai && (provider || (settings && settings.providers.length > 0)) && (
        <p className="flex shrink-0 items-start gap-1.5 text-xs text-muted max-md:px-4 max-md:pb-3">
          <Icon name="shield" className="mt-0.5 size-3.5" />
          {provider ? (
            <span>
              This conversation is sent to {provider.label} to write the draft. Nothing is sent by email
              until you confirm it.{" "}
              <Link href="/settings" className="text-accent underline">
                Change in Settings
              </Link>
            </span>
          ) : (
            <span>Nothing is sent to an AI service until you choose one.</span>
          )}
        </p>
      )}

      {confirming && (
        <SendDialog
          recipient={message.reply_to}
          subject={/^re:/i.test(subject) ? subject : `Re: ${subject}`}
          from={userEmail}
          sending={sending}
          onCancel={() => setConfirmingId(null)}
          onConfirm={send}
        />
      )}
    </section>
  );
}
