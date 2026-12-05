import { EmailBody } from "@/components/email-body";
import { Icon } from "@/components/icon";
import { Avatar } from "@/components/ui";
import type { Message } from "@/lib/api";
import { fullDate, initials, senderAddress, senderName } from "@/lib/format";

const iconButton = "flex size-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle";

/** One email of a conversation. Closed, it is a single preview line. */
export function MessageCard({
  message,
  userEmail,
  open,
  collapsible,
  onToggle,
  onReply,
}: {
  message: Message;
  userEmail: string;
  open: boolean;
  collapsible: boolean;
  onToggle: () => void;
  onReply: () => void;
}) {
  const to = senderAddress(message.to).toLowerCase() === userEmail.toLowerCase() ? "me" : message.to;

  return (
    <article className="rounded-xl border border-line bg-surface p-4 md:px-5">
      <header className="flex items-center gap-3">
        <Avatar initials={initials(message.from)} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{senderName(message.from)}</p>
          <p className={`text-[13px] text-muted ${open ? "break-words" : "truncate"}`}>
            {open ? `${senderAddress(message.from)} · to ${to}` : preview(message)}
          </p>
          <p className="text-xs text-muted sm:hidden">{fullDate(message.date)}</p>
        </div>
        <p className="shrink-0 text-xs text-muted max-sm:hidden">{fullDate(message.date)}</p>
        <button
          type="button"
          onClick={onReply}
          aria-label={`Reply to ${senderName(message.from)}`}
          title="Reply to this message"
          className={`${iconButton} border border-line`}
        >
          <Icon name="reply" />
        </button>
        {collapsible && (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label={open ? "Hide this email" : "Show this email"}
            className={iconButton}
          >
            <Icon name="chevron" className={`size-4 ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </header>
      {open && (
        <div className="mt-4 text-sm leading-6">
          <EmailBody message={message} />
          {message.attachments.length > 0 && (
            <ul aria-label="Attachments" className="mt-3 flex flex-wrap gap-2">
              {message.attachments.map((name, index) => (
                <li
                  key={index}
                  className="flex max-w-full items-center gap-2 rounded-lg bg-subtle px-3 py-2 text-[13px] font-medium"
                >
                  <Icon name="paperclip" className="size-4 text-muted" />
                  <span className="truncate">{name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

/** The start of the email as plain text. */
function preview(message: Message): string {
  let text = message.text;
  if (!text.trim() && message.html) {
    // a parsed document is never shown, so nothing in it runs or loads
    // the added space keeps the words of neighbouring paragraphs apart
    const spaced = message.html.replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>/gi, "$& ");
    const parsed = new DOMParser().parseFromString(spaced, "text/html");
    parsed.querySelectorAll("style, script").forEach((element) => element.remove());
    text = parsed.body.textContent ?? "";
  }
  return text.replace(/\s+/g, " ").trim().slice(0, 160);
}
