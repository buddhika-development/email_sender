import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CategoryChip } from '@/components/category-chip';
import { Icon } from '@/components/icon';
import { TickRow } from '@/components/tick-row';
import { Alert, AppText, Button, IconButton } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { saveAiProvider, saveInboxView, saveSorting, type AiProvider } from '@/lib/api';
import { useCategories } from '@/lib/categories';
import { useSorting } from '@/lib/sorting';
import { useAiSettings } from '@/lib/use-ai-settings';

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const ai = useAiSettings();

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]}>
      <View style={[styles.nav, { borderBottomColor: theme.border }]}>
        <IconButton
          icon="back"
          label="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        <AppText variant="navTitle" style={styles.flex}>
          Settings
        </AppText>
      </View>
      <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={styles.body}>
        <AiWriting ai={ai} />
        <InboxSorting ai={ai} />
        <CategoriesSection />
        <InboxView ai={ai} />
      </ScrollView>
    </SafeAreaView>
  );
}

type Ai = ReturnType<typeof useAiSettings>;

/** The choice of AI service. It is saved at once and used for drafts and sorting. */
function AiWriting({ ai }: { ai: Ai }) {
  const theme = useTheme();
  const { settings, provider, failed, reload, replace } = ai;
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  async function choose(option: AiProvider) {
    if (saving || option.id === settings?.selected) return;
    setSaving(true);
    setSaved(null);
    setError(null);
    try {
      // the old choice stays shown until the server has saved the new one
      replace(await saveAiProvider(option.id));
      setSaved(option.label);
    } catch {
      setError('Could not save your choice. Try again.');
      // the list of services may have changed
      void reload();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <AppText variant="bodyStrong" accessibilityRole="header">
        AI writing
      </AppText>
      <AppText variant="footnote" color={theme.muted}>
        Choose the AI service for your drafts and inbox sorting. It is used on web and mobile.
      </AppText>

      {!settings && failed && (
        <>
          <Alert>Could not load the AI services.</Alert>
          <Button kind="secondary" label="Try again" icon="undo" onPress={reload} />
        </>
      )}
      {!settings && !failed && <ActivityIndicator accessibilityLabel="Loading" color={theme.muted} />}

      {settings && settings.providers.length === 0 && <Alert>AI writing is not set up on the server.</Alert>}

      {settings && settings.providers.length > 0 && (
        <>
          {!provider && <Alert>The AI service you chose is not available. Choose another one.</Alert>}
          <View accessibilityRole="radiogroup" style={styles.options}>
            {settings.providers.map((option) => {
              const on = option.id === settings.selected;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: saving }}
                  disabled={saving}
                  onPress={() => choose(option)}
                  style={({ pressed }) => [
                    styles.option,
                    {
                      backgroundColor: on ? theme.primarySoft : theme.surface,
                      borderColor: on ? theme.accent : theme.borderStrong,
                    },
                    (pressed || saving) && styles.faded,
                  ]}>
                  <AppText style={styles.flex}>{option.label}</AppText>
                  {on && <Icon name="check" color={theme.accent} size={20} />}
                </Pressable>
              );
            })}
          </View>
          {settings.providers.length === 1 && (
            <AppText variant="footnote" color={theme.muted}>
              This is the only service set up on the server.
            </AppText>
          )}
        </>
      )}

      {saved && <Alert kind="success">{`Saved. New drafts are written by ${saved}.`}</Alert>}
      {error && <Alert>{error}</Alert>}

      <AppText variant="footnote" color={theme.muted}>
        {settings?.sorting_enabled
          ? 'Used for your drafts, and to sort your inbox while sorting is on.'
          : 'A conversation is sent to this service only when you ask for a draft.'}
      </AppText>
    </>
  );
}

/** Turning this on lets the app send email text to the AI service without being asked each time. */
function InboxSorting({ ai }: { ai: Ai }) {
  const theme = useTheme();
  const { turnOff } = useSorting();
  const { settings, provider, reload, replace } = ai;
  // the value being saved, which the switch shows meanwhile
  const [saving, setSaving] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  // the part above says when the settings cannot be loaded
  if (!settings) return null;

  const on = settings.sorting_enabled;
  // it can always be turned off, but only turned on with a service that works
  const unavailable = !on && !provider;
  const receives = on
    ? `On. ${provider?.label ?? 'The AI service'} receives`
    : `Off. If you turn this on, ${provider?.label ?? 'the AI service'} receives`;

  async function change(next: boolean) {
    setSaving(next);
    setError(null);
    try {
      const saved = await saveSorting(next);
      replace(saved);
      // the inbox learns of "on" when it is shown again
      if (!saved.sorting_enabled) turnOff();
    } catch {
      setError(`Could not save. Sorting is still ${on ? 'on' : 'off'}.`);
      void reload();
    } finally {
      setSaving(null);
    }
  }

  return (
    <View style={styles.section}>
      <AppText variant="bodyStrong" accessibilityRole="header">
        Inbox sorting
      </AppText>
      <View style={[styles.option, { backgroundColor: theme.surface, borderColor: theme.borderStrong }]}>
        <AppText style={styles.flex}>Sort my inbox with AI</AppText>
        <Switch
          accessibilityLabel="Sort my inbox with AI"
          value={saving ?? on}
          onValueChange={change}
          disabled={saving !== null || unavailable}
          trackColor={{ false: theme.borderStrong, true: theme.primary }}
          thumbColor={theme.onPrimary}
          ios_backgroundColor={theme.borderStrong}
        />
      </View>
      {unavailable && <Alert>Choose an available AI service first.</Alert>}
      {error && <Alert>{error}</Alert>}
      <AppText variant="footnote" color={theme.muted}>
        Gives each conversation a category, marks the important ones, and lists the key points of important and business
        conversations you open.
      </AppText>
      <AppText variant="footnote" color={theme.muted}>
        {`${receives} the sender, subject and first part of each email as your inbox loads, and the latest messages of important and business conversations you open.`}
      </AppText>
    </View>
  );
}

/** A way into the screen where the categories are managed, with what is set now. */
function CategoriesSection() {
  const theme = useTheme();
  const router = useRouter();
  const { categories, failed, reload } = useCategories();

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  let summary = failed ? 'Could not load your categories' : 'Loading…';
  if (categories) {
    const builtIn = categories.built_in.length + 1;
    const on = categories.built_in.filter((item) => item.enabled).length + 1;
    const own = categories.own.length;
    summary = `${on === builtIn ? `${builtIn} built-in` : `${on} of ${builtIn} built-in on`}, ${own === 0 ? 'none of your own' : `${own} of your own`}`;
  }

  return (
    <View style={styles.section}>
      <AppText variant="bodyStrong" accessibilityRole="header">
        Categories
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the categories"
        onPress={() => router.push('/categories')}
        style={({ pressed }) => [
          styles.option,
          { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          pressed && styles.faded,
        ]}>
        <View style={styles.flex}>
          <AppText>Manage categories</AppText>
          <AppText variant="footnote" color={theme.muted}>
            {summary}
          </AppText>
        </View>
        <Icon name="chevron" color={theme.muted} size={18} />
      </Pressable>
      <AppText variant="footnote" color={theme.muted}>
        Choose which categories the AI sorts your inbox into, and add your own.
      </AppText>
    </View>
  );
}

type ViewChoice = { mode: 'all' | 'chosen'; categories: string[]; important: boolean };

/**
 * What the inbox shows when it opens: all emails, or chosen categories and/or only important ones.
 * Saved at once. A choice with nothing ticked is not saved until something is ticked.
 */
function InboxView({ ai }: { ai: Ai }) {
  const theme = useTheme();
  const { settings, replace } = ai;
  const { categories } = useCategories();
  // what is shown while a choice is being made or saved; null means the saved one
  const [draft, setDraft] = useState<ViewChoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!settings) return null;

  const saved = settings.inbox_view;
  const view = draft ?? { mode: saved.mode, categories: saved.categories, important: saved.important };
  const off = !settings.sorting_enabled;
  const locked = off || saving;
  const options = categories
    ? [
        ...categories.built_in.filter((item) => item.enabled).map((item) => ({ slug: item.slug, name: item.name, color: null })),
        { slug: categories.other.slug, name: categories.other.name, color: null },
        ...categories.own.filter((item) => item.enabled).map((item) => ({ slug: item.slug, name: item.name, color: item.color })),
      ]
    : [];

  async function choose(next: ViewChoice) {
    setError(null);
    setDraft(next);
    // nothing ticked yet: wait for the first tick
    if (next.mode === 'chosen' && next.categories.length === 0 && !next.important) return;
    setSaving(true);
    try {
      replace(
        await saveInboxView(
          next.mode === 'all' ? { mode: 'all' } : { mode: 'chosen', categories: next.categories, important: next.important },
        ),
      );
      setDraft(null);
    } catch {
      // a 401 has already signed the user out
      setError('Could not save your choice. Your old choice is kept.');
      setDraft(null);
    } finally {
      setSaving(false);
    }
  }

  function tick(slug: string, on: boolean) {
    const rest = view.categories.filter((item) => item !== slug);
    void choose({ ...view, categories: on ? [...rest, slug] : rest });
  }

  const radio = (on: boolean) => [
    styles.viewOption,
    { backgroundColor: on ? theme.primarySoft : theme.surface, borderColor: on ? theme.accent : theme.borderStrong },
    off && styles.faded,
  ];

  return (
    <View style={styles.section}>
      <AppText variant="bodyStrong" accessibilityRole="header">
        Inbox view
      </AppText>
      <AppText variant="footnote" color={theme.muted}>
        Choose what your inbox shows when you open it.
      </AppText>

      {off && <Alert>Turn on Sort my inbox with AI to choose a default view. Filtering needs the categories the AI gives.</Alert>}

      <View accessibilityRole="radiogroup" style={styles.options}>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: view.mode === 'all', disabled: locked }}
          disabled={locked}
          onPress={() => void choose({ mode: 'all', categories: [], important: false })}
          style={radio(view.mode === 'all')}>
          <View style={styles.flex}>
            <AppText>All emails</AppText>
            <AppText variant="footnote" color={theme.muted}>
              Shows every email, the way it works today.
            </AppText>
          </View>
          {view.mode === 'all' && <Icon name="check" color={theme.accent} size={20} />}
        </Pressable>

        <View style={radio(view.mode === 'chosen')}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: view.mode === 'chosen', disabled: locked }}
            disabled={locked}
            onPress={() => void choose({ mode: 'chosen', categories: saved.categories, important: saved.important })}
            style={styles.chosenHead}>
            <View style={styles.flex}>
              <AppText>Chosen categories</AppText>
              <AppText variant="footnote" color={theme.muted}>
                Opens already filtered. The first time may take a moment while the AI sorts your emails.
              </AppText>
            </View>
            {view.mode === 'chosen' && <Icon name="check" color={theme.accent} size={20} />}
          </Pressable>

          {view.mode === 'chosen' && (
            <View style={[styles.ticks, { borderTopColor: theme.border }]}>
              {!categories && <AppText variant="footnote" color={theme.muted}>Loading your categories…</AppText>}
              {options.map((option) => (
                <TickRow
                  key={option.slug}
                  label={option.name}
                  disabled={locked}
                  checked={view.categories.includes(option.slug)}
                  onChange={(on) => tick(option.slug, on)}>
                  <CategoryChip name={option.name} color={option.color} />
                </TickRow>
              ))}
              <View style={[styles.ticksDivider, { borderTopColor: theme.border }]}>
                <TickRow
                  label="Only important emails"
                  disabled={locked}
                  checked={view.important}
                  onChange={(on) => void choose({ ...view, important: on })}>
                  <AppText variant="subhead">Only important emails</AppText>
                  <AppText variant="footnote" color={theme.muted}>
                    Only emails the AI marked as important
                  </AppText>
                </TickRow>
              </View>
              {view.categories.length === 0 && !view.important && (
                <AppText variant="footnote" color={theme.muted}>
                  Tick at least one to save this choice.
                </AppText>
              )}
            </View>
          )}
        </View>
      </View>

      {saved.mode === 'chosen' && saved.unavailable.length > 0 && (
        <AppText variant="footnote" color={theme.warning}>
          {`${saved.unavailable.join(', ')} ${saved.unavailable.length > 1 ? 'are' : 'is'} not available any more and left out.`}
        </AppText>
      )}
      {error && <Alert>{error}</Alert>}
      {!off && !error && (
        <AppText variant="footnote" color={theme.muted}>
          Saved at once. The same choice is used on the web and on your phone.
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  faded: { opacity: 0.6 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  body: { padding: 16, paddingTop: 20, gap: 12 },
  options: { gap: 8 },
  section: { gap: 10, paddingTop: 16 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderWidth: 1, borderRadius: 10, paddingHorizontal: 16 },
  viewOption: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12 },
  chosenHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ticks: { marginTop: 12, paddingTop: 8, borderTopWidth: 1, gap: 2 },
  ticksDivider: { marginTop: 6, paddingTop: 8, borderTopWidth: 1 },
});
