"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "@/components/icon";
import { CategoryChip } from "@/components/category-chip";
import { Alert, ghostButton, secondaryButton } from "@/components/ui";
import { ApiError, saveAiProvider, saveInboxView, saveSorting, type AiProvider } from "@/lib/api";
import { useMail } from "@/lib/mail-context";
import { useAiSettings } from "@/lib/use-ai-settings";
import { useCategories } from "@/lib/use-categories";

export function SettingsView() {
  const ai = useAiSettings();
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-160 flex-col items-start gap-4 p-3 md:py-8">
        <Link href="/inbox" className={`${ghostButton} hover:bg-subtle hover:text-ink`}>
          <Icon name="back" />
          Back to inbox
        </Link>
        <h1 className="text-xl font-semibold">Settings</h1>
        <AiWriting ai={ai} />
        <InboxSorting ai={ai} />
        <CategoriesCard />
        <InboxViewCard ai={ai} />
      </div>
    </div>
  );
}

type Ai = ReturnType<typeof useAiSettings>;

/** The choice of AI service. It is saved at once and used for drafts and sorting. */
function AiWriting({ ai }: { ai: Ai }) {
  const router = useRouter();
  const { settings, setSettings, provider, failed, reload } = ai;
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(option: AiProvider) {
    if (saving || option.id === settings?.selected) return;
    setSaving(true);
    setSaved(null);
    setError(null);
    try {
      // the old choice stays shown until the server has saved the new one
      setSettings(await saveAiProvider(option.id));
      setSaved(option.label);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
      else {
        setError("Could not save your choice. Try again.");
        // the list of services may have changed
        reload();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="ai-writing"
      className="flex w-full flex-col gap-3.5 rounded-xl border border-line bg-surface p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="ai-writing" className="font-semibold">
          AI writing
        </h2>
        <p className="text-[13px] text-muted">
          Choose the AI service for your drafts and inbox sorting. It is used on web and mobile.
        </p>
      </div>

      {!settings && failed && (
        <>
          <Alert>Could not load the AI services.</Alert>
          <button type="button" onClick={reload} className={`${secondaryButton} self-start`}>
            Try again
          </button>
        </>
      )}

      {!settings && !failed && (
        <div role="status" aria-label="Loading" className="flex flex-col gap-2">
          <div className="h-12.5 rounded-[10px] bg-subtle" />
          <div className="h-12.5 rounded-[10px] bg-subtle" />
        </div>
      )}

      {settings && settings.providers.length === 0 && <Alert>AI writing is not set up on the server.</Alert>}

      {settings && settings.providers.length > 0 && (
        <>
          {!provider && <Alert>The AI service you chose is not available. Choose another one.</Alert>}
          <fieldset aria-busy={saving} className="flex flex-col gap-2">
            <legend className="sr-only">AI service</legend>
            {settings.providers.map((option) => {
              const on = option.id === settings.selected;
              return (
                <label
                  key={option.id}
                  className={`flex min-h-12.5 cursor-pointer items-center justify-between gap-3 rounded-[10px] border px-4 text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-accent ${
                    on ? "border-primary bg-primary-soft" : "border-line-strong hover:bg-subtle"
                  } ${saving ? "opacity-60" : ""}`}
                >
                  <input
                    type="radio"
                    name="ai-provider"
                    value={option.id}
                    checked={on}
                    onChange={() => choose(option)}
                    className="sr-only"
                  />
                  {option.label}
                  {on && <Icon name="check" className="size-4.5 text-accent" />}
                </label>
              );
            })}
          </fieldset>
          {settings.providers.length === 1 && (
            <p className="text-xs text-muted">This is the only service set up on the server.</p>
          )}
        </>
      )}

      {saved && <Alert kind="success">Saved. New drafts are written by {saved}.</Alert>}
      {error && <Alert>{error}</Alert>}

      <p className="text-xs text-muted">
        {settings?.sorting_enabled
          ? "Used for your drafts, and to sort your inbox while sorting is on."
          : "A conversation is sent to this service only when you ask for a draft."}
      </p>
    </section>
  );
}

/** Turning this on lets the app send email text to the AI service without being asked each time. */
function InboxSorting({ ai }: { ai: Ai }) {
  const router = useRouter();
  const { sorting, refreshInbox } = useMail();
  const { settings, setSettings, provider, reload } = ai;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // the other card says when the settings cannot be loaded
  if (!settings) return null;

  const on = settings.sorting_enabled;
  // it can always be turned off, but only turned on with a service that works
  const unavailable = !on && !provider;
  const service = provider?.label ?? "the AI service";

  async function toggle() {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveSorting(!on);
      setSettings(saved);
      if (!saved.sorting_enabled) sorting.turnOff();
      // the list then learns the new setting, and sorting starts if it is on
      refreshInbox();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
      else {
        setError(`Could not save. Sorting is still ${on ? "on" : "off"}.`);
        reload();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="inbox-sorting"
      className="flex w-full flex-col gap-3.5 rounded-xl border border-line bg-surface p-6"
    >
      <div className="flex items-center gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="inbox-sorting" className="font-semibold">
            Sort my inbox with AI
          </h2>
          <p id="inbox-sorting-about" className="text-[13px] text-muted">
            Gives each conversation a category and marks the important ones. Lists the key points of important and
            business conversations when you open them.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="inbox-sorting"
          aria-describedby="inbox-sorting-about inbox-sorting-privacy"
          disabled={saving || unavailable}
          onClick={toggle}
          className={`flex h-6.5 w-11 shrink-0 items-center rounded-full p-0.75 transition-colors disabled:opacity-40 ${
            on ? "justify-end bg-primary" : "justify-start bg-line-strong"
          }`}
        >
          <span aria-hidden="true" className={`size-5 rounded-full ${on ? "bg-white" : "bg-surface"}`} />
        </button>
      </div>

      {unavailable && <Alert>Choose an available AI service first.</Alert>}
      {error && <Alert>{error}</Alert>}

      <p id="inbox-sorting-privacy" className="text-xs text-muted">
        {on ? `On. ${provider?.label ?? "The AI service"} receives` : `Off. If you turn this on, ${service} receives`}{" "}
        the sender, subject and first part of each email as your inbox loads, and the latest messages of important and
        business conversations you open.
      </p>
    </section>
  );
}

/** A way into the page where the categories are managed, with what is set now. */
function CategoriesCard() {
  const { categories, failed, reload } = useCategories();

  let summary = "Loading…";
  let detail = "";
  if (categories) {
    const builtIn = categories.built_in.length + 1;
    const on = categories.built_in.filter((item) => item.enabled).length + 1;
    const own = categories.own.length;
    summary = `${on === builtIn ? `${builtIn} built-in` : `${on} of ${builtIn} built-in on`}, ${own === 0 ? "none of your own" : `${own} of your own`}`;
    detail = categories.own.some((item) => item.enabled)
      ? "Your categories are checked first."
      : "Built-in categories are used until you add your own.";
  }

  return (
    <section
      aria-labelledby="categories"
      className="flex w-full flex-col gap-3.5 rounded-xl border border-line bg-surface p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="categories" className="font-semibold">
          Categories
        </h2>
        <p className="text-[13px] text-muted">Choose which categories the AI sorts your inbox into, and add your own.</p>
      </div>
      {failed ? (
        <Alert>Could not load your categories.</Alert>
      ) : (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">{summary}</p>
            {detail && <p className="text-xs text-muted">{detail}</p>}
          </div>
          <Link href="/settings/categories" className={`${secondaryButton} shrink-0`}>
            Manage categories
          </Link>
        </div>
      )}
      {failed && (
        <button type="button" onClick={reload} className={`${secondaryButton} self-start`}>
          Try again
        </button>
      )}
    </section>
  );
}

type ViewChoice = { mode: "all" | "chosen"; categories: string[]; important: boolean };

/**
 * What the inbox shows when it opens: all emails, or chosen categories and/or only important ones.
 * Saved at once. A choice with nothing ticked is not saved until something is ticked.
 */
function InboxViewCard({ ai }: { ai: Ai }) {
  const router = useRouter();
  const { settings, setSettings } = ai;
  const { categories } = useCategories();
  // what is shown while a choice is being made or saved; empty means the saved one
  const [draft, setDraft] = useState<ViewChoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!settings) return null;

  const saved = settings.inbox_view;
  const view = draft ?? { mode: saved.mode, categories: saved.categories, important: saved.important };
  const off = !settings.sorting_enabled;
  const options = categories
    ? [
        ...categories.built_in.filter((item) => item.enabled).map((item) => ({ slug: item.slug, name: item.name, color: null })),
        { slug: categories.other.slug, name: categories.other.name, color: null },
        ...categories.own.filter((item) => item.enabled).map((item) => ({ slug: item.slug, name: item.name, color: item.color })),
      ]
    : [];

  async function choose(next: ViewChoice) {
    setError(null);
    setDraft(next);
    // nothing ticked yet: wait for the first tick
    if (next.mode === "chosen" && !next.categories.length && !next.important) return;
    setSaving(true);
    try {
      setSettings(
        await saveInboxView(
          next.mode === "all" ? { mode: "all" } : { mode: "chosen", categories: next.categories, important: next.important },
        ),
      );
      setDraft(null);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
      else {
        setError("Could not save your choice. Your old choice is kept.");
        setDraft(null);
      }
    } finally {
      setSaving(false);
    }
  }

  function tick(slug: string, on: boolean) {
    const rest = view.categories.filter((item) => item !== slug);
    void choose({ ...view, categories: on ? [...rest, slug] : rest });
  }

  const row = (on: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-[10px] border px-4 py-3 has-focus-visible:ring-2 has-focus-visible:ring-accent ${
      on ? "border-primary bg-primary-soft" : "border-line-strong hover:bg-subtle"
    } ${off ? "cursor-not-allowed opacity-60" : ""}`;

  return (
    <section
      aria-labelledby="inbox-view"
      className="flex w-full flex-col gap-3.5 rounded-xl border border-line bg-surface p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="inbox-view" className="font-semibold">
          Inbox view
        </h2>
        <p className="text-[13px] text-muted">Choose what your inbox shows when you open it.</p>
      </div>

      {off && (
        <p className="rounded-lg bg-subtle p-3 text-[13px] text-muted">
          Turn on Sort my inbox with AI to choose a default view. Filtering needs the categories the AI gives.
        </p>
      )}

      <fieldset aria-busy={saving} disabled={off || saving} className="flex flex-col gap-2.5">
        <legend className="sr-only">Inbox view</legend>
        <label className={row(view.mode === "all")}>
          <input
            type="radio"
            name="inbox-view"
            checked={view.mode === "all"}
            onChange={() => void choose({ mode: "all", categories: [], important: false })}
            className="mt-0.5 size-4.5 accent-primary"
          />
          <span className="flex flex-col">
            <span className="text-sm font-medium">All emails</span>
            <span className="text-[13px] text-muted">Shows every email, the way it works today.</span>
          </span>
        </label>

        <div className={row(view.mode === "chosen")}>
          <input
            id="inbox-view-chosen"
            type="radio"
            name="inbox-view"
            checked={view.mode === "chosen"}
            onChange={() => void choose({ mode: "chosen", categories: saved.categories, important: saved.important })}
            className="mt-0.5 size-4.5 accent-primary"
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <label htmlFor="inbox-view-chosen" className="flex flex-col">
              <span className="text-sm font-medium">Chosen categories</span>
              <span className="text-[13px] text-muted">
                Opens already filtered. The first time may take a moment while the AI sorts your emails.
              </span>
            </label>

            {view.mode === "chosen" && (
              <div className="mt-3 flex flex-col border-t border-line pt-2">
                {!categories && <p className="py-2 text-[13px] text-muted">Loading your categories…</p>}
                {options.map((option) => (
                  <label key={option.slug} className="flex min-h-9 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={view.categories.includes(option.slug)}
                      onChange={(event) => tick(option.slug, event.target.checked)}
                      className="size-4.5 accent-primary"
                    />
                    <CategoryChip name={option.name} color={option.color} />
                  </label>
                ))}
                <label className="mt-1 flex cursor-pointer items-start gap-2.5 border-t border-line pt-2.5">
                  <input
                    type="checkbox"
                    checked={view.important}
                    onChange={(event) => void choose({ ...view, important: event.target.checked })}
                    className="mt-0.5 size-4.5 accent-primary"
                  />
                  <span className="flex flex-col">
                    <span className="text-sm">Only important emails</span>
                    <span className="text-xs text-muted">Only emails the AI marked as important</span>
                  </span>
                </label>
                {!view.categories.length && !view.important && (
                  <p className="mt-2 text-xs text-muted">Tick at least one to save this choice.</p>
                )}
              </div>
            )}
          </div>
        </div>
      </fieldset>

      {saved.mode === "chosen" && saved.unavailable.length > 0 && (
        <p className="text-xs text-warning">
          {saved.unavailable.join(", ")} {saved.unavailable.length > 1 ? "are" : "is"} not available any more and left out.
        </p>
      )}
      {error && <Alert>{error}</Alert>}
      {!off && !error && (
        <p className="text-xs text-muted">Saved at once. The same choice is used on the web and on your phone.</p>
      )}
    </section>
  );
}
