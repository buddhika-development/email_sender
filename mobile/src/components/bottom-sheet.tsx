import { useMemo } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/constants/theme';

/**
 * A panel that rises from the bottom over a dimmed screen. Tap outside or swipe the
 * handle down to close. It fills its parent, so put it inside a Modal or a screen.
 */
export function BottomSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 40) onClose();
        },
      }),
    [onClose],
  );

  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap]}>
      <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, styles.scrim]} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: insets.bottom + 16 }]}>
        <View {...swipe.panHandlers} style={styles.handleArea}>
          <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
        </View>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { justifyContent: 'flex-end' },
  scrim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, gap: 14 },
  handleArea: { alignItems: 'center', paddingVertical: 12, marginBottom: -4 },
  handle: { width: 40, height: 5, borderRadius: 3 },
});
