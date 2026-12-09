"use client";

import { useRef } from "react";

import { CategoryChip } from "@/components/category-chip";
import { Icon } from "@/components/icon";
import { primaryButton } from "@/components/ui";
import type { InboxFilter } from "@/lib/use-inbox-filter";

const MENU_WIDTH = 320;

/** The Filter button and the menu of ticks. The list changes as the user ticks. */
export function FilterMenu({ inbox }: { inbox: InboxFilter }) {
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const count = inbox.filter.categories.length + (inbox.filter.important ? 1 : 0);

  // the menu is in the top layer, so the scrolling list cannot cut it off; it is placed under the button
  function place() {
    const rect = button.current?.getBoundingClientRect();
    if (!rect || !menu.current) return;
    const left = Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8);
    menu.current.style.top = `${rect.bottom + 8}px`;
    menu.current.style.left = `${Math.max(8, left)}px`;
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget="inbox-filter"
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${
          count ? "border-primary/40 bg-primary-soft text-primary-text" : "border-line-strong bg-surface hover:bg-subtle"
        }`}
      >
        <Icon name="filter" />
        Filter
        {count > 0 && (
          <span className="min-w-4.5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-4.5 text-white">
            <span className="sr-only">{count} ticked: </span>
            {count}
          </span>
        )}
      </button>

      <div
        id="inbox-filter"
        ref={menu}
        popover="auto"
        aria-label="Filter your inbox"
        onToggle={(event) => event.newState === "open" && place()}
        className="fixed inset-auto m-0 max-h-[80dvh] w-80 overflow-y-auto rounded-xl border border-line bg-surface p-4 text-ink shadow-xl"
      >
        <fieldset className="flex flex-col">
          <legend className="text-xs font-semibold tracking-wide text-muted uppercase">Categories</legend>
          <p className="mb-1 text-xs text-muted">Show emails in any ticked category</p>
          {inbox.options.map((option) => (
            <label key={option.slug} className="flex min-h-9 cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={inbox.filter.categories.includes(option.slug)}
                onChange={(event) => inbox.setCategory(option.slug, event.target.checked)}
                className="size-4.5 shrink-0 accent-primary"
              />
              <CategoryChip name={option.name} color={option.color} />
            </label>
          ))}
        </fieldset>

        <fieldset className="mt-3 flex flex-col border-t border-line pt-3">
          <legend className="text-xs font-semibold tracking-wide text-muted uppercase">Importance</legend>
          <label className="mt-1 flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={inbox.filter.important}
              onChange={(event) => inbox.setImportant(event.target.checked)}
              className="mt-0.5 size-4.5 shrink-0 accent-primary"
            />
            <span className="flex flex-col">
              <span className="text-sm">Only important emails</span>
              <span className="text-xs text-muted">Emails the AI marked as needing attention</span>
            </span>
          </label>
        </fieldset>

        <p className="mt-3 text-xs text-muted">Nothing ticked shows all emails. The list changes as you tick.</p>
        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            disabled={count === 0}
            onClick={inbox.clear}
            className="h-9 rounded-lg px-2 text-sm font-medium text-primary-text disabled:opacity-45"
          >
            Clear
          </button>
          <button type="button" popoverTarget="inbox-filter" popoverTargetAction="hide" className={primaryButton}>
            Done
          </button>
        </div>
      </div>
    </>
  );
}

/** What is ticked, as chips that can be taken off one by one. */
export function FilterChips({ inbox }: { inbox: InboxFilter }) {
  if (!inbox.active) return null;
  const chip =
    "inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary-soft py-1 pr-1.5 pl-2.5 text-[13px] font-medium text-primary-text";

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
      {inbox.filter.categories.map((slug) => {
        const name = inbox.options.find((option) => option.slug === slug)?.name ?? slug;
        return (
          <span key={slug} className={chip}>
            {name}
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={() => inbox.setCategory(slug, false)}
              className="rounded-full p-0.5 hover:bg-primary/15"
            >
              <Icon name="x" className="size-3" />
            </button>
          </span>
        );
      })}
      {inbox.filter.important && (
        <span className={chip}>
          Important
          <button
            type="button"
            aria-label="Remove Important"
            onClick={() => inbox.setImportant(false)}
            className="rounded-full p-0.5 hover:bg-primary/15"
          >
            <Icon name="x" className="size-3" />
          </button>
        </span>
      )}
      <button type="button" onClick={inbox.clear} className="ml-auto text-[13px] font-medium text-primary-text">
        Clear
      </button>
    </div>
  );
}
