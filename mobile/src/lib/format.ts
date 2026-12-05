import type { Message } from '@/lib/api';

/** "Anna Perera <anna@example.com>" becomes "Anna Perera". */
export function senderName(from: string): string {
  const name = from.replace(/<[^>]*>/, '').replace(/"/g, '').trim();
  return name || from.replace(/[<>]/g, '');
}

/** The bare address of "Anna Perera <anna@example.com>". */
export function senderAddress(from: string): string {
  return (from.match(/<([^>]*)>/)?.[1] ?? from).trim();
}

/** Up to two letters for an avatar, such as "AP" for "Anna Perera". */
export function initials(from: string): string {
  const words = senderName(from).split(/[\s@._-]+/).filter(Boolean);
  const letters = words.slice(0, 2).map((word) => Array.from(word)[0]);
  return letters.join('').toUpperCase() || '?';
}

/** The time for today's mail, "Yesterday", or the date for older mail. */
export function shortDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** The start of an email as plain text. */
export function preview(message: Message): string {
  const text = message.text.trim() ? message.text : htmlToText(message.html ?? '');
  return text.replace(/\s+/g, ' ').trim().slice(0, 160);
}

/** Good enough to show words from an email that has no plain text version. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}
