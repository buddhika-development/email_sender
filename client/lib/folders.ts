import type { IconName } from "@/components/icon";

export type Folder = "inbox" | "sent";

/** The mail boxes the app shows, in menu order. */
export const FOLDERS: { id: Folder; name: string; href: string; icon: IconName; search: string; back: string }[] = [
  { id: "inbox", name: "Inbox", href: "/inbox", icon: "inbox", search: "Search your inbox", back: "Back to inbox" },
  { id: "sent", name: "Sent", href: "/sent", icon: "send", search: "Search Sent", back: "Back to Sent" },
];

export const folderOf = (id: Folder) => FOLDERS.find((folder) => folder.id === id)!;

/** The folder a path belongs to, or null for pages such as a new email. */
export function folderIn(pathname: string): Folder | null {
  return FOLDERS.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`))?.id ?? null;
}
