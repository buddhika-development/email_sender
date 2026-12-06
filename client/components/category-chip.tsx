import type { CategoryColor } from "@/lib/api";

// written out in full, so Tailwind finds every class
const COLORS: Record<CategoryColor | "none", string> = {
  none: "bg-subtle text-muted",
  teal: "bg-teal-soft text-teal",
  blue: "bg-blue-soft text-blue",
  violet: "bg-violet-soft text-violet",
};

/** The name of a category. The user's own categories have a colour, the built-in ones do not. */
export function CategoryChip({ name, color }: { name: string; color: CategoryColor | null }) {
  return (
    <span
      className={`inline-flex h-5 max-w-full items-center rounded-full px-2 text-xs font-semibold ${COLORS[color ?? "none"]}`}
    >
      <span className="truncate">{name}</span>
    </span>
  );
}
