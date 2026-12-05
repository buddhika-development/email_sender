import { Icon } from "@/components/icon";
import type { Category, Label } from "@/lib/api";

const NAMES: Record<Category, string> = {
  business: "Business",
  marketing: "Marketing",
  personal: "Personal",
  professional: "Professional",
  other: "Other",
};

const chip = "inline-flex h-5 items-center gap-1 rounded-full px-2 text-xs font-semibold";

/** The category of a conversation, or a placeholder while it is being sorted. */
export function LabelChips({ label }: { label: Label | null }) {
  if (!label) {
    return <span aria-hidden="true" className="mt-1 block h-5 w-18 animate-pulse rounded-full bg-subtle" />;
  }
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {label.is_important && (
        <span className={`${chip} bg-warning-soft text-warning`}>
          <Icon name="alert" className="size-3" />
          Important
        </span>
      )}
      <span className={`${chip} bg-subtle text-muted`}>{NAMES[label.category]}</span>
    </span>
  );
}
