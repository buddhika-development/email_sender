"use client";

import { useEffect, useRef } from "react";

import { Icon } from "@/components/icon";
import { primaryButton, secondaryButton } from "@/components/ui";

/** The last question before an email leaves. Escape means "keep editing". */
export function SendDialog({
  title,
  recipient,
  subject,
  from,
  sending,
  onCancel,
  onConfirm,
}: {
  title: string;
  recipient: string;
  subject: string;
  from: string;
  sending: boolean;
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
      aria-labelledby="send-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!sending) onCancel();
      }}
      // the browser can close a dialog by itself; React must hear about it
      onClose={() => {
        if (!dialog.current?.open && !sending) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-115 rounded-2xl bg-surface p-6 text-ink shadow-2xl backdrop:bg-black/45"
    >
      <h2 id="send-title" className="text-xl font-semibold">
        {title}
      </h2>
      <div className="my-4 flex flex-col gap-1.5 rounded-[10px] bg-subtle p-3.5 text-[13px] break-words">
        <p className="font-medium">To: {recipient}</p>
        <p className="text-muted">Subject: {subject}</p>
      </div>
      <p className="text-sm leading-6 break-words text-muted">
        The email is sent from {from} and cannot be unsent.
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={sending} className={secondaryButton}>
          Keep editing
        </button>
        <button type="button" onClick={onConfirm} disabled={sending} className={primaryButton}>
          <Icon name="send" />
          {sending ? "Sending…" : "Send now"}
        </button>
      </div>
    </dialog>
  );
}
