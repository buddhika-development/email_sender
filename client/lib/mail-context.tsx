"use client";

import { createContext, useContext } from "react";

import type { User } from "@/lib/api";

/** What the mail pages get from their shared layout. */
export type MailContextValue = {
  user: User;
  /** loads the newest conversations into the inbox list again */
  refreshInbox: () => void;
};

export const MailContext = createContext<MailContextValue | null>(null);

export function useMail(): MailContextValue {
  const value = useContext(MailContext);
  if (!value) throw new Error("useMail must be used inside the mail layout.");
  return value;
}
