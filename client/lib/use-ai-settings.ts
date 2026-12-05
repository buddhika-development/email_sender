"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ApiError, getAiSettings, type AiSettings } from "@/lib/api";

/** Which AI service writes the drafts, asked from the server while `enabled`. */
export function useAiSettings(enabled = true) {
  const router = useRouter();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    getAiSettings()
      .then((loaded) => {
        if (!current) return;
        setSettings(loaded);
        setFailed(false);
      })
      .catch((cause) => {
        if (!current) return;
        if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
        else setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [enabled, attempt, router]);

  const reload = useCallback(() => {
    setFailed(false);
    setAttempt((count) => count + 1);
  }, []);

  /** the service that would write a draft now, if it can be used */
  const provider = settings?.providers.find((option) => option.id === settings.selected);

  return { settings, setSettings, provider, failed, reload };
}
