import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { getAiSettings, getCategories, type CategoryColor, type Label } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

/** A category that can be ticked in the filter. */
export type FilterOption = { slug: string; name: string; color: CategoryColor | null };

export type Filter = { categories: string[]; important: boolean };

/** The newest emails checked at first, and how many matches are enough. */
const FIRST_SCAN = 40;
const ENOUGH = 10;
/** One more step of "Look further back". */
const FURTHER_SCAN = 20;
const FURTHER_ENOUGH = 10;

const NONE: Filter = { categories: [], important: false };

/** Whether a sorted conversation belongs in the filtered list. Unsorted ones do not. */
export function matches(label: Pick<Label, 'category' | 'is_important'> | null | undefined, filter: Filter): boolean {
  if (!label) return false;
  if (filter.categories.length && !filter.categories.includes(label.category)) return false;
  return !filter.important || label.is_important;
}

/** "A", "A and B" or "A, B and C". */
export function listOf(names: string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The filter in words, such as "Business and Professional" or "important Business". */
export function describe(filter: Filter, options: FilterOption[]): string {
  const names = filter.categories.map((slug) => options.find((item) => item.slug === slug)?.name ?? slug);
  if (!filter.important) return listOf(names);
  return names.length ? `important ${listOf(names)}` : 'important';
}

type InboxFilterState = {
  /** false until the settings have been asked for, so the list does not first show everything */
  ready: boolean;
  sortingEnabled: boolean;
  options: FilterOption[];
  filter: Filter;
  /** a filter is in use: sorting is on and something is ticked */
  active: boolean;
  /** why the saved default was not applied, if it was not */
  note: string | null;
  dismissNote: () => void;
  scan: { limit: number; enough: number };
  setCategory: (slug: string, on: boolean) => void;
  setImportant: (important: boolean) => void;
  /** replaces the whole filter, for the filter sheet */
  setAll: (filter: Filter) => void;
  clear: () => void;
  /** Checks 20 older emails, and wants 10 more matches, counting from what is listed now. */
  lookFurther: (loaded: number, found: number) => void;
  /** asks the server again, such as after the settings or categories were changed */
  reload: () => Promise<void>;
};

const InboxFilterContext = createContext<InboxFilterState | null>(null);

export function useInboxFilter(): InboxFilterState {
  const value = useContext(InboxFilterContext);
  if (!value) throw new Error('useInboxFilter must be used inside InboxFilterProvider.');
  return value;
}

/**
 * Which emails the inbox list shows: all of them, or those in the ticked categories and/or marked important.
 * Starts from the default view saved in Settings, which is applied once when the inbox first opens.
 * It sits above the screens, so the filter stays while a conversation is open.
 */
export function InboxFilterProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [ready, setReady] = useState(false);
  const [sortingEnabled, setSortingEnabled] = useState(false);
  const [options, setOptions] = useState<FilterOption[]>([]);
  const [filter, setFilter] = useState<Filter>(NONE);
  const [note, setNote] = useState<string | null>(null);
  const [scan, setScan] = useState({ limit: FIRST_SCAN, enough: ENOUGH });
  const started = useRef(false);
  // only the answer to the newest question counts
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const attempt = ++latest.current;
    try {
      const [settings, categories] = await Promise.all([getAiSettings(), getCategories()]);
      if (attempt !== latest.current) return;
      const found: FilterOption[] = [
        ...categories.built_in.filter((item) => item.enabled).map((item) => ({ slug: item.slug, name: item.name, color: null })),
        { slug: categories.other.slug, name: categories.other.name, color: null },
        ...categories.own.filter((item) => item.enabled).map((item) => ({ slug: item.slug, name: item.name, color: item.color })),
      ];
      const usable = new Set(found.map((item) => item.slug));
      setOptions(found);
      setSortingEnabled(settings.sorting_enabled);

      if (!started.current) {
        // the saved default is applied once, when the inbox first opens
        started.current = true;
        const view = settings.inbox_view;
        if (settings.sorting_enabled && view.mode === 'chosen') {
          if (view.categories.length || view.important) {
            setFilter({ categories: view.categories, important: view.important });
          } else if (view.unavailable.length) {
            const many = view.unavailable.length > 1;
            setNote(
              `Your default ${many ? 'categories' : 'category'} ${listOf(view.unavailable)} ${
                many ? 'are' : 'is'
              } not available any more, so all emails are shown.`,
            );
          }
        }
      } else if (!settings.sorting_enabled) {
        setFilter(NONE);
      } else {
        // a category may have been switched off or removed in Settings
        setFilter((now) => {
          const kept = now.categories.filter((slug) => usable.has(slug));
          return kept.length === now.categories.length ? now : { ...now, categories: kept };
        });
      }
      setReady(true);
    } catch {
      // a 401 has already signed the user out; without the settings the inbox simply shows everything
      if (attempt === latest.current) setReady(true);
    }
  }, []);

  // nothing is kept for the next person who signs in on this phone
  const email = user?.email;
  useEffect(
    () => () => {
      latest.current += 1;
      started.current = false;
      setReady(false);
      setSortingEnabled(false);
      setOptions([]);
      setFilter(NONE);
      setNote(null);
      setScan({ limit: FIRST_SCAN, enough: ENOUGH });
    },
    [email],
  );

  const active = sortingEnabled && (filter.categories.length > 0 || filter.important);

  const setCategory = useCallback((slug: string, on: boolean) => {
    setNote(null);
    setFilter((now) => ({
      ...now,
      categories: on ? [...now.categories.filter((item) => item !== slug), slug] : now.categories.filter((item) => item !== slug),
    }));
  }, []);

  const setImportant = useCallback((important: boolean) => {
    setNote(null);
    setFilter((now) => ({ ...now, important }));
  }, []);

  const setAll = useCallback((next: Filter) => {
    setNote(null);
    setFilter(next);
  }, []);

  const clear = useCallback(() => {
    setFilter(NONE);
    setScan({ limit: FIRST_SCAN, enough: ENOUGH });
  }, []);

  const lookFurther = useCallback((loaded: number, found: number) => {
    setScan({ limit: loaded + FURTHER_SCAN, enough: found + FURTHER_ENOUGH });
  }, []);

  const dismissNote = useCallback(() => setNote(null), []);

  const value = useMemo(
    () => ({
      ready,
      sortingEnabled,
      options,
      filter,
      active,
      note,
      dismissNote,
      scan,
      setCategory,
      setImportant,
      setAll,
      clear,
      lookFurther,
      reload,
    }),
    [ready, sortingEnabled, options, filter, active, note, dismissNote, scan, setCategory, setImportant, setAll, clear, lookFurther, reload],
  );

  return <InboxFilterContext.Provider value={value}>{children}</InboxFilterContext.Provider>;
}
