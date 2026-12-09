"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ApiError, getCategories, type Categories } from "@/lib/api";

/** The built-in categories and the user's own, asked from the server while `enabled`. */
export function useCategories(enabled = true) {
  const router = useRouter();
  const [categories, setCategories] = useState<Categories | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    getCategories()
      .then((loaded) => {
        if (!current) return;
        setCategories(loaded);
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

  return { categories, setCategories, failed, reload };
}
