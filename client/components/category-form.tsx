"use client";

import { useId, useState } from "react";

import { CategoryChip } from "@/components/category-chip";
import { Alert, primaryButton, secondaryButton } from "@/components/ui";
import type { Categories, CategoryColor } from "@/lib/api";
import { emails, isSlug, slugify } from "@/lib/categories";

const field =
  "w-full rounded-lg border bg-surface px-3 text-sm text-ink disabled:bg-subtle disabled:text-muted aria-invalid:border-danger border-line-strong";

export type CategoryValues = { name: string; slug: string; criteria: string };

/** Where a message from the server belongs, judged by its words. */
function fieldOf(message: string): "name" | "slug" | "criteria" | null {
  const text = message.toLowerCase();
  if (text.includes("slug")) return "slug";
  if (text.includes("name")) return "name";
  if (text.includes("characters") || text.includes("describe")) return "criteria";
  return null;
}

/**
 * The form for a new category, or for changing one of the user's own.
 * Saving is done by the parent, which may ask the user first. It answers with a message if it fails.
 */
export function CategoryForm({
  limits,
  initial,
  color,
  sortedEmails,
  error,
  saving,
  onSave,
  onCancel,
  onRemove,
}: {
  limits: Categories["limits"];
  /** the saved category when changing one; the slug cannot change then */
  initial: CategoryValues | null;
  color: CategoryColor;
  /** how many emails now carry this category's label */
  sortedEmails: number;
  error: string | null;
  saving: boolean;
  onSave: (values: CategoryValues) => void;
  onCancel: () => void;
  onRemove?: () => void;
}) {
  const id = useId();
  const editing = initial !== null;
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  // until the user types in the slug box, it follows the name
  const [slugEdited, setSlugEdited] = useState(false);
  const [criteria, setCriteria] = useState(initial?.criteria ?? "");
  const [tried, setTried] = useState(false);

  const cleanName = name.trim().replace(/\s+/g, " ");
  const cleanCriteria = criteria.trim();
  const shownSlug = editing || slugEdited ? slug : slugify(name, limits.max_slug);

  const problems = {
    name: cleanName ? null : "Give the category a name.",
    slug: isSlug(shownSlug, limits.max_slug)
      ? null
      : `Use lowercase letters, numbers and single dashes, up to ${limits.max_slug} characters.`,
    criteria:
      cleanCriteria.length >= limits.min_criteria
        ? null
        : `Write at least ${limits.min_criteria} characters, so the AI knows what to look for.`,
  };
  // what the server said, shown at the field it is about until the user changes something
  const [dismissed, setDismissed] = useState<string | null>(null);
  const server = error && error !== dismissed ? error : null;
  const serverField = server ? fieldOf(server) : null;
  const show = (key: keyof typeof problems) =>
    (tried || (key === "criteria" && cleanCriteria.length > 0 && criteria !== initial?.criteria)) && problems[key]
      ? problems[key]
      : serverField === key
        ? server
        : null;

  const changed = editing && (cleanName !== initial.name || cleanCriteria !== initial.criteria);
  const valid = !problems.name && !problems.slug && !problems.criteria;
  const criteriaChanged = editing && cleanCriteria !== initial.criteria;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setTried(true);
    setDismissed(null);
    if (!valid || saving) return;
    onSave({ name: cleanName, slug: shownSlug, criteria: cleanCriteria });
  }

  const generalError = server && !serverField ? server : null;

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={editing ? `Edit ${initial.name}` : "New category"}
      className="flex flex-col gap-4 rounded-xl border border-primary p-4"
    >
      <h3 className="font-semibold">{editing ? `Edit ${initial.name}` : "New category"}</h3>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${id}-name`} className="text-[13px] font-medium">
            Name
          </label>
          <span className="text-xs text-muted">
            {cleanName.length} / {limits.max_name}
          </span>
        </div>
        <input
          id={`${id}-name`}
          type="text"
          value={name}
          maxLength={limits.max_name}
          disabled={saving}
          aria-invalid={Boolean(show("name"))}
          aria-describedby={show("name") ? `${id}-name-error` : undefined}
          onChange={(event) => {
            setName(event.target.value);
            setDismissed(error);
          }}
          className={`${field} h-10`}
        />
        {show("name") && (
          <p id={`${id}-name-error`} className="text-xs text-danger">
            {show("name")}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-slug`} className="text-[13px] font-medium">
          Slug
        </label>
        <p id={`${id}-slug-help`} className="text-xs text-muted">
          {editing
            ? "Used inside saved labels, so it cannot change after you save."
            : "Letters, numbers and dashes. It follows the name until you edit it, and cannot change after you save."}
        </p>
        <input
          id={`${id}-slug`}
          type="text"
          value={shownSlug}
          maxLength={limits.max_slug}
          disabled={saving || editing}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(show("slug"))}
          aria-describedby={`${id}-slug-help${show("slug") ? ` ${id}-slug-error` : ""}`}
          onChange={(event) => {
            setSlug(event.target.value);
            setSlugEdited(true);
            setDismissed(error);
          }}
          className={`${field} h-10`}
        />
        {show("slug") && (
          <p id={`${id}-slug-error`} className="text-xs text-danger">
            {show("slug")}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${id}-criteria`} className="text-[13px] font-medium">
            Criteria
          </label>
          <span
            className={`text-xs ${cleanCriteria.length > 0 && cleanCriteria.length < limits.min_criteria ? "text-danger" : "text-muted"}`}
          >
            {cleanCriteria.length} / {limits.max_criteria}
          </span>
        </div>
        <p id={`${id}-criteria-help`} className="text-xs text-muted">
          Say what to look for in an email, and what does not belong. The AI reads this for every email it sorts.
        </p>
        <textarea
          id={`${id}-criteria`}
          value={criteria}
          rows={4}
          maxLength={limits.max_criteria}
          disabled={saving}
          aria-invalid={Boolean(show("criteria"))}
          aria-describedby={`${id}-criteria-help${show("criteria") ? ` ${id}-criteria-error` : ""}`}
          onChange={(event) => {
            setCriteria(event.target.value);
            setDismissed(error);
          }}
          className={`${field} resize-y py-2.5 leading-6`}
        />
        {show("criteria") && (
          <p id={`${id}-criteria-error`} className="text-xs text-danger">
            {show("criteria")}
          </p>
        )}
      </div>

      {criteriaChanged && sortedEmails > 0 && (
        <div role="status" className="rounded-lg bg-warning-soft p-3 text-[13px] text-warning">
          Changing the criteria removes the {initial.name} label from the {emails(sortedEmails)} already sorted. They
          are sorted again the next time you open your inbox.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <CategoryChip name={cleanName || "Name"} color={color} />
        The colour is chosen for you. This is how the category looks in your inbox.
      </div>

      {generalError && <Alert>{generalError}</Alert>}

      <div className="flex flex-wrap items-center gap-2">
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            disabled={saving}
            className="h-10 rounded-lg px-1 text-sm font-medium text-danger enabled:hover:underline disabled:opacity-45"
          >
            Remove category
          </button>
        )}
        <span className="flex-1" />
        <button type="button" onClick={onCancel} disabled={saving} className={secondaryButton}>
          Cancel
        </button>
        <button type="submit" disabled={saving || (editing && !changed)} className={primaryButton}>
          {saving ? "Saving…" : editing ? "Save changes" : "Save category"}
        </button>
      </div>
    </form>
  );
}
