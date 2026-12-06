import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard } from 'react-native';

import { useMicrophone } from '@/lib/microphone';
import { record, type Recording, type VoicePhase, type VoiceProblem } from '@/lib/voice';

const LEVELS = 24;
// remembered until the app restarts; the server holds the real limit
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
  const [active, setActive] = useState<ActiveVoice<Target> | null>(null);
  const [problem, setProblem] = useState<(VoiceProblem & { target: Target }) | null>(null);
  const [limit, setLimit] = useState(() => limitReached);
  const recording = useRef<Recording | null>(null);

  // Closing the screen switches the microphone off. This effect has to come before
  // useMicrophone, so that it runs before the stream is released.
  useEffect(() => () => recording.current?.cancel(), []);
  const microphone = useMicrophone();

  // the app does not listen in the background
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') recording.current?.leave();
    });
    return () => subscription.remove();
  }, []);

  async function start(target: Target) {
    if (recording.current || !microphone) return;
    Keyboard.dismiss();
    setProblem(null);

    const change = (part: Partial<ActiveVoice<Target>>) => setActive((current) => current && { ...current, ...part });
    setActive({
      target,
      phase: 'connecting',
      text: '',
      latest: '',
      levels: Array(LEVELS).fill(0),
      startedAt: 0,
      maxSeconds: 0,
    });

    const current = record(microphone, {
      onPhase: (phase, maxSeconds) =>
        change(phase === 'listening' ? { phase, maxSeconds, startedAt: Date.now() } : { phase }),
      onText: (text, latest) => change({ text, latest }),
      onLevel: (level) => setActive((state) => state && { ...state, levels: [...state.levels.slice(1), level] }),
    });
    recording.current = current;

    const result = await current.result;
    recording.current = null;
    setActive(null);
    if (result.text) onText(target, result.text);
    if (result.problem?.limit) {
      limitReached = true;
      setLimit(true);
    }
    if (result.problem) setProblem({ ...result.problem, target });
  }

  const done = useCallback(() => recording.current?.stop(), []);
  const cancel = useCallback(() => recording.current?.cancel(), []);
  const dismiss = useCallback(() => setProblem(null), []);

  return { supported: microphone !== null, active, problem, limit, start, done, cancel, dismiss };
}
