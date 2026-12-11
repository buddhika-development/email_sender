"use client";

import { createContext, useContext } from "react";

import type { Contact, Tone, User } from "@/lib/api";
import type { Folder } from "@/lib/folders";
import type { InboxFilter } from "@/lib/use-inbox-filter";
import type { Sorting } from "@/lib/use-sorting";

/** An unsent reply, kept while the user is elsewhere, such as in Settings. */
export type SavedReply = { draft: string; instructions: string; tone: Tone; mode: "manual" | "ai" };

/** `source` says how an address got there: typed, found in the request, or to be checked. */
export type Chip = { address: string; source: "typed" | "request" | "check" };

/** Who a request named, when it gave no address, with matches from the user's mail. */
export type NamedPerson = { name: string; contacts: Contact[] };

/** An unsent new email, kept the same way. */
export type SavedEmail = {
  to: Chip[];
  typing: string;
  person: NamedPerson | null;
  subject: string;
  body: string;
  instructions: string;
  tone: Tone;
  mode: "manual" | "ai";
  spoken: boolean;
};

/** What the mail pages get from their shared layout. */
export type MailContextValue = {
  user: User;
  /** the mail box whose list is shown */
  folder: Folder;
  /** loads the newest conversations into the inbox list again */
  refreshInbox: () => void;
  /** unsent replies by conversation id; kept in memory only */
  drafts: Map<string, SavedReply>;
  /** the unsent new email, under the key "new" */
  emails: Map<"new", SavedEmail>;
  /** the AI labels of the inbox */
  sorting: Sorting;
  /** which emails the inbox list shows */
  inbox: InboxFilter;
};

export const MailContext = createContext<MailContextValue | null>(null);

export function useMail(): MailContextValue {
  const value = useContext(MailContext);
  if (!value) throw new Error("useMail must be used inside the mail layout.");
  return value;
}
