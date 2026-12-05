"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "@/components/icon";
import { Alert, ghostButton, secondaryButton } from "@/components/ui";
import { ApiError, saveAiProvider, type AiProvider } from "@/lib/api";
import { useAiSettings } from "@/lib/use-ai-settings";

export function SettingsView() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-160 flex-col items-start gap-4 p-3 md:py-8">
        <Link href="/inbox" className={`${ghostButton} hover:bg-subtle hover:text-ink`}>
          <Icon name="back" />
          Back to inbox
        </Link>
        <h1 className="text-xl font-semibold">Settings</h1>
        <AiWriting />
      </div>
    </div>
  );
}

/** The choice of AI service. It is saved at once and used for every draft. */
function AiWriting() {
  const router = useRouter();
  const { settings, setSettings, provider, failed, reload } = useAiSettings();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(option: AiProvider) {
    if (saving || option.id === settings?.selected) return;
    setSaving(true);
    setSaved(null);
    setError(null);
    try {
      // the old choice stays shown until the server has saved the new one
      setSettings(await saveAiProvider(option.id));
      setSaved(option.label);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
      else {
        setError("Could not save your choice. Try again.");
        // the list of services may have changed
        reload();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="ai-writing"
      className="flex w-full flex-col gap-3.5 rounded-xl border border-line bg-surface p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="ai-writing" className="font-semibold">
          AI writing
        </h2>
        <p className="text-[13px] text-muted">
          Choose the service that writes your drafts. It is used for every draft, on web and mobile.
        </p>
      </div>

      {!settings && failed && (
        <>
          <Alert>Could not load the AI services.</Alert>
          <button type="button" onClick={reload} className={`${secondaryButton} self-start`}>
            Try again
          </button>
        </>
      )}

      {!settings && !failed && (
        <div role="status" aria-label="Loading" className="flex flex-col gap-2">
          <div className="h-12.5 rounded-[10px] bg-subtle" />
          <div className="h-12.5 rounded-[10px] bg-subtle" />
        </div>
      )}

      {settings && settings.providers.length === 0 && <Alert>AI writing is not set up on the server.</Alert>}

      {settings && settings.providers.length > 0 && (
        <>
          {!provider && <Alert>The AI service you chose is not available. Choose another one.</Alert>}
          <fieldset aria-busy={saving} className="flex flex-col gap-2">
            <legend className="sr-only">AI service</legend>
            {settings.providers.map((option) => {
              const on = option.id === settings.selected;
              return (
                <label
                  key={option.id}
                  className={`flex min-h-12.5 cursor-pointer items-center justify-between gap-3 rounded-[10px] border px-4 text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-accent ${
                    on ? "border-primary bg-primary-soft" : "border-line-strong hover:bg-subtle"
                  } ${saving ? "opacity-60" : ""}`}
                >
                  <input
                    type="radio"
                    name="ai-provider"
                    value={option.id}
                    checked={on}
                    onChange={() => choose(option)}
                    className="sr-only"
                  />
                  {option.label}
                  {on && <Icon name="check" className="size-4.5 text-accent" />}
                </label>
              );
            })}
          </fieldset>
          {settings.providers.length === 1 && (
            <p className="text-xs text-muted">This is the only service set up on the server.</p>
          )}
        </>
      )}

      {saved && <Alert kind="success">Saved. New drafts are written by {saved}.</Alert>}
      {error && <Alert>{error}</Alert>}

      <p className="text-xs text-muted">A conversation is sent to this service only when you ask for a draft.</p>
    </section>
  );
}
