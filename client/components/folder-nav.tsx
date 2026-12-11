import Link from "next/link";

import { Icon } from "@/components/icon";
import { FOLDERS, type Folder } from "@/lib/folders";

/** Links to the mail boxes: a column in the drawer, or a row above the list on phones. */
export function FolderNav({
  current,
  row = false,
  collapsed = false,
}: {
  current: Folder;
  row?: boolean;
  /** only the icons are shown */
  collapsed?: boolean;
}) {
  return (
    <ul className={row ? "flex gap-1" : "flex flex-col gap-1"}>
      {FOLDERS.map((folder) => {
        const selected = folder.id === current;
        return (
          <li key={folder.id} className={row ? "flex-1" : ""}>
            <Link
              href={folder.href}
              aria-current={selected ? "page" : undefined}
              aria-label={collapsed ? folder.name : undefined}
              title={collapsed ? folder.name : undefined}
              className={`flex h-10 items-center gap-2.5 rounded-[10px] text-sm ${
                collapsed ? "w-10 justify-center" : row ? "justify-center px-3" : "px-3"
              } ${
                selected ? "bg-primary-soft font-semibold text-primary-text" : "font-medium hover:bg-subtle"
              }`}
            >
              <Icon name={folder.icon} />
              {!collapsed && folder.name}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
