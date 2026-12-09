import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, streamLabels, type Label, type ThreadSummary } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

// the server sorts at most one page of the inbox in a request
const BATCH = 20;
// the server sorts for one request per user at a time, so wait for the earlier one to end
const BUSY_WAITS = [1000, 2000, 4000, 8000, 8000, 8000];

export type SortedLabel = Label & { last_message_id: string };

type Waiting = { id: string; last_message_id: string };

/** One run through the waiting conversations. Replacing it makes the old run stop. */
type Run = { queue: Waiting[]; abort: AbortController; busy: boolean; total: number; done: number };

const newRun = (): Run => ({ queue: [], abort: new AbortController(), busy: false, total: 0, done: 0 });

type Sorting = {
  /** null until the server has said */
  enabled: boolean | null;
  labels: ReadonlyMap<string, SortedLabel>;
  /** conversations whose label is being waited for */
  pending: ReadonlySet<string>;
  progress: { done: number; total: number } | null;
  error: string | null;
  /** changes when the list should hand over its conversations again */
  attempt: number;
  /** how many listed conversations `observe` has looked at, so callers know the waiting ones are counted */
  seen: number;
  observe: (threads: ThreadSummary[], sortingEnabled: boolean, sort: boolean) => void;
  retry: () => void;
  /** the labels of some categories were removed, so everything is asked for again */
  reset: () => void;
  turnOff: () => void;
};

const SortingContext = createContext<Sorting | null>(null);

export function useSorting(): Sorting {
  const value = useContext(SortingContext);
  if (!value) throw new Error('useSorting must be used inside SortingProvider.');
  return value;
}

/**
 * Asks the AI to sort the listed conversations and keeps what it answers. It sits above
 * the screens, so the inbox and the open conversation see the same labels.
 */
export function SortingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [labels, setLabels] = useState<ReadonlyMap<string, SortedLabel>>(new Map());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [progress, setProgress] = useState<Sorting['progress']>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [seen, setSeen] = useState(0);
  const run = useRef<Run>(newRun());
  // asked for already, so a reload of the list does not ask again
  const tried = useRef(new Set<string>());

  const stop = useCallback(() => {
    run.current.abort.abort();
    run.current = newRun();
    tried.current.clear();
    setPending(new Set());
    setProgress(null);
    setError(null);
  }, []);

  // nothing is kept for the next person who signs in on this phone
  const email = user?.email;
  useEffect(
    () => () => {
      stop();
      setLabels(new Map());
      setEnabled(null);
    },
    [email, stop],
  );

  const work = useCallback(async (current: Run) => {
    current.busy = true;
    while (current.queue.length && current === run.current) {
      const batch = current.queue.splice(0, BATCH);
      const waiting = new Map(batch.map((item) => [item.id, item.last_message_id]));
      try {
        await whenFree(
          () =>
            streamLabels(
              batch.map((item) => item.id),
              ({ thread_id, ...label }) => {
                const last_message_id = waiting.get(thread_id);
                if (current !== run.current || last_message_id === undefined) return;
                waiting.delete(thread_id);
                current.done += 1;
                setLabels((all) => new Map(all).set(thread_id, { ...label, last_message_id }));
                setPending((ids) => without(ids, [thread_id]));
                setProgress({ done: current.done, total: current.total });
              },
              current.abort.signal,
            ),
          current.abort.signal,
        );
        // the AI may leave one out; it is tried again the next time the app starts
        setPending((ids) => without(ids, [...waiting.keys()]));
      } catch (cause) {
        if (current !== run.current) return;
        // what did not get a label may be asked for again later
        const left = [...waiting].map(([id, last_message_id]) => ({ id, last_message_id }));
        for (const item of [...left, ...current.queue]) tried.current.delete(keyOf(item));
        run.current = newRun();
        setPending(new Set());
        setProgress(null);
        const status = cause instanceof ApiError ? cause.status : 0;
        if (status === 403) setEnabled(false);
        // a 401 has already signed the user out
        else if (status !== 401) setError(cause instanceof ApiError ? cause.message : 'Check your connection.');
        return;
      }
    }
    if (current !== run.current) return;
    run.current = newRun();
    setProgress(null);
  }, []);

  /**
   * Takes note of a loaded list: keeps the labels it came with and, when `sort` is true,
   * asks for the missing ones.
   */
  const observe = useCallback(
    (threads: ThreadSummary[], sortingEnabled: boolean, sort: boolean) => {
      setEnabled(sortingEnabled);
      setSeen(threads.length);
      if (!sortingEnabled) {
        stop();
        setLabels(new Map());
        return;
      }

      const known = threads.filter((thread) => thread.label);
      if (known.length) {
        setLabels((all) => {
          const next = new Map(all);
          for (const { id, label, last_message_id } of known) next.set(id, { ...label!, last_message_id });
          return next;
        });
      }
      if (!sort) return;

      const missing = threads.filter((thread) => !thread.label && !tried.current.has(keyOf(thread)));
      if (!missing.length) return;
      const current = run.current;
      for (const { id, last_message_id } of missing) {
        tried.current.add(keyOf({ id, last_message_id }));
        current.queue.push({ id, last_message_id });
      }
      current.total += missing.length;
      setError(null);
      setPending((ids) => new Set([...ids, ...missing.map((thread) => thread.id)]));
      setProgress({ done: current.done, total: current.total });
      if (!current.busy) void work(current);
    },
    [stop, work],
  );

  const retry = useCallback(() => {
    setError(null);
    setAttempt((count) => count + 1);
  }, []);

  const reset = useCallback(() => {
    stop();
    setLabels(new Map());
  }, [stop]);

  const turnOff = useCallback(() => {
    stop();
    setEnabled(false);
    setLabels(new Map());
  }, [stop]);

  const value = useMemo(
    () => ({ enabled, labels, pending, progress, error, attempt, seen, observe, retry, reset, turnOff }),
    [enabled, labels, pending, progress, error, attempt, seen, observe, retry, reset, turnOff],
  );

  return <SortingContext.Provider value={value}>{children}</SortingContext.Provider>;
}

function keyOf(item: Waiting): string {
  // a newer message makes it a conversation to sort again
  return `${item.id}:${item.last_message_id}`;
}

function without(ids: ReadonlySet<string>, remove: string[]): ReadonlySet<string> {
  const next = new Set(ids);
  for (const id of remove) next.delete(id);
  return next;
}

/** Runs `start`, trying again for a while if the server says it is already sorting. */
async function whenFree(start: () => Promise<void>, signal: AbortSignal): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await start();
    } catch (cause) {
      // Gmail's own limit is also a 429, and asking again would not help with that one
      const busy = cause instanceof ApiError && cause.status === 429 && cause.message.includes('already being sorted');
      if (!busy || attempt >= BUSY_WAITS.length || signal.aborted) throw cause;
      await new Promise((resolve) => setTimeout(resolve, BUSY_WAITS[attempt]));
      if (signal.aborted) throw cause;
    }
  }
}
