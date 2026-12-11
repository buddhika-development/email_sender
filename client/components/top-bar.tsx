"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { Icon } from "@/components/icon";
import { Avatar, ghostButton, Logo, secondaryButton } from "@/components/ui";
import type { User } from "@/lib/api";
import { initials } from "@/lib/format";

/** Logo, mail search and account. On a phone the search moves to its own row. */
export function TopBar({
  user,
  onSearch,
  query,
  searchLabel,
  onSignOut,
  className = "",
}: {
  user: User;
  query: string;
  searchLabel: string;
  onSearch: (query: string) => void;
  onSignOut: () => void;
  className?: string;
}) {
  const [input, setInput] = useState(query);
  const [menuOpen, setMenuOpen] = useState(false);
  // "Clear search" elsewhere changes the query, so the box has to follow it
  const [shownQuery, setShownQuery] = useState(query);
  if (query !== shownQuery) {
    setShownQuery(query);
    setInput(query);
  }

  const letters = initials(user.name || user.email);
  const onSettings = usePathname().startsWith("/settings");
  const settingsLink = (
    <Link
      href="/settings"
      onClick={() => setMenuOpen(false)}
      aria-current={onSettings ? "page" : undefined}
      className={onSettings ? secondaryButton : `${ghostButton} hover:bg-subtle hover:text-ink`}
    >
      Settings
    </Link>
  );

  return (
    <header
      className={`flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-surface px-4 py-3 md:h-16 md:flex-nowrap md:px-5 md:py-0 ${className}`}
    >
      <Link href="/inbox" className="rounded-lg md:w-75 lg:w-85">
        <Logo />
      </Link>

      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch(input.trim());
        }}
        className="order-last flex h-10 w-full items-center gap-2.5 rounded-[10px] bg-subtle px-3.5 text-muted focus-within:ring-2 focus-within:ring-accent md:order-none md:max-w-130"
      >
        <Icon name="search" className="size-4.5" />
        <input
          type="search"
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            if (!event.target.value) onSearch("");
          }}
          placeholder={searchLabel}
          aria-label={searchLabel}
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none"
        />
      </form>

      <div className="ml-auto hidden min-w-0 items-center gap-2.5 lg:flex">
        <Avatar initials={letters} />
        <div className="min-w-0 leading-tight">
          {user.name && <p className="truncate text-[13px] font-medium">{user.name}</p>}
          <p className="truncate text-xs text-muted">{user.email}</p>
        </div>
        {settingsLink}
        <button type="button" onClick={onSignOut} className={ghostButton}>
          <Icon name="logout" />
          Sign out
        </button>
      </div>

      {/* narrow screens: the account sits behind the avatar */}
      <div className="relative ml-auto lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-label="Account"
          className="flex rounded-full"
        >
          <Avatar initials={letters} />
        </button>
        {menuOpen && (
          <div className="absolute top-11 right-0 z-30 flex w-64 flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-lg">
            <p className="text-xs break-all text-muted">{user.email}</p>
            {settingsLink}
            <button type="button" onClick={onSignOut} className={ghostButton}>
              <Icon name="logout" />
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
