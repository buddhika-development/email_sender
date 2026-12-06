"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { record, voiceSupported, type Recording, type VoicePhase, type VoiceProblem } from "@/lib/voice";

const LEVELS = 14;
// remembered until the page is reloaded; the server holds the real limit
let limitReached = false;

export type ActiveVoice<Target> = {
  /** the box the words are for */
  target: Target;
  phase: VoicePhase;
  text: string;
  latest: string;
  levels: number[];
  /** when listening began, in milliseconds */
  startedAt: number;
  maxSeconds: number;
};

/** Voice typing for the boxes of one form. Only one recording runs at a time. */
export function useVoice<Target extends string>(onText: (target: Target, text: string) => void) {
  const router = useRouter();
  const [active, setActive] = useState<ActiveVoice<Target> | null>(null);
  const [problem, setProblem] = useState<(VoiceProblem & { target: Target }) | null>(null);
  const [limit, setLimit] = useState(() => limitReached);
  const recording = useRef<Recording | null>(null);

  // leaving the page switches the microphone off
  useEffect(() => () => recording.current?.cancel(), []);

  async function start(target: Target) {
    if (recording.current) return;
    setProblem(null);
    if (!voiceSupported()) {
      setProblem({ target, message: "This browser cannot use voice here. You can type instead.", retry: false });
      return;
    }

    const change = (part: Partial<ActiveVoice<Target>>) =>
      setActive((current) => current && { ...current, ...part });
    setActive({
      target,
      phase: "connecting",
      text: "",
      latest: "",
      levels: Array(LEVELS).fill(0),
      startedAt: 0,
      maxSeconds: 0,
    });

    const current = record({
      onPhase: (phase, maxSeconds) =>
        change(phase === "listening" ? { phase, maxSeconds, startedAt: Date.now() } : { phase }),
      onText: (text, latest) => change({ text, latest }),
      onLevel: (level) =>
        setActive((state) => state && { ...state, levels: [...state.levels.slice(1), level] }),
    });
    recording.current = current;

    const result = await current.result;
    recording.current = null;
    setActive(null);
    if (result.text) onText(target, result.text);
    if (result.problem?.signedOut) return router.replace("/login");
    if (result.problem?.limit) {
      limitReached = true;
      setLimit(true);
    }
    if (result.problem) setProblem({ ...result.problem, target });
  }

  const done = useCallback(() => recording.current?.stop(), []);
  const cancel = useCallback(() => recording.current?.cancel(), []);

  return { active, problem, limit, start, done, cancel };
}
