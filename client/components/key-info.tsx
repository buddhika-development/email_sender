"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Icon } from "@/components/icon";
import { secondaryButton } from "@/components/ui";
import { ApiError, getKeyInfo, type KeyInfo, type KeyInfoSection } from "@/lib/api";
import { useMail } from "@/lib/mail-context";

// warnings come first, so nothing risky is missed
const SECTIONS: { key: KeyInfoSection; title: string }[] = [
  { key: "warnings", title: "Warnings" },
  { key: "actions", title: "To do" },
  { key: "dates", title: "Dates" },
  { key: "money", title: "Money" },
  { key: "questions", title: "Questions" },
  { key: "changes", title: "Changes" },
  { key: "statements", title: "Key statements" },
];

type Answer = { version: string; info?: KeyInfo; error?: string };

/**
 * The facts that matter in an important or business conversation, above its emails.
 * Shows nothing for other conversations, or while sorting is off.
 */
export function KeyInfoPanel({ threadId, lastMessageId }: { threadId: string; lastMessageId: string }) {
  const router = useRouter();
  const { sorting } = useMail();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(true);

  const enabled = sorting.enabled === true;
  const label = sorting.labels.get(threadId);
  const wanted = label ? label.is_important || label.category === "business" : null;
  // asked again when a newer message arrives or the label changes
  const version = `${lastMessageId} ${label ? `${label.last_message_id} ${wanted}` : "unsorted"} ${attempt}`;
  const ask = enabled && wanted !== false;

  useEffect(() => {
    if (!ask) return;
    let current = true;
    getKeyInfo(threadId, version)
      .then((info) => current && setAnswer({ version, info }))
      .catch((cause) => {
        if (!current) return;
        if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
        // sorting was turned off elsewhere: there is nothing to show
        else if (cause instanceof ApiError && cause.status === 403) setAnswer(null);
        else setAnswer({ version, error: cause instanceof ApiError ? cause.message : "Check your connection." });
      });
    return () => {
      current = false;
    };
  }, [ask, threadId, version, router]);

  if (!ask) return null;

  const latest = answer?.version === version ? answer : null;
  const info = latest?.info;
  const waiting = sorting.pending.has(threadId);

  // an unknown conversation shows nothing until the server says there is something
  if (!latest && !wanted) return null;
  if (info?.status === "not_needed") return null;
  if (info?.status === "not_sorted" && !waiting) return null;

  return (
    <section aria-label="Key information" className="rounded-xl border border-line bg-surface px-5 py-4">
      <button
        type="button"
        onClick={() => setOpen((shown) => !shown)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-left"
      >
        <Icon name="sparkles" className="size-4 text-accent" />
        <span className="text-[15px] font-semibold">Key information</span>
        <span className="flex-1" />
        {info?.status === "ready" && (
          <span className="text-xs text-muted max-sm:order-last max-sm:w-full">
            Written by AI. Check it against the email.
          </span>
        )}
        <Icon name="chevron" className={`size-4 text-muted ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="mt-3 flex flex-col gap-3">
          {!latest && (
            <div role="status" className="flex flex-col gap-3">
              <p className="text-[13px] text-muted">Finding the important parts… You can read the email meanwhile.</p>
              <div aria-hidden="true" className="flex animate-pulse flex-col gap-3">
                <div className="h-3 w-4/5 rounded-full bg-subtle" />
                <div className="h-3 w-3/5 rounded-full bg-subtle" />
                <div className="h-3 w-2/3 rounded-full bg-subtle" />
              </div>
            </div>
          )}
          {latest?.error && (
            <div role="alert" className="flex flex-wrap items-center gap-2.5 rounded-lg bg-danger-soft px-3 py-2.5">
              <Icon name="alert" className="size-4 text-danger" />
              <p className="min-w-0 flex-1 text-[13px] text-danger">
                Could not get the key information. {latest.error}
              </p>
              <button type="button" onClick={() => setAttempt((count) => count + 1)} className={secondaryButton}>
                Try again
              </button>
            </div>
          )}
          {info?.status === "not_sorted" && (
            <p className="text-[13px] text-muted">
              This conversation has not been sorted yet. Key information appears once it has.
            </p>
          )}
          {info?.status === "ready" && <Facts info={info} />}
        </div>
      )}
    </section>
  );
}

function Facts({ info }: { info: Extract<KeyInfo, { status: "ready" }> }) {
  const row = "flex flex-col gap-1 sm:flex-row sm:gap-4";
  const title = "shrink-0 text-xs font-semibold sm:w-24";
  return (
    <>
      <p className="text-sm break-words">{info.key_info.summary}</p>
      {SECTIONS.map(({ key, title: name }) => {
        const facts = info.key_info[key];
        if (!facts.length) return null;
        const warning = key === "warnings";
        return (
          <div key={key} className={`${row} ${warning ? "rounded-lg bg-warning-soft px-3 py-2.5" : ""}`}>
            <h3 className={`${title} ${warning ? "text-warning" : "text-muted"}`}>{name}</h3>
            <ul className="flex min-w-0 flex-1 flex-col gap-2">
              {facts.map((fact, index) => (
                <li key={index} className="break-words">
                  <p className="text-sm font-medium">{fact.text}</p>
                  <p className="text-xs text-muted">“{fact.quote}”</p>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {info.attachments.length > 0 && (
        <div className={`${row} sm:items-center`}>
          <h3 className={`${title} text-muted`}>Files</h3>
          <ul className="flex min-w-0 flex-1 flex-wrap gap-2">
            {info.attachments.map((name) => (
              <li
                key={name}
                className="flex max-w-full items-center gap-2 rounded-lg bg-subtle px-3 py-2 text-[13px] font-medium"
              >
                <Icon name="paperclip" className="size-4 text-muted" />
                <span className="truncate">{name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
