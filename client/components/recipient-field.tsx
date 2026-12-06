"use client";

import { useState } from "react";

import { Icon } from "@/components/icon";
import { shortDate } from "@/lib/format";
import type { Chip, NamedPerson } from "@/lib/mail-context";

export const MAX_RECIPIENTS = 10;

// the same rule as the server, which checks again before anything is sent
const ADDRESS =
  /^[A-Za-z0-9_%+'-]+(\.[A-Za-z0-9_%+'-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/** Adds addresses that are not on the list yet. */
export function addChips(current: Chip[], added: Chip[]): Chip[] {
  const known = new Set(current.map((chip) => chip.address.toLowerCase()));
  return [...current, ...added.filter((chip) => !known.has(chip.address.toLowerCase()))].slice(
    0,
    MAX_RECIPIENTS,
  );
}

/** The "To" line: addresses as chips, with matches from past mail when only a name is known. */
export function RecipientField({
  to,
  onChange,
  typing,
  onTyping,
  person,
  disabled,
  children,
}: {
  to: Chip[];
  onChange: (to: Chip[]) => void;
  /** what is typed but not yet added */
  typing: string;
  onTyping: (typing: string) => void;
  person: NamedPerson | null;
  disabled: boolean;
  /** what sits at the end of the line */
  children: React.ReactNode;
}) {
  const [invalid, setInvalid] = useState(false);
  const asking = person && to.length === 0 ? person : null;

  /** Turns what was typed into chips. */
  function commit() {
    const parts = typing.split(/[\s,;]+/).filter(Boolean);
    if (!parts.length) return onTyping("");
    if (!parts.every((part) => part.length <= 254 && ADDRESS.test(part))) {
      setInvalid(true);
      return;
    }
    onChange(addChips(to, parts.map((address) => ({ address, source: "typed" }))));
    onTyping("");
    setInvalid(false);
  }

  const note = to.some((chip) => chip.source === "check")
    ? "check"
    : to.some((chip) => chip.source === "request")
      ? "request"
      : null;

  return (
    <div className="flex flex-col gap-2 border-b border-line px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor="email-to" className="w-14 shrink-0 text-[13px] text-muted">
          To
        </label>
        <div className="flex min-w-48 flex-1 flex-wrap items-center gap-1.5">
          {to.map((chip) => (
            <span
              key={chip.address}
              className={`flex max-w-full items-center gap-1.5 rounded-full py-1 pr-1.5 pl-3 text-[13px] font-medium ${
                chip.source === "check" ? "bg-warning-soft text-warning" : "bg-subtle"
              }`}
            >
              <span className="min-w-0 truncate">{chip.address}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${chip.address}`}
                onClick={() => onChange(to.filter((other) => other !== chip))}
                className="rounded-full p-0.5"
              >
                <Icon name="x" className="size-3.5" />
              </button>
            </span>
          ))}
          {to.length < MAX_RECIPIENTS && (
            <input
              id="email-to"
              type="text"
              inputMode="email"
              autoComplete="off"
              spellCheck={false}
              value={typing}
              disabled={disabled}
              aria-invalid={invalid}
              onChange={(event) => {
                onTyping(event.target.value);
                setInvalid(false);
              }}
              onKeyDown={(event) => {
                if (["Enter", ",", ";", " "].includes(event.key)) {
                  event.preventDefault();
                  commit();
                } else if (event.key === "Backspace" && !typing && to.length) {
                  onChange(to.slice(0, -1));
                }
              }}
              onBlur={commit}
              placeholder={
                asking
                  ? asking.contacts.length
                    ? `Who is ${asking.name}? Pick one below or type the address`
                    : `Who is ${asking.name}? Type the address`
                  : to.length
                    ? ""
                    : "Add an email address, or name the person in your request"
              }
              className="h-8 min-w-24 flex-1 bg-transparent text-sm outline-none"
            />
          )}
        </div>
        {/* on a narrow screen this goes first, so the address keeps a line of its own */}
        <div className="max-sm:order-first max-sm:w-full">{children}</div>
      </div>

      {invalid && (
        <p role="alert" className="text-xs text-danger sm:pl-17">
          That is not an email address.
        </p>
      )}
      {note === "request" && <p className="text-xs text-muted sm:pl-17">Taken from your request</p>}
      {note === "check" && (
        <p role="status" className="flex items-start gap-1.5 text-xs text-warning sm:pl-17">
          <Icon name="alert" className="mt-0.5 size-3.5" />
          Worked out from your spoken words. Check every letter before sending.
        </p>
      )}

      {asking && asking.contacts.length > 0 && (
        <div className="max-w-120 rounded-[10px] border border-line-strong p-1.5 sm:ml-17">
          <p className="px-2 py-1 text-xs font-medium text-muted">From your mail</p>
          <ul>
            {asking.contacts.map((contact) => (
              <li key={contact.address}>
                <button
                  type="button"
                  disabled={disabled}
                  // before the input's blur, which would act on what is half typed
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onChange(addChips(to, [{ address: contact.address, source: "typed" }]));
                    onTyping("");
                    setInvalid(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-subtle"
                >
                  <span className="shrink-0 text-[13px] font-medium">{contact.name}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted">{contact.address}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {/* anyone can send mail under any name, so this is worth saying */}
                    {contact.written_to ? "" : "Wrote to you · "}
                    {shortDate(contact.date)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
