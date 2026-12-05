"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icon";
import { LabelChips } from "@/components/label-chips";
import { Alert, Avatar, EmptyState, secondaryButton } from "@/components/ui";
import { ApiError, getThreads, type ThreadSummary } from "@/lib/api";
import { initials, senderName, shortDate } from "@/lib/format";
import { useMail } from "@/lib/mail-context";

/**
 * One list of conversations. Give it `key={query}` so a new search starts fresh.
 * Raising `reloads` fetches the newest conversations again.
 */
export function ThreadList({
  query,
  reloads,
  onReload,
  onClearSearch,
}: {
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
  const { sorting } = useMail();
  const { observe, attempt } = sorting;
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
    getThreads(query)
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
  }, [query, reloads, showError]);

  // only the inbox is sorted; search results just show the labels they already have
  useEffect(() => {
    if (sortingEnabled !== null) observe(threads, sortingEnabled, !query);
  }, [threads, sortingEnabled, query, attempt, observe]);

  async function loadMore(pageToken: string) {
    setLoading(true);
    setError(null);
    try {
      const page = await getThreads(query, pageToken);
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
  }

  function retry() {
    setError(null);
    setLoading(true);
    onReload();
  }

  if (!threads.length) {
    if (loading) return <Skeleton />;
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
        icon="search"
        title="No messages found"
        action={
          query && (
            <button type="button" onClick={onClearSearch} className={secondaryButton}>
              <Icon name="x" />
              Clear search
            </button>
          )
        }
      >
        {query ? `Nothing matches “${query}”.` : "Your inbox is empty."}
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
      <ul>
        {threads.map((thread) => {
          const selected = thread.id === threadId;
          const arrived = sorting.labels.get(thread.id);
          // a label for an older message no longer counts
          const label = arrived?.last_message_id === thread.last_message_id ? arrived : thread.label;
          const shownLabel = sorting.enabled ? label : null;
          const waiting = !shownLabel && !query && sorting.pending.has(thread.id);
          return (
            <li key={thread.id} className="border-b border-line">
              <Link
                href={`/inbox/${thread.id}`}
                aria-current={selected ? "page" : undefined}
                className={`flex gap-3 px-4 py-3.5 -outline-offset-2 ${
                  selected ? "bg-primary-soft" : "hover:bg-subtle"
                }`}
              >
                <Avatar initials={initials(thread.from)} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span
                      className={`min-w-0 flex-1 truncate text-sm ${
                        thread.unread ? "font-semibold" : "font-medium"
                      }`}
                    >
                      {senderName(thread.from)}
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
      {(loading || nextPage) && (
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

function Skeleton() {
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
