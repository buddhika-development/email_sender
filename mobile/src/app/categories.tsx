import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CategoryChip } from '@/components/category-chip';
import { Icon } from '@/components/icon';
import { Alert, AppText, Button, IconButton } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { ApiError, switchBuiltIn, updateCategory, type OwnCategory } from '@/lib/api';
import { emails } from '@/lib/category-utils';
import { useCategories } from '@/lib/categories';
import { useSorting } from '@/lib/sorting';
import { useAiSettings } from '@/lib/use-ai-settings';

export default function CategoriesScreen() {
  const theme = useTheme();
  const router = useRouter();
  const sorting = useSorting();
  const ai = useAiSettings();
  const { categories, failed, reload, replace } = useCategories();
  // the slug being switched, so a second press waits for the first
  const [switching, setSwitching] = useState<string | null>(null);
  // what happened after a switch, shown under that row
  const [note, setNote] = useState<{ slug: string; lines: string[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const reloadAi = ai.reload;
  useFocusEffect(
    useCallback(() => {
      void reload();
      void reloadAi();
      setNote(null);
      setProblem(null);
    }, [reload, reloadAi]),
  );

  const service = ai.provider?.label ?? 'the AI service';

  function offNote(name: string, cleared: number): string {
    return cleared > 0
      ? `${name} is off. The ${emails(cleared)} labelled ${name} are sorted again, into your other categories, the next time you open your inbox.`
      : `${name} is off. Emails are no longer sorted into it.`;
  }

  function failedWith(cause: unknown): string {
    return cause instanceof ApiError && cause.status > 0 && cause.status < 500
      ? cause.message
      : 'Could not save the change. Nothing was changed. Check your connection and try again.';
  }

  async function toggleBuiltIn(slug: string, name: string, enabled: boolean) {
    setSwitching(slug);
    setProblem(null);
    setNote(null);
    try {
      const { cleared, ...next } = await switchBuiltIn(slug, enabled);
      replace(next);
      if (cleared > 0) sorting.reset();
      if (!enabled) {
        const lines = [offNote(name, cleared)];
        if (slug === 'business') {
          lines.push('Business is off. Key information is now listed only for conversations marked important.');
        }
        setNote({ slug, lines });
      }
    } catch (cause) {
      setProblem(failedWith(cause));
    } finally {
      setSwitching(null);
    }
  }

  async function toggleOwn(category: OwnCategory, enabled: boolean) {
    setSwitching(category.slug);
    setProblem(null);
    setNote(null);
    try {
      const { category: saved, cleared } = await updateCategory(category.slug, { enabled });
      replace((all) => all && { ...all, own: all.own.map((item) => (item.slug === saved.slug ? saved : item)) });
      if (cleared > 0) sorting.reset();
      if (!enabled) setNote({ slug: category.slug, lines: [offNote(category.name, cleared)] });
    } catch (cause) {
      setProblem(failedWith(cause));
    } finally {
      setSwitching(null);
    }
  }

  const full = categories ? categories.own.length >= categories.limits.max_custom : false;

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]}>
      <View style={[styles.nav, { borderBottomColor: theme.border }]}>
        <IconButton
          icon="back"
          label="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
        />
        <AppText variant="navTitle" style={styles.flex}>
          Categories
        </AppText>
      </View>
      <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={styles.body}>
        {ai.settings && !ai.settings.sorting_enabled && (
          <Notice>
            AI sorting is off. Your categories are saved, but they are used only while inbox sorting is on. You can turn
            it on in Settings.
          </Notice>
        )}

        {!categories && failed && (
          <>
            <Alert>Could not load your categories. They are safe. Check your connection and try again.</Alert>
            <Button kind="secondary" label="Try again" icon="undo" onPress={reload} />
          </>
        )}
        {!categories && !failed && <ActivityIndicator accessibilityLabel="Loading" color={theme.muted} />}

        {categories && (
          <>
            {problem && <Alert>{problem}</Alert>}

            <AppText variant="bodyStrong" accessibilityRole="header">
              Built-in categories
            </AppText>
            <AppText variant="footnote" color={theme.muted}>
              The AI sorts each email into one of these. Turn off the ones you do not want.
            </AppText>
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {categories.built_in.map((item, index) => (
                <View key={item.slug} style={[styles.row, index > 0 && { borderTopColor: theme.border, borderTopWidth: 1 }]}>
                  <View style={styles.line}>
                    <View style={styles.rowText}>
                      <CategoryChip name={item.name} color={null} />
                      <AppText variant="footnote" color={theme.muted}>
                        {item.description}
                      </AppText>
                    </View>
                    <Switch
                      accessibilityLabel={item.name}
                      value={item.enabled}
                      disabled={switching !== null}
                      onValueChange={(next) => toggleBuiltIn(item.slug, item.name, next)}
                      trackColor={{ false: theme.borderStrong, true: theme.primary }}
                      thumbColor={theme.onPrimary}
                      ios_backgroundColor={theme.borderStrong}
                    />
                  </View>
                  {note?.slug === item.slug && <Notes lines={note.lines} />}
                </View>
              ))}
              <View style={[styles.row, { borderTopColor: theme.border, borderTopWidth: 1 }]}>
                <View style={styles.line}>
                  <View style={styles.rowText}>
                    <CategoryChip name={categories.other.name} color={null} />
                    <AppText variant="footnote" color={theme.muted}>
                      {categories.other.description}
                    </AppText>
                  </View>
                  <AppText variant="footnote" color={theme.muted}>
                    Always on
                  </AppText>
                  <Switch
                    accessibilityLabel="Other, always on"
                    value
                    disabled
                    trackColor={{ false: theme.borderStrong, true: theme.primary }}
                    thumbColor={theme.onPrimary}
                  />
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <AppText variant="bodyStrong" accessibilityRole="header">
                Your categories
              </AppText>
              <AppText variant="footnote" color={theme.muted}>
                Add your own and tell the AI when an email belongs in it. Your categories are checked first.
              </AppText>
              <Button
                kind="secondary"
                label="New category"
                disabled={full}
                onPress={() => router.push('/category')}
              />
              {full && (
                <Notice>
                  {`You have ${categories.limits.max_custom} categories of your own. Remove one, or switch it off, to add another.`}
                </Notice>
              )}

              {categories.own.length === 0 && (
                <View style={[styles.empty, { backgroundColor: theme.subtle }]}>
                  <AppText variant="subheadMedium">You have no categories of your own</AppText>
                  <AppText variant="footnote" color={theme.muted}>
                    The built-in categories are used to sort your inbox. Add one when they do not fit.
                  </AppText>
                </View>
              )}

              {categories.own.length > 0 && (
                <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  {categories.own.map((item, index) => (
                    <View key={item.slug} style={[styles.row, index > 0 && { borderTopColor: theme.border, borderTopWidth: 1 }]}>
                      <View style={styles.line}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${item.name}`}
                          accessibilityHint="Opens the category"
                          onPress={() => router.push({ pathname: '/category', params: { slug: item.slug } })}
                          style={({ pressed }) => [styles.rowText, pressed && styles.pressed]}>
                          <CategoryChip name={item.name} color={item.color} />
                          <AppText variant="footnote" color={theme.muted} numberOfLines={1}>
                            {item.criteria}
                          </AppText>
                          <AppText variant="footnote" color={theme.muted}>
                            {item.enabled ? emails(item.emails) : 'Not used while it is off'}
                          </AppText>
                        </Pressable>
                        <Switch
                          accessibilityLabel={item.name}
                          value={item.enabled}
                          disabled={switching !== null}
                          onValueChange={(next) => toggleOwn(item, next)}
                          trackColor={{ false: theme.borderStrong, true: theme.primary }}
                          thumbColor={theme.onPrimary}
                          ios_backgroundColor={theme.borderStrong}
                        />
                        <Icon name="chevron" color={theme.muted} size={18} />
                      </View>
                      {note?.slug === item.slug && <Notes lines={note.lines} />}
                    </View>
                  ))}
                </View>
              )}

              <AppText variant="footnote" color={theme.muted}>
                {`${categories.own.length} of ${categories.limits.max_custom} used. Your criteria are sent to ${service}, with the sender, subject and first part of each email, when your inbox is sorted.`}
              </AppText>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Notice({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
      <AppText variant="footnote" color={theme.warning}>
        {children}
      </AppText>
    </View>
  );
}

function Notes({ lines }: { lines: string[] }) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.notice, styles.notes, { backgroundColor: theme.warningSoft }]}>
      {lines.map((line) => (
        <AppText key={line} variant="footnote" color={theme.warning}>
          {line}
        </AppText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  body: { padding: 16, paddingTop: 20, gap: 12 },
  section: { gap: 12, paddingTop: 8 },
  card: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  row: { paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowText: { flex: 1, gap: 6 },
  empty: { borderRadius: 12, padding: 14, gap: 4 },
  notice: { borderRadius: 10, padding: 12 },
  notes: { gap: 4 },
});
