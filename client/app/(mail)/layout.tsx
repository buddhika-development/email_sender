"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { Icon } from "@/components/icon";
import { ThreadList } from "@/components/thread-list";
import { TopBar } from "@/components/top-bar";
import { Alert, EmptyState, primaryButton, secondaryButton } from "@/components/ui";
import { getCurrentUser, logout, type User } from "@/lib/api";
import { MailContext, type SavedEmail, type SavedReply } from "@/lib/mail-context";
import { useSorting } from "@/lib/use-sorting";

/**
 * Shared by all mail pages: the sign-in check, the top bar and the inbox list.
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

  // coming back to the inbox looks for new mail
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    if (pathname === "/inbox") setReloads((count) => count + 1);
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
    <MailContext.Provider value={{ user, refreshInbox, drafts, emails, sorting }}>
      <div className="flex h-dvh flex-col">
        <TopBar
          user={user}
          query={query}
          onSearch={(next) => {
            setQuery(next);
            // results are shown in the inbox list
            if (settings && next) router.push("/inbox");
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
          <nav
            aria-label="Conversations"
            // hidden, not removed, on the settings page, so the list is not loaded again
            className={`w-full flex-col overflow-y-auto bg-surface md:w-80 md:shrink-0 md:border-r md:border-line lg:w-95 ${
              settings ? "hidden" : reading ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5">
              <h2 className="text-xl font-semibold">{query ? "Search results" : "Inbox"}</h2>
              {sorting.progress && !query && (
                <span role="status" className="ml-auto text-xs font-medium text-primary-text">
                  Sorting {sorting.progress.done} of {sorting.progress.total}…
                </span>
              )}
              <Link href="/compose" className={`${primaryButton} ${sorting.progress && !query ? "" : "ml-auto"}`}>
                <Icon name="pencil" />
                New email
              </Link>
            </div>
            {sorting.error && !query && (
              <div role="alert" className="flex items-center gap-2 bg-danger-soft px-4 py-2 text-xs text-danger">
                <Icon name="alert" />
                <p className="min-w-0 flex-1">Sorting did not finish. {sorting.error}</p>
                <button type="button" onClick={sorting.retry} className="shrink-0 text-[13px] font-medium">
                  Try again
                </button>
              </div>
            )}
            <ThreadList
              key={query}
              query={query}
              reloads={reloads}
              onReload={refreshInbox}
              onClearSearch={() => setQuery("")}
            />
          </nav>
          <main className={`min-w-0 flex-1 flex-col md:flex ${reading || settings ? "flex" : "hidden"}`}>
            {children}
          </main>
        </div>
      </div>
    </MailContext.Provider>
  );
}
