import { Icon } from "@/components/icon";
import { EmptyState, primaryButton, secondaryButton } from "@/components/ui";

/** Grey rows that pulse while the real ones are being found. */
export function PlaceholderRows({ count }: { count: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: count }, (_, row) => (
        <div key={row} className="flex animate-pulse gap-3 border-b border-line px-4 py-4 motion-reduce:animate-none">
          <div className="size-9 rounded-full bg-subtle" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <div className="h-2.5 w-2/5 rounded-full bg-subtle" />
            <div className="h-2.5 w-2/3 rounded-full bg-subtle" />
            <div className="h-2.5 w-1/4 rounded-full bg-subtle" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Step({ state, children }: { state: "done" | "doing" | "waiting"; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 text-[13px] ${state === "waiting" ? "text-muted" : ""} ${state === "doing" ? "font-semibold" : ""}`}>
      {state === "done" && <Icon name="check" className="size-4 text-accent" />}
      {state === "doing" && <Icon name="loader" className="size-4 animate-spin text-accent motion-reduce:animate-none" />}
      {state === "waiting" && <span aria-hidden="true" className="size-4 rounded-full border-2 border-line-strong" />}
      <span>{children}</span>
    </li>
  );
}

/**
 * Shown while nothing that fits has been found yet. It says what is happening, step by step,
 * and always offers a way out.
 */
export function FindingCard({
  name,
  loaded,
  checked,
  found,
  onShowAll,
}: {
  name: string;
  loaded: number;
  checked: number;
  found: number;
  onShowAll: () => void;
}) {
  const reading = loaded === 0;
  const percent = reading ? 6 : Math.max(10, Math.round((checked / loaded) * 100));
  return (
    <div role="status" className="m-4 flex flex-col gap-3.5 rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-accent">
          <Icon name="loader" className="size-5.5 animate-spin motion-reduce:animate-none" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">Finding your {name} emails</p>
          <p className="text-[13px] text-muted">The first time takes a moment. Next visits are quicker.</p>
        </div>
      </div>
      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-subtle">
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </div>
      <ol className="flex flex-col gap-2">
        <Step state={reading ? "doing" : "done"}>Reading your inbox</Step>
        <Step state={reading ? "waiting" : "doing"}>
          Sorting with AI{!reading && <span className="font-normal text-muted"> {checked} of {loaded}</span>}
        </Step>
        <Step state="waiting">Showing your emails</Step>
      </ol>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-muted">
          Checked {checked} · found {found}
        </span>
        <button type="button" onClick={onShowAll} className={`${secondaryButton} h-8 px-3`}>
          Show all emails instead
        </button>
      </div>
    </div>
  );
}

/** A slim bar above the list while more emails are still being checked. */
export function FindingStrip({ checked, limit, found }: { checked: number; limit: number; found: number }) {
  return (
    <p role="status" className="flex items-center gap-2 bg-primary-soft px-4 py-2 text-[13px] font-medium text-primary-text">
      <Icon name="loader" className="size-3.5 animate-spin motion-reduce:animate-none" />
      Checking {checked} of {Math.max(limit, checked)} · {found} found
    </p>
  );
}

/** The checked emails had nothing that fits. */
export function NothingFound({
  name,
  checked,
  canLookFurther,
  onLookFurther,
  onShowAll,
}: {
  name: string;
  checked: number;
  canLookFurther: boolean;
  onLookFurther: () => void;
  onShowAll: () => void;
}) {
  return (
    <EmptyState
      icon="inbox"
      title={`No ${name} emails`}
      action={
        <div className="flex flex-col items-center gap-2">
          <div className="flex flex-wrap justify-center gap-2">
            {canLookFurther && (
              <button type="button" onClick={onLookFurther} className={primaryButton}>
                Look further back
              </button>
            )}
            <button type="button" onClick={onShowAll} className={secondaryButton}>
              Show all emails
            </button>
          </div>
          {canLookFurther && <p className="text-xs text-muted">Looking further back sorts 20 more emails with the AI.</p>}
        </div>
      }
    >
      We checked your latest {checked} emails.{canLookFurther ? " Older emails have not been checked yet." : ""}
    </EmptyState>
  );
}
