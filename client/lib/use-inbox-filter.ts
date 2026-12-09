"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, getAiSettings, getCategories, type CategoryColor, type Label } from "@/lib/api";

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
export function matches(label: Pick<Label, "category" | "is_important"> | null | undefined, filter: Filter): boolean {
  if (!label) return false;
  if (filter.categories.length && !filter.categories.includes(label.category)) return false;
  return !filter.important || label.is_important;
}

/** "A", "A and B" or "A, B and C". */
export function listOf(names: string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The filter in words, such as "Business and Professional" or "important Business". */
export function describe(filter: Filter, options: FilterOption[]): string {
  const names = filter.categories.map((slug) => options.find((item) => item.slug === slug)?.name ?? slug);
  if (!filter.important) return listOf(names);
  return names.length ? `important ${listOf(names)}` : "important";
}

/**
 * Which emails the inbox list shows: all of them, or those in the ticked categories and/or marked important.
 * Starts from the default view the user saved in Settings. Kept by the mail layout.
 * `refresh` changes when the saved settings or categories may have changed.
 */
export function useInboxFilter(enabled: boolean, refresh: number) {
  const router = useRouter();
  // false until the settings have been asked for, so the list does not first show everything
  const [ready, setReady] = useState(false);
  const [sortingEnabled, setSortingEnabled] = useState(false);
  const [options, setOptions] = useState<FilterOption[]>([]);
  const [filter, setFilter] = useState<Filter>(NONE);
  const [note, setNote] = useState<string | null>(null);
  const [scan, setScan] = useState({ limit: FIRST_SCAN, enough: ENOUGH });
  const started = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    Promise.all([getAiSettings(), getCategories()])
      .then(([settings, categories]) => {
        if (!current) return;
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
          if (settings.sorting_enabled && view.mode === "chosen") {
            if (view.categories.length || view.important) {
              setFilter({ categories: view.categories, important: view.important });
            } else if (view.unavailable.length) {
              const names = listOf(view.unavailable);
              setNote(
                `Your default ${view.unavailable.length > 1 ? "categories" : "category"} ${names} ${
                  view.unavailable.length > 1 ? "are" : "is"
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
      })
      .catch((cause) => {
        if (!current) return;
        if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
        // without the settings the inbox simply shows everything
        else setReady(true);
      });
    return () => {
      current = false;
    };
  }, [enabled, refresh, router]);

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

  const clear = useCallback(() => {
    setFilter(NONE);
    setScan({ limit: FIRST_SCAN, enough: ENOUGH });
  }, []);

  /** Checks 20 older emails, and wants 10 more matches, counting from what is listed now. */
  const lookFurther = useCallback((loaded: number, found: number) => {
    setScan({ limit: loaded + FURTHER_SCAN, enough: found + FURTHER_ENOUGH });
  }, []);

  return {
    ready,
    sortingEnabled,
    options,
    filter,
    active,
    note,
    dismissNote: () => setNote(null),
    scan,
    setCategory,
    setImportant,
    clear,
    lookFurther,
  };
}

export type InboxFilter = ReturnType<typeof useInboxFilter>;
