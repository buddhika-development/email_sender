import { useCallback, useRef, useState } from 'react';

import { getAiSettings, type AiSettings } from '@/lib/api';

/** Which AI service writes the drafts. Call `reload` to ask the server. */
export function useAiSettings() {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [failed, setFailed] = useState(false);
  // only the answer to the newest question counts
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const attempt = ++latest.current;
    setFailed(false);
    try {
      const loaded = await getAiSettings();
      if (attempt === latest.current) setSettings(loaded);
    } catch {
      // a 401 has already signed the user out
      if (attempt === latest.current) setFailed(true);
    }
  }, []);

  const replace = useCallback((next: AiSettings) => {
    latest.current += 1;
    setSettings(next);
  }, []);

  /** the service that would write a draft now, if it can be used */
  const provider = settings?.providers.find((option) => option.id === settings.selected);

  return { settings, provider, failed, reload, replace };
}
