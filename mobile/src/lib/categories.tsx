import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { getCategories, type Categories } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

type CategoriesState = {
  /** null until the server has answered */
  categories: Categories | null;
  failed: boolean;
  /** asks the server; the answer replaces what is shown */
  reload: () => Promise<void>;
  replace: (update: Categories | ((current: Categories | null) => Categories | null)) => void;
};

const CategoriesContext = createContext<CategoriesState | null>(null);

export function useCategories(): CategoriesState {
  const value = useContext(CategoriesContext);
  if (!value) throw new Error('useCategories must be used inside CategoriesProvider.');
  return value;
}

/** The categories of the signed-in user, shared by the screens that show or change them. */
export function CategoriesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [categories, setCategories] = useState<Categories | null>(null);
  const [failed, setFailed] = useState(false);
  // only the answer to the newest question counts
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const attempt = ++latest.current;
    setFailed(false);
    try {
      const loaded = await getCategories();
      if (attempt === latest.current) setCategories(loaded);
    } catch {
      // a 401 has already signed the user out
      if (attempt === latest.current) setFailed(true);
    }
  }, []);

  const replace = useCallback((update: Parameters<CategoriesState['replace']>[0]) => {
    latest.current += 1;
    setCategories(update);
  }, []);

  // nothing is kept for the next person who signs in on this phone
  const email = user?.email;
  useEffect(
    () => () => {
      latest.current += 1;
      setCategories(null);
      setFailed(false);
    },
    [email],
  );

  const value = useMemo(() => ({ categories, failed, reload, replace }), [categories, failed, reload, replace]);
  return <CategoriesContext.Provider value={value}>{children}</CategoriesContext.Provider>;
}
