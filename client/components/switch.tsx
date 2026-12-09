/** An on/off switch. `locked` shows one that is always on. */
export function Switch({
  checked,
  onChange,
  label,
  describedBy,
  disabled = false,
  locked = false,
}: {
  checked: boolean;
  onChange?: (next: boolean) => void;
  label: string;
  describedBy?: string;
  disabled?: boolean;
  locked?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled || locked}
      onClick={() => onChange?.(!checked)}
      className={`flex h-6.5 w-11 shrink-0 items-center rounded-full p-0.75 transition-colors ${
        locked ? "opacity-50" : "disabled:opacity-40"
      } ${checked ? "justify-end bg-primary" : "justify-start bg-line-strong"}`}
    >
      <span aria-hidden="true" className={`size-5 rounded-full ${checked ? "bg-white" : "bg-surface"}`} />
    </button>
  );
}
