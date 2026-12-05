/** "Anna Perera <anna@example.com>" becomes "Anna Perera". */
export function senderName(from: string): string {
  const name = from.replace(/<[^>]*>/, "").replace(/"/g, "").trim();
  return name || from.replace(/[<>]/g, "");
}

/** The time for today's mail, the date for older mail. */
export function shortDate(timestamp: number): string {
  const date = new Date(timestamp);
  const today = date.toDateString() === new Date().toDateString();
  return today
    ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function fullDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Up to two letters for an avatar, such as "AP" for "Anna Perera". */
export function initials(from: string): string {
  const words = senderName(from).split(/[\s@._-]+/).filter(Boolean);
  const letters = words.slice(0, 2).map((word) => Array.from(word)[0]);
  return letters.join("").toUpperCase() || "?";
}

/** The bare address of "Anna Perera <anna@example.com>". */
export function senderAddress(from: string): string {
  return (from.match(/<([^>]*)>/)?.[1] ?? from).trim();
}
