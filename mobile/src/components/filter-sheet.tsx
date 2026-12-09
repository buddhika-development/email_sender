import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { CategoryChip } from '@/components/category-chip';
import { TickRow } from '@/components/tick-row';
import { AppText, Button } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { useInboxFilter } from '@/lib/inbox-filter';

/** The ticks that filter the inbox. The list changes as the user ticks, so there is nothing to confirm. */
export function FilterSheet({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const inbox = useInboxFilter();
  const count = inbox.filter.categories.length + (inbox.filter.important ? 1 : 0);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <BottomSheet onClose={onClose}>
        <AppText variant="largeTitle" accessibilityRole="header" style={styles.title}>
          Filter your inbox
        </AppText>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
          <AppText variant="footnote" color={theme.muted} style={styles.heading}>
            CATEGORIES · SHOW EMAILS IN ANY TICKED CATEGORY
          </AppText>
          {inbox.options.map((option) => (
            <TickRow
              key={option.slug}
              label={option.name}
              checked={inbox.filter.categories.includes(option.slug)}
              onChange={(on) => inbox.setCategory(option.slug, on)}>
              <CategoryChip name={option.name} color={option.color} />
            </TickRow>
          ))}

          <View style={[styles.divider, { borderTopColor: theme.border }]} />
          <AppText variant="footnote" color={theme.muted} style={styles.heading}>
            IMPORTANCE
          </AppText>
          <TickRow label="Only important emails" checked={inbox.filter.important} onChange={inbox.setImportant}>
            <AppText variant="subhead">Only important emails</AppText>
            <AppText variant="footnote" color={theme.muted}>
              Emails the AI marked as needing attention
            </AppText>
          </TickRow>
        </ScrollView>

        <AppText variant="footnote" color={theme.muted}>
          Nothing ticked shows all emails. The list changes as you tick.
        </AppText>
        <View style={styles.buttons}>
          <Button kind="secondary" label="Clear" disabled={count === 0} onPress={inbox.clear} style={styles.button} />
          <Button label="Done" onPress={onClose} style={styles.button} />
        </View>
      </BottomSheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, lineHeight: 30 },
  scroll: { maxHeight: 360, flexGrow: 0 },
  body: { gap: 2, paddingBottom: 4 },
  heading: { paddingTop: 4, paddingBottom: 2 },
  divider: { borderTopWidth: 1, marginTop: 8, marginBottom: 6 },
  buttons: { flexDirection: 'row', gap: 12 },
  button: { flex: 1 },
});
