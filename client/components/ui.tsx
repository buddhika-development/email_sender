import { Icon, type IconName } from "@/components/icon";

const button =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-45";

export const primaryButton = `${button} bg-primary text-white enabled:hover:brightness-110`;
export const secondaryButton = `${button} border border-line-strong bg-surface text-ink enabled:hover:bg-subtle`;
export const ghostButton = `${button} text-muted enabled:hover:bg-subtle enabled:hover:text-ink`;

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
        <Icon name="mail" className="size-4.5" />
      </span>
      <span className="text-[15px] font-semibold whitespace-nowrap">Email Sender</span>
    </span>
  );
}

export function Avatar({ initials }: { initials: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-text"
    >
      {initials}
    </span>
  );
}

export function Alert({
  kind = "error",
  children,
}: {
  kind?: "error" | "success";
  children: React.ReactNode;
}) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-lg p-3 text-sm ${
        kind === "error" ? "bg-danger-soft text-danger" : "bg-success-soft text-success"
      }`}
    >
      <Icon name={kind === "error" ? "alert" : "check"} className="mt-0.5 size-4" />
      <p className="min-w-0 break-words">{children}</p>
    </div>
  );
}

/** A centred message for an empty or failed area, with an optional action. */
export function EmptyState({
  icon,
  title,
  danger = false,
  children,
  action,
}: {
  icon: IconName;
  title: string;
  danger?: boolean;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
      <span
        className={`flex size-16 items-center justify-center rounded-full ${
          danger ? "bg-danger-soft text-danger" : "bg-primary-soft text-accent"
        }`}
      >
        <Icon name={icon} className="size-7" />
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="max-w-xs text-sm break-words text-muted" role={danger ? "alert" : undefined}>
        {children}
      </p>
      {action}
    </div>
  );
}
