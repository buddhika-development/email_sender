import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Alert, AppText, Button, IconButton } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { saveAiProvider, saveSorting, type AiProvider } from '@/lib/api';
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  faded: { opacity: 0.6 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  body: { padding: 16, paddingTop: 20, gap: 12 },
  options: { gap: 8 },
  section: { gap: 10, paddingTop: 16 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderWidth: 1, borderRadius: 10, paddingHorizontal: 16 },
});
