import type { IconName } from '@/components/icon';

export type Folder = 'inbox' | 'sent';

/** The mail boxes the app shows, in menu order. */
export const FOLDERS: { id: Folder; name: string; icon: IconName; search: string }[] = [
  { id: 'inbox', name: 'Inbox', icon: 'inbox', search: 'Search your inbox' },
  { id: 'sent', name: 'Sent', icon: 'send', search: 'Search Sent' },
];

export const folderOf = (id: Folder) => FOLDERS.find((folder) => folder.id === id)!;
