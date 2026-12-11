"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import { FolderNav } from "@/components/folder-nav";
import { Icon } from "@/components/icon";
import { primaryButton } from "@/components/ui";
import type { Folder } from "@/lib/folders";

const KEY = "folder-drawer";
// until the user chooses, the drawer is open on screens this wide
const WIDE = "(min-width: 1024px)";

function savedChoice(): boolean | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved ? saved === "open" : null;
  } catch {
    return null;
  }
}

function watchWidth(onChange: () => void) {
  const media = matchMedia(WIDE);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** "New email" and the folders. Closed, it keeps their icons, which work the same. */
export function FolderDrawer({ current, className = "" }: { current: Folder; className?: string }) {
  const wide = useSyncExternalStore(watchWidth, () => matchMedia(WIDE).matches, () => true);
  const [choice, setChoice] = useState(savedChoice);
  const open = choice ?? wide;
  const toggleLabel = open ? "Close menu" : "Open menu";

  function toggle() {
    setChoice(!open);
    try {
      localStorage.setItem(KEY, open ? "closed" : "open");
    } catch {
      // the choice then lasts until the page is closed
    }
  }

  return (
    <div
      className={`shrink-0 flex-col gap-3 overflow-hidden border-r border-line bg-surface px-2.5 py-3.5 whitespace-nowrap transition-[width] duration-200 motion-reduce:transition-none ${
        open ? "w-50" : "w-16"
      } ${className}`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={toggleLabel}
        title={toggleLabel}
        className="flex size-10 shrink-0 items-center justify-center self-start rounded-[10px] text-muted hover:bg-subtle hover:text-ink"
      >
        <Icon name="menu" className="size-5" />
      </button>
      <Link
        href="/compose"
        aria-label="New email"
        title={open ? undefined : "New email"}
        className={
          open
            ? `${primaryButton} shrink-0`
            : "flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-white hover:brightness-110"
        }
      >
        <Icon name="pencil" />
        {open && "New email"}
      </Link>
      <nav aria-label="Folders">
        <FolderNav current={current} collapsed={!open} />
      </nav>
    </div>
  );
}
