import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText, Button } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import type { Filter, FilterOption } from '@/lib/inbox-filter';

/** What is ticked, as chips that can be taken off one by one. */
export function FilterChips({
  filter,
  options,
  onRemoveCategory,
  onRemoveImportant,
  onClear,
}: {
  filter: Filter;
  options: FilterOption[];
  onRemoveCategory: (slug: string) => void;
  onRemoveImportant: () => void;
  onClear: () => void;
}) {
  const theme = useTheme();

  function chip(key: string, name: string, onRemove: () => void) {
    return (
      <View key={key} style={[styles.chip, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}>
        <AppText variant="footnote" color={theme.primaryText} style={styles.chipText}>
          {name}
        </AppText>
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${name}`} hitSlop={10} onPress={onRemove}>
          <Icon name="x" color={theme.primaryText} size={14} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.chips, { borderBottomColor: theme.border }]}>
      {filter.categories.map((slug) =>
        chip(slug, options.find((option) => option.slug === slug)?.name ?? slug, () => onRemoveCategory(slug)),
      )}
      {filter.important && chip('important', 'Important', onRemoveImportant)}
      <Pressable accessibilityRole="button" hitSlop={10} onPress={onClear} style={styles.clear}>
        <AppText variant="footnote" color={theme.accent} style={styles.chipText}>
          Clear
        </AppText>
      </Pressable>
    </View>
  );
}

/** Says why the saved default view was not used. */
export function DefaultNote({ message, onChange, onDismiss }: { message: string; onChange: () => void; onDismiss: () => void }) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.note, { backgroundColor: theme.primarySoft }]}>
      <Icon name="alert" color={theme.accent} size={16} />
      <View style={styles.flex}>
        <AppText variant="footnote" color={theme.primaryText}>
          {message}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onChange}>
          <AppText variant="footnote" color={theme.accent} style={styles.chipText}>
            Change default
          </AppText>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={10} onPress={onDismiss}>
        <Icon name="x" color={theme.primaryText} size={16} />
      </Pressable>
    </View>
  );
}

function Step({ state, children }: { state: 'done' | 'doing' | 'waiting'; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.step}>
      <View style={styles.stepIcon}>
        {state === 'done' && <Icon name="check" color={theme.accent} size={16} />}
        {state === 'doing' && <ActivityIndicator size="small" color={theme.accent} />}
        {state === 'waiting' && <View style={[styles.waiting, { borderColor: theme.borderStrong }]} />}
      </View>
      <AppText
        variant="footnote"
        color={state === 'waiting' ? theme.muted : theme.text}
        style={state === 'doing' && { fontFamily: fonts.semibold }}>
        {children}
      </AppText>
    </View>
  );
}

/**
 * Shown while nothing that fits has been found yet. It says what is happening, step by step,
 * and always offers a way out.
 */
export function FindingCard({
  name,
  loaded,
  checked,
  found,
  onShowAll,
}: {
  name: string;
  loaded: number;
  checked: number;
  found: number;
  onShowAll: () => void;
}) {
  const theme = useTheme();
  const reading = loaded === 0;
  const percent = reading ? 6 : Math.max(10, Math.round((checked / loaded) * 100));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLiveRegion="polite"
      accessibilityLabel={`Finding your ${name} emails`}
      style={[styles.card, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <View style={styles.cardHead}>
        <View style={[styles.spinner, { backgroundColor: theme.primarySoft }]}>
          <ActivityIndicator color={theme.accent} />
        </View>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{`Finding your ${name} emails`}</AppText>
          <AppText variant="footnote" color={theme.muted}>
            The first time takes a moment. Next visits are quicker.
          </AppText>
        </View>
      </View>
      <View style={[styles.track, { backgroundColor: theme.subtle }]}>
        <View style={[styles.fill, { backgroundColor: theme.primary, width: `${percent}%` }]} />
      </View>
      <View style={styles.steps}>
        <Step state={reading ? 'doing' : 'done'}>Reading your inbox</Step>
        <Step state={reading ? 'waiting' : 'doing'}>{reading ? 'Sorting with AI' : `Sorting with AI · ${checked} of ${loaded}`}</Step>
        <Step state="waiting">Showing your emails</Step>
      </View>
      <AppText variant="footnote" color={theme.muted}>
        {`Checked ${checked} · found ${found}`}
      </AppText>
      <Button kind="secondary" label="Show all emails instead" onPress={onShowAll} height={44} />
    </View>
  );
}

/** A slim bar above the list while more emails are still being checked. */
export function FindingStrip({ checked, limit, found }: { checked: number; limit: number; found: number }) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.strip, { backgroundColor: theme.primarySoft }]}>
      <ActivityIndicator size="small" color={theme.accent} />
      <AppText variant="footnote" color={theme.primaryText} style={styles.stripText}>
        {`Checking ${checked} of ${Math.max(limit, checked)} · ${found} found`}
      </AppText>
    </View>
  );
}

/** The checked emails had nothing that fits. */
export function NothingFound({
  name,
  checked,
  canLookFurther,
  onLookFurther,
  onShowAll,
}: {
  name: string;
  checked: number;
  canLookFurther: boolean;
  onLookFurther: () => void;
  onShowAll: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.nothing}>
      <View style={[styles.nothingIcon, { backgroundColor: theme.primarySoft }]}>
        <Icon name="inbox" color={theme.accent} size={28} />
      </View>
      <AppText variant="navTitle" style={styles.centered}>{`No ${name} emails`}</AppText>
      <AppText variant="subhead" color={theme.muted} style={styles.centered}>
        {`We checked your latest ${checked} emails.${canLookFurther ? ' Older emails have not been checked yet.' : ''}`}
      </AppText>
      {canLookFurther && <Button label="Look further back" onPress={onLookFurther} height={44} />}
      <Button kind="secondary" label="Show all emails" onPress={onShowAll} height={44} />
      {canLookFurther && (
        <AppText variant="footnote" color={theme.muted} style={styles.centered}>
          Looking further back sorts 20 more emails with the AI.
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centered: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30, borderRadius: 15, borderWidth: 1, paddingLeft: 12, paddingRight: 8 },
  chipText: { fontFamily: fonts.semibold },
  clear: { marginLeft: 'auto', minHeight: 30, justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  card: { margin: 16, gap: 14, borderWidth: 1, borderRadius: 16, padding: 16 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  spinner: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  steps: { gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepIcon: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  waiting: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  stripText: { fontFamily: fonts.medium },
  nothing: { alignItems: 'stretch', gap: 12, padding: 32 },
  nothingIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
});
