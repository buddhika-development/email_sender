import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText } from '@/components/ui';
import { useTheme } from '@/constants/theme';

/** A strip above the inbox while it is being sorted, or when sorting did not finish. */
export function SortingNotice({
  progress,
  error,
  onRetry,
}: {
  progress: { done: number; total: number } | null;
  error: string | null;
  onRetry: () => void;
}) {
  const theme = useTheme();
  if (!progress && !error) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.strip, { backgroundColor: error ? theme.dangerSoft : theme.primarySoft }]}>
      <Icon name={error ? 'alert' : 'sparkles'} color={error ? theme.danger : theme.accent} size={16} />
      <AppText variant="footnote" color={error ? theme.danger : theme.primaryText} style={styles.flex}>
        {error ? `Sorting did not finish. ${error}` : `Sorting ${progress?.done} of ${progress?.total}…`}
      </AppText>
      {error && (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={onRetry}>
          <AppText variant="subheadMedium" color={theme.danger}>
            Try again
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  flex: { flex: 1 },
});
