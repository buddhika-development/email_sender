"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icon";
import { KeyInfoPanel } from "@/components/key-info";
import { MessageCard } from "@/components/message-card";
import { ReplyComposer, type Mode } from "@/components/reply-composer";
import { Alert, EmptyState, primaryButton, secondaryButton } from "@/components/ui";
import { ApiError, getThread, type Thread } from "@/lib/api";
import { folderOf } from "@/lib/folders";
import { senderAddress, senderName } from "@/lib/format";
import { useMail } from "@/lib/mail-context";

/** One open conversation with its reply box. */
export function ThreadView({ threadId }: { threadId: string }) {
  const router = useRouter();
  const { user, folder, refreshInbox, drafts } = useMail();
  const back = folderOf(folder);
  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  // null means: answer the newest message
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(() => drafts.get(threadId)?.mode ?? "manual");
  // phones show the reply box as a screen of its own
  const [replying, setReplying] = useState(false);
  // messages the user opened or closed by hand
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const composer = useRef<HTMLDivElement>(null);

  const target =
    thread?.messages.find((message) => message.id === replyToId) ?? thread?.messages.at(-1);

  // while the AI is in use the emails fold away, to give the draft room
  const openByDefault = mode === "manual";

  function changeMode(next: Mode) {
    setMode(next);
    setToggled({});
  }

  function replyTo(messageId: string) {
    setReplyToId(messageId);
    setReplying(true);
    composer.current?.scrollIntoView({ behavior: "smooth" });
  }

  function openReply(next: Mode) {
    changeMode(next);
    setReplying(true);
  }

  /** Reloads the conversation so the sent reply appears in it. */
  const showSentReply = useCallback(() => {
    setReplyToId(null);
    setReplying(false);
    setSent(true);
    refreshInbox();
    getThread(threadId)
      .then(setThread)
      .catch(() => setError("The reply was sent, but the conversation could not be reloaded."));
  }, [threadId, refreshInbox]);

  useEffect(() => {
    let current = true;
    getThread(threadId)
      .then((loaded) => current && setThread(loaded))
      .catch((cause) => {
        if (!current) return;
        if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
        else setError(cause instanceof ApiError ? cause.message : "Could not load this email.");
      });
    return () => {
      current = false;
    };
  }, [threadId, router]);

  const subject = thread ? thread.subject || "(no subject)" : "";

  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 md:hidden">
        <Link href={back.href} aria-label={back.back} className="rounded-lg p-1.5">
          <Icon name="back" className="size-5.5" />
        </Link>
        <p className="min-w-0 truncate text-[15px] font-semibold">{subject}</p>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-215 flex-col gap-4 p-3 md:px-8 md:py-6">
          {!thread && !error && (
            <p role="status" className="text-sm text-muted">
              Loading…
            </p>
          )}
          {!thread && error && (
            <EmptyState
              icon="alert"
              danger
              title="Could not open this email"
              action={
                <Link href={back.href} className={secondaryButton}>
                  <Icon name="back" />
                  {back.back}
                </Link>
              }
            >
              {error}
            </EmptyState>
          )}
          {thread && (
            <>
              <div className="max-md:sr-only">
                <h1 className="text-xl font-semibold break-words">{subject}</h1>
                <p className="text-[13px] break-words text-muted">{summary(thread, user.email)}</p>
              </div>
              {error && <Alert>{error}</Alert>}
              {folder === "inbox" && (
                <KeyInfoPanel threadId={thread.id} lastMessageId={thread.messages.at(-1)?.id ?? ""} />
              )}
              {thread.messages.map((message) => {
                const open = toggled[message.id] ?? openByDefault;
                return (
                  <MessageCard
                    key={message.id}
                    message={message}
                    userEmail={user.email}
                    open={open}
                    collapsible={!openByDefault || thread.messages.length > 1}
                    onToggle={() => setToggled((all) => ({ ...all, [message.id]: !open }))}
                    onReply={() => replyTo(message.id)}
                  />
                );
              })}
              {sent && <Alert kind="success">Reply sent.</Alert>}
              {target && (
                <div ref={composer}>
                  <ReplyComposer
                    threadId={thread.id}
                    subject={thread.subject}
                    message={target}
                    userEmail={user.email}
                    mode={mode}
                    onModeChange={changeMode}
                    fullScreen={replying}
                    onClose={() => setReplying(false)}
                    onEdit={() => setSent(false)}
                    onSent={showSentReply}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {thread && (
        <div className="flex shrink-0 gap-2.5 border-t border-line bg-surface p-3 md:hidden">
          <button type="button" onClick={() => openReply("manual")} className={`${secondaryButton} h-11 flex-1`}>
            <Icon name="reply" />
            Reply
          </button>
          <button type="button" onClick={() => openReply("ai")} className={`${primaryButton} h-11 flex-1`}>
            <Icon name="sparkles" />
            Reply with AI
          </button>
        </div>
      )}
    </>
  );
}

/** For example "2 messages · Nimal Fernando and you". */
function summary(thread: Thread, userEmail: string): string {
  const count = thread.messages.length;
  const others = new Set(
    thread.messages
      .filter((message) => senderAddress(message.from).toLowerCase() !== userEmail.toLowerCase())
      .map((message) => senderName(message.from)),
  );
  const people = others.size ? `${[...others].join(", ")} and you` : "you";
  return `${count} ${count === 1 ? "message" : "messages"} · ${people}`;
}
