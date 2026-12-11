import { useCallback, useRef, useState } from 'react';

import { ApiError, getThreads, type ThreadSummary } from '@/lib/api';
import type { Folder } from '@/lib/folders';

const NONE: ThreadSummary[] = [];

/** The conversations of one folder or of one search in it, loaded page by page. */
export function useThreads(folder: Folder, query: string) {
  const key = `${folder} ${query}`;
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [nextPage, setNextPage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // the list the shown conversations belong to, and whether the server may sort them
  const [source, setSource] = useState<{ key: string; sortingEnabled: boolean } | null>(null);
  const [listKey, setListKey] = useState(key);
  // answers for an older list must not replace the newer one
  const shownKey = useRef(key);
  // true once older pages were loaded: a reload must then keep them
  const extended = useRef(false);
  const busyMore = useRef(false);

  const load = useCallback(async (force?: boolean) => {
    if (shownKey.current !== key) {
      shownKey.current = key;
      setListKey(key);
      extended.current = false;
      setThreads([]);
      setNextPage(null);
      setError(null);
      setLoading(true);
    }
    try {
      const page = await getThreads(folder, query, undefined, force);
      if (shownKey.current !== key) return;
      const ids = new Set(page.threads.map((thread) => thread.id));
      setThreads((shown) =>
        extended.current ? [...page.threads, ...shown.filter((thread) => !ids.has(thread.id))] : page.threads,
      );
      if (!extended.current) setNextPage(page.next_page_token);
      setSource({ key, sortingEnabled: page.sorting_enabled });
      setError(null);
    } catch (cause) {
      if (shownKey.current === key) setError(messageOf(cause));
    } finally {
      if (shownKey.current === key) setLoading(false);
    }
  }, [folder, query, key]);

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
      const page = await getThreads(folder, query, nextPage);
      if (shownKey.current !== key) return;
      extended.current = true;
      setSource({ key, sortingEnabled: page.sorting_enabled });
      setThreads((shown) => {
        // new mail can shift the pages, so skip conversations already listed
        const ids = new Set(shown.map((thread) => thread.id));
        return [...shown, ...page.threads.filter((thread) => !ids.has(thread.id))];
      });
      setNextPage(page.next_page_token);
    } catch (cause) {
      if (shownKey.current === key) setError(messageOf(cause));
    } finally {
      busyMore.current = false;
      setLoadingMore(false);
    }
  }, [folder, query, key, nextPage]);

  // just after the folder or search changes, the old results must not be shown
  const stale = listKey !== key;
  const sortingEnabled = source?.key === key ? source.sortingEnabled : null;

  return {
    threads: stale ? NONE : threads,
    sortingEnabled,
    nextPage: stale ? null : nextPage,
    loading: stale || loading,
    refreshing,
    loadingMore,
    error: stale ? null : error,
    load,
    refresh,
    retry,
    loadMore,
  };
}

function messageOf(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Could not load your mail.';
}
