import type { Message } from "@/lib/api";

// Email HTML is written by strangers, so it is locked down twice:
// - the sandbox (without allow-scripts or allow-same-origin) stops scripts and
//   any access to this app;
// - the policy below blocks everything loaded from outside, which also stops
//   tracking pixels from telling the sender the mail was opened, and forms
//   from sending anything.
const SAFE_HEAD = `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">
<base target="_blank">
<style>body { font-family: Arial, sans-serif; margin: 12px; overflow-wrap: anywhere; }</style>`;

export function EmailBody({ message }: { message: Message }) {
  if (!message.html) {
    return <p className="whitespace-pre-wrap break-words">{message.text}</p>;
  }

  return (
    <iframe
      title="Email content"
      srcDoc={SAFE_HEAD + message.html}
      // popups only, so links open in a new tab
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      // emails assume a white background
      className="h-[50vh] w-full rounded-lg border border-line bg-white [color-scheme:light]"
    />
  );
}
