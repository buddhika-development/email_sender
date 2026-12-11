"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  ModeSwitch,
  ProviderProblem,
  RequestBox,
  ToneChips,
  type Mode,
  type VoiceTarget,
} from "@/components/ai-controls";
import { Icon } from "@/components/icon";
import { addChips, RecipientField } from "@/components/recipient-field";
import { SendDialog } from "@/components/send-dialog";
import { Alert, ghostButton, primaryButton } from "@/components/ui";
import { ListeningPanel, VoiceNotice } from "@/components/voice";
import { ApiError, sendEmail, streamEmailDraft, type Tone } from "@/lib/api";
import { folderOf } from "@/lib/folders";
import { useMail, type Chip, type NamedPerson } from "@/lib/mail-context";
import { appendText, insertText } from "@/lib/text";
import { useAiSettings } from "@/lib/use-ai-settings";
import { useVoice } from "@/lib/use-voice";

const MAX_BODY = 20000;
const MAX_SUBJECT = 250;
const MAX_INSTRUCTIONS = 2000;

/** A new email, written by hand or by the AI. Only the confirmed Send sends it. */
export function EmailComposer() {
  const router = useRouter();
  const { user, folder, emails } = useMail();
  const back = folderOf(folder);
  const [saved] = useState(() => emails.get("new"));
  const [to, setTo] = useState<Chip[]>(saved?.to ?? []);
  const [typing, setTyping] = useState(saved?.typing ?? "");
  const [person, setPerson] = useState<NamedPerson | null>(saved?.person ?? null);
  const [subject, setSubject] = useState(saved?.subject ?? "");
  const [body, setBody] = useState(saved?.body ?? "");
  const [instructions, setInstructions] = useState(saved?.instructions ?? "");
  const [tone, setTone] = useState<Tone>(saved?.tone ?? "professional");
  const [mode, setMode] = useState<Mode>(saved?.mode ?? "ai");
  // the request holds dictated words, which may be misheard
  const [spoken, setSpoken] = useState(saved?.spoken ?? false);
  const [previous, setPrevious] = useState<{ subject: string; body: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  // where dictated words go in the message; null means at the end
  const cursor = useRef<[number, number] | null>(null);

  const ai = mode === "ai";
  const { settings, provider, failed, reload } = useAiSettings();

  const voice = useVoice<VoiceTarget>((target, text) => {
    setSentTo(null);
    if (target === "request") {
      setInstructions((current) => appendText(current, text, MAX_INSTRUCTIONS));
      setSpoken(true);
      return;
    }
    const at = cursor.current;
    setBody((current) =>
      insertText(current, text, at?.[0] ?? current.length, at?.[1] ?? current.length, MAX_BODY),
    );
    cursor.current = null;
  });
  // gone once the day's voice time is used up
  const mic = Boolean(settings?.voice_available) && !voice.limit;
  const recording = voice.active !== null;
  const dictating = voice.active?.target === "message" ? voice.active : null;
  const busy = generating || sending;
  const ready = to.length > 0 && !typing.trim() && subject.trim() && body.trim();

  // stop the AI if the user leaves the page
  useEffect(() => () => abort.current?.abort(), []);

  // kept so that reading another email does not lose this one
  useEffect(() => {
    emails.set("new", { to, typing, person, subject, body, instructions, tone, mode, spoken });
  }, [emails, to, typing, person, subject, body, instructions, tone, mode, spoken]);

  function showError(cause: unknown, fallback: string) {
    if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
    else setError(cause instanceof ApiError ? cause.message : fallback);
  }

  function changeInstructions(value: string) {
    setInstructions(value);
    if (!value.trim()) setSpoken(false);
  }

  async function generate() {
    if (!provider) return;
    const before = { subject, body };
    const controller = new AbortController();
    abort.current = controller;
    cursor.current = null;
    setGenerating(true);
    setError(null);
    setSentTo(null);

    let written = "";
    let changed = false;
    try {
      await streamEmailDraft(
        {
          instructions,
          tone,
          subject,
          draft: body,
          has_recipient: to.length > 0 || typing.trim() !== "",
          spoken,
          provider: provider.id,
        },
        (event) => {
          if (event.subject !== undefined) {
            setSubject(event.subject);
            changed = true;
          }
          if (event.recipients) {
            const found: Chip[] = event.recipients.map((recipient) => ({
              address: recipient.address,
              source: recipient.check ? "check" : "request",
            }));
            setTo((current) => (current.length ? current : addChips([], found)));
            setPerson(event.name ? { name: event.name, contacts: event.suggestions ?? [] } : null);
          }
          if (event.content) {
            written += event.content;
            changed = true;
            setBody(written);
          }
        },
        controller.signal,
      );
      changeInstructions("");
    } catch (cause) {
      if (!controller.signal.aborted) {
        showError(cause, "Could not write the email.");
        // the service may have stopped being available
        reload();
      }
    } finally {
      // the old text can be brought back if new text replaced it
      if (changed) setPrevious(before);
      setGenerating(false);
    }
  }

  async function send() {
    const addresses = to.map((chip) => chip.address);
    setSending(true);
    setError(null);
    try {
      await sendEmail({ to: addresses, subject: subject.trim(), body });
      setTo([]);
      setTyping("");
      setPerson(null);
      setSubject("");
      setBody("");
      changeInstructions("");
      setPrevious(null);
      setSentTo(addresses.join(", "));
    } catch (cause) {
      showError(cause, "Could not confirm the send. Check your Sent folder before trying again.");
    } finally {
      setSending(false);
      setConfirming(false);
    }
  }

  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 md:hidden">
        <Link href={back.href} aria-label={back.back} className="rounded-lg p-1.5">
          <Icon name="back" className="size-5.5" />
        </Link>
        <p className="text-[15px] font-semibold">New email</p>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-215 flex-col gap-3 p-3 md:px-8 md:py-6">
          <h1 className="text-xl font-semibold max-md:sr-only">New email</h1>
          {sentTo && <Alert kind="success">Email sent to {sentTo}.</Alert>}

          <section
            aria-label="New email"
            className={`flex flex-col overflow-hidden rounded-xl border bg-surface shadow-lg shadow-black/5 ${
              ai ? "border-accent" : "border-line"
            }`}
          >
            <RecipientField
              to={to}
              onChange={(next) => {
                setTo(next);
                setSentTo(null);
                if (next.length) setPerson(null);
              }}
              typing={typing}
              onTyping={setTyping}
              person={person}
              disabled={sending}
            >
              <ModeSwitch mode={mode} onChange={setMode} disabled={recording} />
            </RecipientField>

            <div className="flex items-center gap-3 border-b border-line px-4 py-2">
              <label htmlFor="email-subject" className="w-14 shrink-0 text-[13px] text-muted">
                Subject
              </label>
              <input
                id="email-subject"
                type="text"
                value={subject}
                maxLength={MAX_SUBJECT}
                readOnly={busy}
                onChange={(event) => {
                  setSubject(event.target.value);
                  setSentTo(null);
                }}
                placeholder={ai ? "Written for you, and you can change it" : "Add a subject"}
                className="h-8 min-w-0 flex-1 bg-transparent text-sm font-medium outline-none placeholder:font-normal"
              />
            </div>

            {ai && (
              <div className="flex flex-col gap-2.5 border-b border-line bg-primary-soft p-4">
                <RequestBox
                  value={instructions}
                  onChange={changeInstructions}
                  placeholder={
                    body
                      ? mic
                        ? "What should change? Type it or press the mic"
                        : "What should change? For example: make it shorter"
                      : mic
                        ? "What should the email say, and to whom? Type it or press the mic"
                        : "What should the email say, and to whom?"
                  }
                  action={body ? "Update draft" : "Write email"}
                  canWrite={Boolean(provider && instructions.trim())}
                  generating={generating}
                  onWrite={generate}
                  onStop={() => abort.current?.abort()}
                  voice={voice}
                  mic={mic}
                  disabled={sending}
                />
                <ToneChips tone={tone} onChange={setTone} disabled={generating} />
                {spoken && instructions && !recording && !generating && (
                  <p role="status" className="text-xs text-muted">
                    Check the words, then press {body ? "Update draft" : "Write email"}.
                  </p>
                )}
                <ProviderProblem settings={settings} provider={provider} failed={failed} reload={reload} />
              </div>
            )}

            <textarea
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                setSentTo(null);
              }}
              onBlur={(event) => {
                cursor.current = [event.target.selectionStart, event.target.selectionEnd];
              }}
              rows={10}
              maxLength={MAX_BODY}
              readOnly={busy || dictating !== null}
              aria-label="Message"
              placeholder={generating ? "Writing…" : ai ? "The message appears here" : "Write your message"}
              className="block min-h-48 w-full resize-y bg-transparent p-4 text-sm leading-6 -outline-offset-2"
            />

            {dictating && (
              <div className="px-4 pb-3">
                <ListeningPanel voice={dictating} onDone={voice.done} onCancel={voice.cancel} />
              </div>
            )}
            {voice.problem?.target === "message" && (
              <div className="px-4 pb-3">
                <VoiceNotice problem={voice.problem} onRetry={() => voice.start("message")} />
              </div>
            )}
            {error && (
              <div className="px-4 pb-3">
                <Alert>{error}</Alert>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {generating ? (
                  <p role="status" className="text-[13px] font-medium text-accent">
                    Writing your email…
                  </p>
                ) : ai && previous ? (
                  <>
                    <button
                      type="button"
                      disabled={sending || recording}
                      onClick={() => {
                        setSubject(previous.subject);
                        setBody(previous.body);
                        setPrevious(null);
                        cursor.current = null;
                      }}
                      className={ghostButton}
                    >
                      <Icon name="undo" />
                      Undo AI change
                    </button>
                    {!error && (
                      <p role="status" className="text-[13px] text-muted">
                        Draft ready. Check it before sending.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {!ai && mic && (
                      <button
                        type="button"
                        onClick={() => voice.start("message")}
                        disabled={sending || recording}
                        className={ghostButton}
                      >
                        <Icon name="mic" />
                        Dictate
                      </button>
                    )}
                    <p className="text-xs text-muted">
                      {body.length.toLocaleString("en-US")} / {MAX_BODY.toLocaleString("en-US")} characters
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                disabled={busy || recording || !ready}
                className={`${primaryButton} ml-auto`}
              >
                <Icon name="send" />
                Send
              </button>
            </div>
          </section>

          {(recording || (ai && provider)) && (
            <p className="flex items-start gap-1.5 text-xs text-muted">
              <Icon name="shield" className="mt-0.5 size-3.5" />
              {recording || !provider ? (
                <span>
                  Your voice is sent to OpenAI to turn it into text. This app does not keep the recording.
                </span>
              ) : (
                <span>
                  Your request is sent to {provider.label} to write the email.{" "}
                  {mic && "Voice is turned into text by OpenAI. "}Nothing is sent until you
                  confirm.{" "}
                  <Link href="/settings" className="text-accent underline">
                    Change in Settings
                  </Link>
                </span>
              )}
            </p>
          )}
        </div>
      </div>

      {confirming && (
        <SendDialog
          title="Send this email?"
          recipient={to.map((chip) => chip.address).join(", ")}
          subject={subject.trim()}
          from={user.email}
          sending={sending}
          onCancel={() => setConfirming(false)}
          onConfirm={send}
        />
      )}
    </>
  );
}
