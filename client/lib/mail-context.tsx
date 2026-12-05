"use client";

import { createContext, useContext } from "react";

import type { Tone, User } from "@/lib/api";
import type { Sorting } from "@/lib/use-sorting";

/** An unsent reply, kept while the user is elsewhere, such as in Settings. */
export type SavedReply = { draft: string; instructions: string; tone: Tone; mode: "manual" | "ai" };

/** What the mail pages get from their shared layout. */
export type MailContextValue = {
  user: User;
  /** loads the newest conversations into the inbox list again */
  refreshInbox: () => void;
  /** unsent replies by conversation id; kept in memory only */
  drafts: Map<string, SavedReply>;
  /** the AI labels of the inbox */
  sorting: Sorting;
};

export const MailContext = createContext<MailContextValue | null>(null);

export function useMail(): MailContextValue {
  const value = useContext(MailContext);
  if (!value) throw new Error("useMail must be used inside the mail layout.");
  return value;
}
