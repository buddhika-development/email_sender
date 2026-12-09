import { requestRecordingPermissionsAsync, useAudioStream, type AudioStreamBuffer } from 'expo-audio';
import { useMemo, useRef } from 'react';

/** The phone's microphone, handing over sound as 16 bit samples while it runs. */
export type Microphone = {
  /** asks the user if needed; false when the app may not listen */
  allow: () => Promise<boolean>;
  start: (onSamples: (buffer: AudioStreamBuffer) => void) => Promise<void>;
  stop: () => void;
};

/** What OpenAI expects. A phone may record at another rate, which lib/voice.ts converts. */
export const SAMPLE_RATE = 24000;

/** null where the app cannot stream from a microphone, such as in a web browser. */
export function useMicrophone(): Microphone | null {
  const listener = useRef<((buffer: AudioStreamBuffer) => void) | null>(null);
  const { stream } = useAudioStream({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    encoding: 'int16',
    onBuffer: (buffer) => listener.current?.(buffer),
  });

  return useMemo(
    () =>
      stream && {
        allow: async () => (await requestRecordingPermissionsAsync()).granted,
        start: async (onSamples) => {
          listener.current = onSamples;
          await stream.start();
        },
        stop: () => {
          listener.current = null;
          try {
            stream.stop();
          } catch {
            // the screen is closing and the stream has already been released
          }
        },
      },
    [stream],
  );
}
