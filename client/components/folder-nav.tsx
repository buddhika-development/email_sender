import Link from "next/link";

import { Icon } from "@/components/icon";
import { FOLDERS, type Folder } from "@/lib/folders";

/** Links to the mail boxes: a column beside the list, or a row above it on narrower screens. */
export function FolderNav({ current, row = false }: { current: Folder; row?: boolean }) {
  return (
    <ul className={row ? "flex gap-1" : "flex flex-col gap-1"}>
      {FOLDERS.map((folder) => {
        const selected = folder.id === current;
        return (
          <li key={folder.id} className={row ? "flex-1" : ""}>
            <Link
              href={folder.href}
              aria-current={selected ? "page" : undefined}
              className={`flex h-10 items-center gap-2.5 rounded-[10px] px-3 text-sm ${row ? "justify-center" : ""} ${
                selected ? "bg-primary-soft font-semibold text-primary-text" : "font-medium hover:bg-subtle"
              }`}
            >
              <Icon name={folder.icon} />
              {folder.name}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
