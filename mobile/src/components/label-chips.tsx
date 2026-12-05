import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import type { Category, Label } from '@/lib/api';

const NAMES: Record<Category, string> = {
  business: 'Business',
  marketing: 'Marketing',
  personal: 'Personal',
  professional: 'Professional',
  other: 'Other',
};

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
      <View style={[styles.chip, { backgroundColor: theme.subtle }]}>
        <AppText style={styles.name} color={theme.muted}>
          {NAMES[label.category]}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 20, borderRadius: 10, paddingHorizontal: 8 },
  name: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  placeholder: { width: 72, height: 20, borderRadius: 10, marginTop: 4 },
});
