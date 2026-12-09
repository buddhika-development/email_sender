import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import type { CategoryColor } from '@/lib/api';

/** The name of a category. The user's own categories have a colour, the built-in ones do not. */
export function CategoryChip({ name, color }: { name: string; color: CategoryColor | null }) {
  const theme = useTheme();
  const background = color ? theme[`${color}Soft`] : theme.subtle;
  const text = color ? theme[color] : theme.muted;
  return (
    <View style={[styles.chip, { backgroundColor: background }]}>
      <AppText style={styles.name} color={text} numberOfLines={1}>
        {name}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 20, borderRadius: 10, paddingHorizontal: 8, justifyContent: 'center' },
  name: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
});
