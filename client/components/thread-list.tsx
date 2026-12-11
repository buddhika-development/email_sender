"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { FindingCard, FindingStrip, NothingFound, PlaceholderRows } from "@/components/finding";
import { Icon } from "@/components/icon";
import { LabelChips } from "@/components/label-chips";
import { Alert, Avatar, EmptyState, secondaryButton } from "@/components/ui";
import { ApiError, getThreads, type ThreadSummary } from "@/lib/api";
import type { Folder } from "@/lib/folders";
import { initials, senderName, shortDate } from "@/lib/format";
import { useMail } from "@/lib/mail-context";
import { describe, matches } from "@/lib/use-inbox-filter";

/**
 * One list of conversations. Give it a new `key` for another folder or search, so it starts fresh.
 * Raising `reloads` fetches the newest conversations again.
 */
export function ThreadList({
  folder,
  query,
  reloads,
  onReload,
  onClearSearch,
}: {
  folder: Folder;
  query: string;
  reloads: number;
  onReload: () => void;
  onClearSearch: () => void;
}) {
  const router = useRouter();
  const { threadId } = useParams<{ threadId?: string }>();
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [nextPage, setNextPage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // null until a page has been loaded
  const [sortingEnabled, setSortingEnabled] = useState<boolean | null>(null);
  const { sorting, inbox } = useMail();
  const { observe, attempt } = sorting;
  // sorting, labels and the filter belong to the inbox
  const inInbox = folder === "inbox";
  const active = inInbox && inbox.active;
  // true once "Load more" was used: a reload must then keep the older pages
  const extended = useRef(false);

  const showError = useCallback(
    (cause: unknown) => {
      if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
      else setError(cause instanceof ApiError ? cause.message : "Could not load your mail.");
    },
    [router],
  );

  useEffect(() => {
    // ignore the answer if this list is gone, or React ran the effect again
    let current = true;
    getThreads(folder, query)
      .then((page) => {
        if (!current) return;
        const ids = new Set(page.threads.map((thread) => thread.id));
        setThreads((shown) =>
          extended.current
            ? [...page.threads, ...shown.filter((thread) => !ids.has(thread.id))]
            : page.threads,
        );
        if (!extended.current) setNextPage(page.next_page_token);
        setSortingEnabled(page.sorting_enabled);
        setError(null);
      })
      .catch((cause) => current && showError(cause))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [folder, query, reloads, showError]);

  // only the inbox is sorted; search results just show the labels they already have,
  // unless a filter needs them to be sorted
  useEffect(() => {
    if (inInbox && sortingEnabled !== null) observe(threads, sortingEnabled, !query || active);
  }, [inInbox, threads, sortingEnabled, query, active, attempt, observe]);

  const loadMore = useCallback(
    async (pageToken: string) => {
      setLoading(true);
      setError(null);
      try {
        const page = await getThreads(folder, query, pageToken);
        extended.current = true;
        setSortingEnabled(page.sorting_enabled);
        setThreads((shown) => {
          // new mail can shift the pages, so skip conversations already listed
          const ids = new Set(shown.map((thread) => thread.id));
          return [...shown, ...page.threads.filter((thread) => !ids.has(thread.id))];
        });
        setNextPage(page.next_page_token);
      } catch (cause) {
        showError(cause);
      } finally {
        setLoading(false);
      }
    },
    [folder, query, showError],
  );

  // the label a row shows: the one that just arrived, unless a newer message made it out of date
  function labelOf(thread: ThreadSummary) {
    const arrived = sorting.labels.get(thread.id);
    const label = arrived?.last_message_id === thread.last_message_id ? arrived : thread.label;
    return inInbox && sorting.enabled ? label : null;
  }

  const visible = active ? threads.filter((thread) => matches(labelOf(thread), inbox.filter)) : threads;
  const checked = threads.filter((thread) => labelOf(thread)).length;
  // every listed conversation has been looked at and none is waiting for the AI
  const settled = sorting.seen === threads.length && sorting.pending.size === 0 && sorting.progress === null;
  // a filter looks at one more page while it has too few matches and has not looked far enough
  const wantMore =
    active && !!nextPage && !loading && !error && !sorting.error && settled && visible.length < inbox.scan.enough && threads.length < inbox.scan.limit;
  const finding = active && !error && !sorting.error && (loading || !settled || wantMore);

  useEffect(() => {
    if (!wantMore || !nextPage) return;
    // a turn later, so a repeated run of this effect asks only once
    const timer = setTimeout(() => void loadMore(nextPage), 0);
    return () => clearTimeout(timer);
  }, [wantMore, nextPage, loadMore]);

  function lookFurther() {
    setError(null);
    inbox.lookFurther(threads.length, visible.length);
  }

  function retry() {
    setError(null);
    setLoading(true);
    onReload();
  }

  if (!threads.length) {
    if (loading) {
      // with a filter, the first page is the first step of finding its emails
      return active ? (
        <>
          <FindingCard name={describe(inbox.filter, inbox.options)} loaded={0} checked={0} found={0} onShowAll={inbox.clear} />
          <PlaceholderRows count={2} />
        </>
      ) : (
        <ThreadListSkeleton />
      );
    }
    if (error) {
      return (
        <EmptyState
          icon="alert"
          danger
          title="Could not load your mail"
          action={
            <button type="button" onClick={retry} className={secondaryButton}>
              <Icon name="undo" />
              Try again
            </button>
          }
        >
          {error}
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon={query || inInbox ? "search" : "send"}
        title={query || inInbox ? "No messages found" : "Nothing sent yet"}
        action={
          query && (
            <button type="button" onClick={onClearSearch} className={secondaryButton}>
              <Icon name="x" />
              Clear search
            </button>
          )
        }
      >
        {query ? `Nothing matches “${query}”.` : inInbox ? "Your inbox is empty." : "Emails you send appear here."}
      </EmptyState>
    );
  }

  return (
    <>
      {error && (
        <div className="p-3">
          <Alert>{error}</Alert>
        </div>
      )}
      {active && finding && visible.length === 0 && (
        <>
          <FindingCard
            name={describe(inbox.filter, inbox.options)}
            loaded={threads.length}
            checked={checked}
            found={0}
            onShowAll={inbox.clear}
          />
          <PlaceholderRows count={2} />
        </>
      )}
      {active && finding && visible.length > 0 && (
        <FindingStrip checked={checked} limit={inbox.scan.limit} found={visible.length} />
      )}
      {active && !finding && visible.length === 0 && sorting.error && (
        <EmptyState
          icon="alert"
          danger
          title="Sorting stopped"
          action={
            <button type="button" onClick={sorting.retry} className={secondaryButton}>
              <Icon name="undo" />
              Try again
            </button>
          }
        >
          {sorting.error}
        </EmptyState>
      )}
      {active && error && visible.length === 0 && nextPage && (
        <div className="flex justify-center p-3">
          <button type="button" onClick={lookFurther} className={secondaryButton}>
            <Icon name="undo" />
            Try again
          </button>
        </div>
      )}
      {active && !finding && visible.length === 0 && !sorting.error && !error && (
        <NothingFound
          name={describe(inbox.filter, inbox.options)}
          checked={threads.length}
          canLookFurther={!!nextPage}
          onLookFurther={lookFurther}
          onShowAll={inbox.clear}
        />
      )}
      <ul>
        {visible.map((thread) => {
          const selected = thread.id === threadId;
          const shownLabel = labelOf(thread);
          const waiting = inInbox && !shownLabel && !query && sorting.pending.has(thread.id);
          // a sent row is about who it went to
          const person = inInbox ? thread.from : (thread.to[0] ?? "");
          const name = inInbox ? senderName(thread.from) : `To: ${thread.to.join(", ") || "(no recipient)"}`;
          return (
            <li key={thread.id} className={`border-b border-line ${active ? "row-in" : ""}`}>
              <Link
                href={`/${folder}/${thread.id}`}
                aria-current={selected ? "page" : undefined}
                className={`flex gap-3 px-4 py-3.5 -outline-offset-2 ${
                  selected ? "bg-primary-soft" : "hover:bg-subtle"
                }`}
              >
                <Avatar initials={initials(person)} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span
                      className={`min-w-0 flex-1 truncate text-sm ${
                        thread.unread ? "font-semibold" : "font-medium"
                      }`}
                    >
                      {name}
                      {thread.message_count > 1 && ` (${thread.message_count})`}
                      {thread.unread && <span className="sr-only"> (unread)</span>}
                    </span>
                    <span
                      className={`shrink-0 text-xs ${
                        thread.unread ? "font-semibold text-accent" : "text-muted"
                      }`}
                    >
                      {shortDate(thread.date)}
                    </span>
                    {thread.unread && (
                      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-accent" />
                    )}
                  </span>
                  <span
                    className={`block truncate text-[13px] ${thread.unread ? "font-medium" : ""}`}
                  >
                    {thread.subject || "(no subject)"}
                  </span>
                  <span className="block truncate text-[13px] text-muted">{thread.snippet}</span>
                  {(shownLabel || waiting) && <LabelChips label={shownLabel} />}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {active && !finding && visible.length > 0 && nextPage && (
        <div className="flex justify-center p-3">
          <button type="button" onClick={lookFurther} className={secondaryButton}>
            Look further back
          </button>
        </div>
      )}
      {!active && (loading || nextPage) && (
        <div className="flex justify-center p-3">
          <button
            type="button"
            disabled={loading || !nextPage}
            onClick={() => nextPage && loadMore(nextPage)}
            className={secondaryButton}
          >
            {loading ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </>
  );
}

export function ThreadListSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading your mail…</span>
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} aria-hidden="true" className="flex animate-pulse gap-3 border-b border-line px-4 py-4">
          <div className="size-9 rounded-full bg-subtle" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <div className="h-2.5 w-2/5 rounded-full bg-subtle" />
            <div className="h-2.5 w-2/3 rounded-full bg-subtle" />
            <div className="h-2.5 w-5/6 rounded-full bg-subtle" />
          </div>
        </div>
      ))}
    </div>
  );
}
