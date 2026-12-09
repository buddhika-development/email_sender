"use client";

import { useEffect, useRef } from "react";

import { Icon } from "@/components/icon";
import { Alert, primaryButton, secondaryButton } from "@/components/ui";

const dangerButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-danger px-4 text-sm font-medium whitespace-nowrap text-surface transition-colors enabled:hover:brightness-110 disabled:opacity-45";

/**
 * Tells the user what a change will do before it is made. Escape and Cancel both mean "do nothing".
 * `danger` is for something that cannot be undone.
 */
export function AttentionDialog({
  title,
  intro,
  points,
  confirm,
  working = "Saving…",
  danger = false,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  title: string;
  intro: string;
  points: string[];
  confirm: string;
  /** shown on the button while the change is being made */
  working?: string;
  danger?: boolean;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="attention-title"
      aria-describedby="attention-intro"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      // the browser can close a dialog by itself; React must hear about it
      onClose={() => {
        if (!dialog.current?.open && !busy) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-120 rounded-2xl bg-surface p-6 text-ink shadow-2xl backdrop:bg-black/45"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
            danger ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"
          }`}
        >
          <Icon name="alert" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="attention-title" className="text-lg font-semibold break-words">
            {title}
          </h2>
          <p id="attention-intro" className="mt-1 text-sm text-muted">
            {intro}
          </p>
        </div>
      </div>

      <div className="my-4 rounded-[10px] bg-subtle p-3.5 text-[13px]">
        <p className="mb-2 font-semibold">What will happen</p>
        <ul className="flex list-disc flex-col gap-1.5 pl-4 break-words marker:text-muted">
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </div>

      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={secondaryButton}>
          Cancel
        </button>
        <button type="button" onClick={onConfirm} disabled={busy} className={danger ? dangerButton : primaryButton}>
          {busy ? working : confirm}
        </button>
      </div>
    </dialog>
  );
}
