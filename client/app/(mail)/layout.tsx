"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { FilterChips, FilterMenu } from "@/components/filter-menu";
import { FolderNav } from "@/components/folder-nav";
import { Icon } from "@/components/icon";
import { ThreadList, ThreadListSkeleton } from "@/components/thread-list";
import { TopBar } from "@/components/top-bar";
import { Alert, EmptyState, primaryButton, secondaryButton } from "@/components/ui";
import { getCurrentUser, logout, type User } from "@/lib/api";
import { folderIn, folderOf, type Folder } from "@/lib/folders";
import { MailContext, type SavedEmail, type SavedReply } from "@/lib/mail-context";
import { useInboxFilter } from "@/lib/use-inbox-filter";
import { useSorting } from "@/lib/use-sorting";

/**
 * Shared by all mail pages: the sign-in check, the top bar, the folders and the open folder's list.
 * Wide screens show the list beside the open conversation or new email, phones show one of them.
 * The settings page uses the whole width.
 */
export default function MailLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { threadId } = useParams<{ threadId?: string }>();
  const settings = pathname === "/settings";
  const composing = pathname === "/compose";
  // a conversation or a new email fills a phone's screen
  const reading = Boolean(threadId) || composing;
  const [drafts] = useState(() => new Map<string, SavedReply>());
  const [emails] = useState(() => new Map<"new", SavedEmail>());
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [reloads, setReloads] = useState(0);
  const sorting = useSorting();
  const inbox = useInboxFilter(user !== null, reloads);

  // a new email or the settings keep the list that was open
  const [folder, setFolder] = useState<Folder>(() => folderIn(pathname) ?? "inbox");
  const here = folderOf(folder);
  const inInbox = folder === "inbox";

  // coming back to a list looks for new mail
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    const next = folderIn(pathname);
    if (next && next !== folder) {
      setFolder(next);
      setQuery("");
    }
    if (next && pathname === folderOf(next).href) setReloads((count) => count + 1);
  }

  const refreshInbox = useCallback(() => setReloads((count) => count + 1), []);

  useEffect(() => {
    getCurrentUser()
      .then((current) => (current ? setUser(current) : router.replace("/login")))
      .catch(() => setError("Could not reach the server."));
  }, [router]);

  async function signOut() {
    try {
      await logout();
      router.replace("/login");
    } catch {
      setError("Sign out failed. Please try again.");
    }
  }

  // mail is only requested once we know somebody is signed in
  if (!user) {
    return (
      <main className="flex flex-1 items-center justify-center">
        {error ? (
          <EmptyState
            icon="alert"
            danger
            title="Something went wrong"
            action={
              <button type="button" onClick={() => location.reload()} className={secondaryButton}>
                Try again
              </button>
            }
          >
            {error}
          </EmptyState>
        ) : (
          <p role="status" className="text-sm text-muted">
            Loading…
          </p>
        )}
      </main>
    );
  }

  return (
    <MailContext.Provider value={{ user, folder, refreshInbox, drafts, emails, sorting, inbox }}>
      <div className="flex h-dvh flex-col">
        <TopBar
          user={user}
          query={query}
          searchLabel={here.search}
          onSearch={(next) => {
            setQuery(next);
            // results are shown in the list
            if (settings && next) router.push(here.href);
          }}
          onSignOut={signOut}
          className={reading ? "max-md:hidden" : ""}
        />
        {error && (
          <div className="px-4 py-2">
            <Alert>{error}</Alert>
          </div>
        )}
        <div className="flex min-h-0 flex-1">
          <div
            className={`w-50 shrink-0 flex-col gap-3 border-r border-line bg-surface px-3 py-3.5 ${settings ? "hidden" : "hidden lg:flex"}`}
          >
            <Link href="/compose" className={primaryButton}>
              <Icon name="pencil" />
              New email
            </Link>
            <nav aria-label="Folders">
              <FolderNav current={folder} />
            </nav>
          </div>
          <nav
            aria-label="Conversations"
            // hidden, not removed, on the settings page, so the list is not loaded again.
            // "relative" keeps the rows' screen-reader text inside this scrolling area,
            // or it stretches the whole page
            className={`relative w-full flex-col overflow-y-auto bg-surface md:w-80 md:shrink-0 md:border-r md:border-line xl:w-95 ${
              settings ? "hidden" : reading ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <h2 className="mr-auto text-xl font-semibold">{query ? "Search results" : here.name}</h2>
              {inInbox && sorting.progress && !query && !inbox.active && (
                <span role="status" className="text-xs font-medium text-primary-text">
                  Sorting {sorting.progress.done} of {sorting.progress.total}…
                </span>
              )}
              {inInbox && inbox.sortingEnabled && inbox.options.length > 0 && <FilterMenu inbox={inbox} />}
              <Link href="/compose" className={`${primaryButton} lg:hidden`}>
                <Icon name="pencil" />
                New email
              </Link>
            </div>
            <nav aria-label="Folders" className="border-b border-line px-3 py-2 lg:hidden">
              <FolderNav current={folder} row />
            </nav>
            {inInbox && <FilterChips inbox={inbox} />}
            {inInbox && inbox.note && (
              <div role="status" className="flex items-start gap-2 border-b border-line bg-primary-soft px-4 py-2.5 text-[13px] text-primary-text">
                <Icon name="alert" className="mt-0.5 size-4" />
                <p className="min-w-0 flex-1">
                  {inbox.note}{" "}
                  <Link href="/settings" className="font-medium underline">
                    Change default
                  </Link>
                </p>
                <button type="button" aria-label="Dismiss" onClick={inbox.dismissNote} className="shrink-0">
                  <Icon name="x" className="size-4" />
                </button>
              </div>
            )}
            {inInbox && sorting.error && !query && (
              <div role="alert" className="flex items-center gap-2 bg-danger-soft px-4 py-2 text-xs text-danger">
                <Icon name="alert" />
                <p className="min-w-0 flex-1">Sorting did not finish. {sorting.error}</p>
                <button type="button" onClick={sorting.retry} className="shrink-0 text-[13px] font-medium">
                  Try again
                </button>
              </div>
            )}
            {/* only the inbox waits for the saved view */}
            {inbox.ready || !inInbox ? (
              <ThreadList
                key={`${folder} ${query}`}
                folder={folder}
                query={query}
                reloads={reloads}
                onReload={refreshInbox}
                onClearSearch={() => setQuery("")}
              />
            ) : (
              <ThreadListSkeleton />
            )}
          </nav>
          <main className={`min-w-0 flex-1 flex-col md:flex ${reading || settings ? "flex" : "hidden"}`}>
            {children}
          </main>
        </div>
      </div>
    </MailContext.Provider>
  );
}
