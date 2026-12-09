/** Puts dictated words into text at the cursor, with the spaces around them they need. */
export function insertText(current: string, addition: string, from: number, to: number, max: number): string {
  const before = current.slice(0, from);
  const after = current.slice(to);
  const lead = before && !/\s$/.test(before) ? " " : "";
  const trail = after && !/^[\s.,;:!?]/.test(after) ? " " : "";
  // existing text is never cut off to make room
  const room = max - before.length - after.length - lead.length - trail.length;
  return room > 0 ? before + lead + addition.slice(0, room) + trail + after : current;
}

export function appendText(current: string, addition: string, max: number): string {
  return insertText(current, addition, current.length, current.length, max);
}
