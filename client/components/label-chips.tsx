import { CategoryChip } from "@/components/category-chip";
import { Icon } from "@/components/icon";
import type { Label } from "@/lib/api";

const important = "inline-flex h-5 items-center gap-1 rounded-full bg-warning-soft px-2 text-xs font-semibold text-warning";

/** The category of a conversation, or a placeholder while it is being sorted. */
export function LabelChips({ label }: { label: Label | null }) {
  if (!label) {
    return <span aria-hidden="true" className="mt-1 block h-5 w-18 animate-pulse rounded-full bg-subtle" />;
  }
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {label.is_important && (
        <span className={important}>
          <Icon name="alert" className="size-3" />
          Important
        </span>
      )}
      <CategoryChip name={label.category_name} color={label.category_color} />
    </span>
  );
}
