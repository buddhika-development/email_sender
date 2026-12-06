import { StyleSheet, View } from 'react-native';

import { CategoryChip } from '@/components/category-chip';
import { Icon } from '@/components/icon';
import { AppText } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import type { Label } from '@/lib/api';

/** The category of a conversation, or a placeholder while it is being sorted. */
export function LabelChips({ label }: { label: Label | null }) {
  const theme = useTheme();
  if (!label) return <View style={[styles.placeholder, { backgroundColor: theme.subtle }]} />;
  return (
    <View style={styles.row}>
      {label.is_important && (
        <View style={[styles.chip, { backgroundColor: theme.warningSoft }]}>
          <Icon name="alert" color={theme.warning} size={12} />
          <AppText style={styles.name} color={theme.warning}>
            Important
          </AppText>
        </View>
      )}
      <CategoryChip name={label.category_name} color={label.category_color} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 20, borderRadius: 10, paddingHorizontal: 8 },
  name: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  placeholder: { width: 72, height: 20, borderRadius: 10, marginTop: 4 },
});
