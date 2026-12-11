"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AttentionDialog } from "@/components/attention-dialog";
import { CategoryChip } from "@/components/category-chip";
import { CategoryForm, type CategoryValues } from "@/components/category-form";
import { Icon } from "@/components/icon";
import { Switch } from "@/components/switch";
import { Alert, ghostButton, secondaryButton } from "@/components/ui";
import {
  ApiError,
  createCategory,
  getCategories,
  removeCategory,
  switchBuiltIn,
  updateCategory,
  type Categories,
  type OwnCategory,
} from "@/lib/api";
import { emails, nextColor } from "@/lib/categories";
import { useMail } from "@/lib/mail-context";
import { useAiSettings } from "@/lib/use-ai-settings";
import { useCategories } from "@/lib/use-categories";

const card = "flex w-full flex-col gap-3.5 rounded-xl border border-line bg-surface p-6";
const notice = "rounded-lg bg-warning-soft p-3 text-[13px] text-warning";

type Editing = { kind: "new" } | { kind: "edit"; slug: string };
type Asking =
  | { kind: "save"; slug: string; values: CategoryValues }
  | { kind: "remove"; slug: string };

export function CategoriesView() {
  const router = useRouter();
  const { sorting, refreshInbox } = useMail();
  const ai = useAiSettings();
  const { categories, setCategories, failed, reload } = useCategories();

  const [editing, setEditing] = useState<Editing | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // the slug being switched, so a second press waits for the first
  const [switching, setSwitching] = useState<string | null>(null);
  // what happened after a switch, shown under that row
  const [rowNotes, setRowNotes] = useState<{ slug: string; lines: string[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const service = ai.provider?.label ?? "the AI service";

  /** The numbers of emails change while the inbox is sorted, so they are asked for again before they are used. */
  async function refreshCounts() {
    try {
      setCategories(await getCategories());
    } catch {
      // the numbers already shown are used
    }
  }

  async function ask(next: Asking) {
    setFormError(null);
    await refreshCounts();
    setAsking(next);
  }

  /** The inbox has to ask again for every email whose label was removed or renamed. */
  function inboxChanged() {
    sorting.reset();
    refreshInbox();
  }

  function failedWith(cause: unknown, fallback: string): string | null {
    if (cause instanceof ApiError && cause.status === 401) {
      router.replace("/login");
      return null;
    }
    return cause instanceof ApiError && cause.status < 500 && cause.status !== 0 ? cause.message : fallback;
  }

  async function toggleBuiltIn(slug: string, name: string, enabled: boolean) {
    setSwitching(slug);
    setProblem(null);
    setRowNotes(null);
    try {
      const { cleared, ...next } = await switchBuiltIn(slug, enabled);
      setCategories(next);
      if (cleared > 0) inboxChanged();
      if (!enabled) {
        const lines = [
          cleared > 0
            ? `${name} is off. The ${emails(cleared)} labelled ${name} are sorted again, into your other categories, the next time you open your inbox.`
            : `${name} is off. Emails are no longer sorted into it.`,
        ];
        if (slug === "business") lines.push("Business is off. Key information is now listed only for conversations marked important.");
        setRowNotes({ slug, lines });
      }
    } catch (cause) {
      setProblem(failedWith(cause, "Could not save the change. Nothing was changed. Check your connection and try again."));
    } finally {
      setSwitching(null);
    }
  }

  async function toggleOwn(category: OwnCategory, enabled: boolean) {
    setSwitching(category.slug);
    setProblem(null);
    setRowNotes(null);
    try {
      const { category: saved, cleared } = await updateCategory(category.slug, { enabled });
      setCategories((all) => all && { ...all, own: all.own.map((item) => (item.slug === saved.slug ? saved : item)) });
      if (cleared > 0) inboxChanged();
      if (!enabled) {
        setRowNotes({
          slug: category.slug,
          lines: [
            cleared > 0
              ? `${category.name} is off. The ${emails(cleared)} labelled ${category.name} are sorted again, into your other categories, the next time you open your inbox.`
              : `${category.name} is off. Emails are no longer sorted into it.`,
          ],
        });
      }
    } catch (cause) {
      setProblem(failedWith(cause, "Could not save the change. Nothing was changed. Check your connection and try again."));
    } finally {
      setSwitching(null);
    }
  }

  async function create(values: CategoryValues) {
    setSaving(true);
    setFormError(null);
    try {
      const { category } = await createCategory(values);
      setCategories((all) => all && { ...all, own: [...all.own, category] });
      setEditing(null);
      // a new category may fit emails the inbox has already sorted, but those keep their label
      refreshInbox();
    } catch (cause) {
      setFormError(failedWith(cause, "Could not save the category. Nothing was changed. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  }

  async function save(slug: string, values: CategoryValues) {
    const before = categories?.own.find((item) => item.slug === slug);
    if (!before) return;
    setSaving(true);
    setFormError(null);
    try {
      const changes: { name?: string; criteria?: string } = {};
      if (values.name !== before.name) changes.name = values.name;
      if (values.criteria !== before.criteria) changes.criteria = values.criteria;
      const { category } = await updateCategory(slug, changes);
      setCategories((all) => all && { ...all, own: all.own.map((item) => (item.slug === slug ? category : item)) });
      setAsking(null);
      setEditing(null);
      inboxChanged();
    } catch (cause) {
      setFormError(failedWith(cause, "Could not save the category. Nothing was changed. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  }

  async function remove(slug: string) {
    setSaving(true);
    setFormError(null);
    try {
      await removeCategory(slug);
      setCategories((all) => all && { ...all, own: all.own.filter((item) => item.slug !== slug) });
      setAsking(null);
      setEditing(null);
      inboxChanged();
    } catch (cause) {
      setFormError(failedWith(cause, "Could not remove the category. Nothing was changed. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  }

  function dialog(data: Categories) {
    if (!asking) return null;
    const category = data.own.find((item) => item.slug === asking.slug);
    if (!category) return null;
    const count = category.emails;
    const sends = ai.settings?.sorting_enabled
      ? [`Their sender, subject and first part of the text go to ${service} again.`]
      : [];

    if (asking.kind === "remove") {
      return (
        <AttentionDialog
          title={`Remove ${category.name}?`}
          intro={count > 0 ? "The category is deleted for good, and its emails are sorted again." : "No emails have this label yet."}
          points={
            count > 0
              ? [
                  `The ${emails(count)} labelled ${category.name} lose that label.`,
                  "They are sorted again, into your other categories, the next time you open your inbox.",
                  ...sends,
                  "Nothing is deleted from Gmail.",
                ]
              : ["Nothing else changes.", "Nothing is deleted from Gmail."]
          }
          confirm="Remove category"
          working="Removing…"
          danger
          busy={saving}
          error={formError}
          onCancel={() => {
            setAsking(null);
            setFormError(null);
          }}
          onConfirm={() => remove(asking.slug)}
        />
      );
    }

    const criteriaChanged = asking.values.criteria !== category.criteria;
    return (
      <AttentionDialog
        title={`Save changes to ${category.name}?`}
        intro={
          criteriaChanged
            ? "You changed the criteria, so the AI has to read the emails in this category again."
            : `Only the name changed, so nothing has to be sorted again.`
        }
        points={
          criteriaChanged
            ? [
                count > 0 ? `The ${emails(count)} now labelled ${category.name} lose that label.` : "No emails have this label yet.",
                ...(count > 0 ? ["They are sorted again the next time you open your inbox."] : []),
                ...sends,
                "Nothing is changed or deleted in Gmail.",
              ]
            : [
                "The new name shows in your inbox at once.",
                count > 0 ? `The ${emails(count)} keep their label.` : "No emails have this label yet.",
                ...(ai.settings?.sorting_enabled ? [`Nothing is sent to ${service}.`] : []),
              ]
        }
        confirm={criteriaChanged ? "Save and re-sort" : "Save"}
        busy={saving}
        error={formError}
        onCancel={() => {
          setAsking(null);
          setFormError(null);
        }}
        onConfirm={() => save(asking.slug, asking.values)}
      />
    );
  }

  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-160 flex-col items-start gap-4 p-3 md:py-8">
        <Link href="/settings" className={`${ghostButton} hover:bg-subtle hover:text-ink`}>
          <Icon name="back" />
          Back to settings
        </Link>
        <h1 className="text-xl font-semibold">Categories</h1>

        {ai.settings && !ai.settings.sorting_enabled && (
          <div role="status" className={`${notice} w-full`}>
            AI sorting is off. Your categories are saved, but they are used only while inbox sorting is on.{" "}
            <Link href="/settings" className="font-medium underline">
              Open Settings
            </Link>
          </div>
        )}

        {!categories && failed && (
          <div className={card}>
            <div className="flex flex-col gap-2 rounded-lg bg-danger-soft p-4 text-danger" role="alert">
              <p className="font-medium">Could not load your categories</p>
              <p className="text-sm">Your categories are safe. Check your connection and try again.</p>
              <button type="button" onClick={reload} className={`${secondaryButton} self-start`}>
                Try again
              </button>
            </div>
          </div>
        )}

        {!categories && !failed && (
          <div role="status" aria-label="Loading" className={card}>
            <div className="h-4 w-40 rounded bg-subtle" />
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-12 rounded-[10px] bg-subtle" />
            ))}
          </div>
        )}

        {categories && (
          <>
            {problem && <Alert>{problem}</Alert>}

            <section aria-labelledby="built-in" className={card}>
              <div className="flex flex-col gap-1">
                <h2 id="built-in" className="font-semibold">
                  Built-in categories
                </h2>
                <p className="text-[13px] text-muted">The AI sorts each email into one of these. Turn off the ones you do not want.</p>
              </div>
              <ul className="flex flex-col">
                {categories.built_in.map((item) => (
                  <li key={item.slug} className="border-t border-line py-3.5 first:border-t-0 first:pt-1">
                    <div className="flex items-center gap-4">
                      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                        <CategoryChip name={item.name} color={null} />
                        <p id={`desc-${item.slug}`} className="text-[13px] text-muted">
                          {item.description}
                        </p>
                      </div>
                      <Switch
                        checked={item.enabled}
                        label={item.name}
                        describedBy={`desc-${item.slug}`}
                        disabled={switching !== null}
                        onChange={(next) => toggleBuiltIn(item.slug, item.name, next)}
                      />
                    </div>
                    {rowNotes?.slug === item.slug && <Notes lines={rowNotes.lines} />}
                  </li>
                ))}
                <li className="border-t border-line pt-3.5">
                  <div className="flex items-center gap-4">
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                      <CategoryChip name={categories.other.name} color={null} />
                      <p className="text-[13px] text-muted">{categories.other.description}</p>
                    </div>
                    <span className="text-xs text-muted">Always on</span>
                    <Switch checked locked label={`${categories.other.name}, always on`} />
                  </div>
                </li>
              </ul>
            </section>

            <section aria-labelledby="own" className={card}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 id="own" className="font-semibold">
                    Your categories
                  </h2>
                  <p className="text-[13px] text-muted">
                    Add your own and tell the AI when an email belongs in it. Your categories are checked first.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={editing !== null || categories.own.length >= categories.limits.max_custom}
                  onClick={() => {
                    setEditing({ kind: "new" });
                    setFormError(null);
                    setRowNotes(null);
                  }}
                  className={`${secondaryButton} shrink-0`}
                >
                  New category
                </button>
              </div>

              {categories.own.length >= categories.limits.max_custom && (
                <div role="status" className={notice}>
                  You have {categories.limits.max_custom} categories of your own. Remove one, or switch it off, to add
                  another.
                </div>
              )}

              {editing?.kind === "new" && (
                <CategoryForm
                  limits={categories.limits}
                  initial={null}
                  color={nextColor(categories.own)}
                  sortedEmails={0}
                  error={formError}
                  saving={saving}
                  onSave={create}
                  onCancel={() => {
                    setEditing(null);
                    setFormError(null);
                  }}
                />
              )}

              {categories.own.length === 0 && editing === null && (
                <div className="rounded-[10px] bg-subtle p-4">
                  <p className="text-sm font-medium">You have no categories of your own</p>
                  <p className="mt-1 text-[13px] text-muted">
                    The built-in categories above are used to sort your inbox. Add one when they do not fit.
                  </p>
                </div>
              )}

              {categories.own.length > 0 && (
                <ul className="flex flex-col">
                  {categories.own.map((item) => (
                    <li key={item.slug} className="border-t border-line py-3.5 first:border-t-0 first:pt-1">
                      {editing?.kind === "edit" && editing.slug === item.slug ? (
                        <CategoryForm
                          limits={categories.limits}
                          initial={{ name: item.name, slug: item.slug, criteria: item.criteria }}
                          color={item.color}
                          sortedEmails={item.emails}
                          error={asking ? null : formError}
                          saving={saving && !asking}
                          onSave={(values) => ask({ kind: "save", slug: item.slug, values })}
                          onCancel={() => {
                            setEditing(null);
                            setFormError(null);
                          }}
                          onRemove={() => ask({ kind: "remove", slug: item.slug })}
                        />
                      ) : (
                        <>
                          <div className="flex items-center gap-3">
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                              <div className="flex min-w-0 items-center gap-2">
                                <CategoryChip name={item.name} color={item.color} />
                                <span className="truncate text-xs text-muted">{item.slug}</span>
                              </div>
                              <p id={`desc-${item.slug}`} className="truncate text-[13px] text-muted" title={item.criteria}>
                                {item.criteria}
                              </p>
                              <p className="text-xs text-muted">{item.enabled ? emails(item.emails) : "Not used while it is off"}</p>
                            </div>
                            <Switch
                              checked={item.enabled}
                              label={item.name}
                              describedBy={`desc-${item.slug}`}
                              disabled={switching !== null || editing !== null}
                              onChange={(next) => toggleOwn(item, next)}
                            />
                            <button
                              type="button"
                              disabled={editing !== null}
                              onClick={() => {
                                setEditing({ kind: "edit", slug: item.slug });
                                setFormError(null);
                                setRowNotes(null);
                                void refreshCounts();
                              }}
                              aria-label={`Edit ${item.name}`}
                              className="px-1.5 text-sm font-medium text-accent enabled:hover:underline disabled:opacity-45"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={editing !== null}
                              onClick={() => ask({ kind: "remove", slug: item.slug })}
                              aria-label={`Remove ${item.name}`}
                              className="px-1.5 text-sm font-medium text-danger enabled:hover:underline disabled:opacity-45"
                            >
                              Remove
                            </button>
                          </div>
                          {rowNotes?.slug === item.slug && <Notes lines={rowNotes.lines} />}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <p className="text-xs text-muted">
                {categories.own.length} of {categories.limits.max_custom} used. Your criteria are sent to {service}, with
                the sender, subject and first part of each email, when your inbox is sorted.
              </p>
            </section>

            {dialog(categories)}
          </>
        )}
      </div>
    </div>
  );
}

function Notes({ lines }: { lines: string[] }) {
  return (
    <div role="status" className={`${notice} mt-3 flex flex-col gap-1`}>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
