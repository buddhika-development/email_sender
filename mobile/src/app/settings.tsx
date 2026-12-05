import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Alert, AppText, Button, IconButton } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { saveAiProvider, type AiProvider } from '@/lib/api';
import { useAiSettings } from '@/lib/use-ai-settings';

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();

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
        <AiWriting />
      </ScrollView>
    </SafeAreaView>
  );
}

/** The choice of AI service. It is saved at once and used for every draft. */
function AiWriting() {
  const theme = useTheme();
  const { settings, provider, failed, reload, replace } = useAiSettings();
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
        Choose the service that writes your drafts. It is used for every draft, on web and mobile.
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
        A conversation is sent to this service only when you ask for a draft.
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  faded: { opacity: 0.6 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  body: { padding: 16, paddingTop: 20, gap: 12 },
  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderWidth: 1, borderRadius: 10, paddingHorizontal: 16 },
});
