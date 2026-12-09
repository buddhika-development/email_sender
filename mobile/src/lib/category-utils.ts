import type { CategoryColor, OwnCategory } from '@/lib/api';

const COLORS: CategoryColor[] = ['teal', 'blue', 'violet'];

/** A slug made from a name: lowercase letters and numbers, joined by single dashes. */
export function slugify(name: string, max: number): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, max)
    .replace(/-+$/, '');
}

export function isSlug(value: string, max: number): boolean {
  return value.length > 0 && value.length <= max && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}

/** The colour the server gives the next category: the one used least, the first of them in order. */
export function nextColor(own: OwnCategory[]): CategoryColor {
  const used = (color: CategoryColor) => own.filter((item) => item.color === color).length;
  return COLORS.reduce((best, color) => (used(color) < used(best) ? color : best));
}

export function emails(count: number): string {
  return `${count} ${count === 1 ? 'email' : 'emails'}`;
}
