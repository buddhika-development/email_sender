import { useMemo, useRef } from 'react';
import type { TextInputProps } from 'react-native';

type Selection = { start: number; end: number };

/** Remembers where the user last put the cursor in a text box, for dictated words. */
export function useCursor() {
  const selection = useRef<Selection | null>(null);
  // a box that was never touched reports a cursor too, which means nothing
  const touched = useRef(false);

  return useMemo(() => {
    const props: Pick<TextInputProps, 'onFocus' | 'onSelectionChange'> = {
      onFocus: () => {
        touched.current = true;
      },
      onSelectionChange: (event) => {
        selection.current = event.nativeEvent.selection;
      },
    };
    /** The cursor the user chose, or null for "at the end". It is forgotten afterwards. */
    const take = () => {
      const chosen = touched.current ? selection.current : null;
      touched.current = false;
      return chosen;
    };
    return { props, take };
  }, []);
}
