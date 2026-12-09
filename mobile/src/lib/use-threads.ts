import { useCallback, useRef, useState } from 'react';

import { ApiError, getThreads, type ThreadSummary } from '@/lib/api';

/** The conversations of the inbox or of one search, loaded page by page. */
export function useThreads(query: string) {
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [nextPage, setNextPage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // the search the shown conversations belong to, and whether the server may sort them
  const [source, setSource] = useState<{ query: string; sortingEnabled: boolean } | null>(null);
  // answers for an older search must not replace the newer one
  const shownQuery = useRef(query);
  // true once older pages were loaded: a reload must then keep them
  const extended = useRef(false);
  const busyMore = useRef(false);

  const load = useCallback(async (force?: boolean) => {
    if (shownQuery.current !== query) {
      shownQuery.current = query;
      extended.current = false;
      setThreads([]);
      setNextPage(null);
      setError(null);
      setLoading(true);
    }
    try {
      const page = await getThreads(query, undefined, force);
      if (shownQuery.current !== query) return;
      const ids = new Set(page.threads.map((thread) => thread.id));
      setThreads((shown) =>
        extended.current ? [...page.threads, ...shown.filter((thread) => !ids.has(thread.id))] : page.threads,
      );
      if (!extended.current) setNextPage(page.next_page_token);
      setSource({ query, sortingEnabled: page.sorting_enabled });
      setError(null);
    } catch (cause) {
      if (shownQuery.current === query) setError(messageOf(cause));
    } finally {
      if (shownQuery.current === query) setLoading(false);
    }
  }, [query]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }, [load]);

  const retry = useCallback(() => {
    setError(null);
    setLoading(true);
    void load();
  }, [load]);

  const loadMore = useCallback(async () => {
    if (!nextPage || busyMore.current) return;
    busyMore.current = true;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await getThreads(query, nextPage);
      if (shownQuery.current !== query) return;
      extended.current = true;
      setSource({ query, sortingEnabled: page.sorting_enabled });
      setThreads((shown) => {
        // new mail can shift the pages, so skip conversations already listed
        const ids = new Set(shown.map((thread) => thread.id));
        return [...shown, ...page.threads.filter((thread) => !ids.has(thread.id))];
      });
      setNextPage(page.next_page_token);
    } catch (cause) {
      if (shownQuery.current === query) setError(messageOf(cause));
    } finally {
      busyMore.current = false;
      setLoadingMore(false);
    }
  }, [query, nextPage]);

  // just after the search changes, the old results are still in the list
  const sortingEnabled = source?.query === query ? source.sortingEnabled : null;

  return {
    threads,
    sortingEnabled,
    nextPage,
    loading,
    refreshing,
    loadingMore,
    error,
    load,
    refresh,
    retry,
    loadMore,
  };
}

function messageOf(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Could not load your mail.';
}
