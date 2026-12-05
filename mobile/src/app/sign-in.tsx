import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Alert, AppText, Button, Logo } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { redirectUri, useAuth } from '@/lib/auth-context';

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: 'mail', text: 'Your Gmail inbox, clean and searchable' },
  { icon: 'sparkles', text: 'AI drafts: professional, friendly or short' },
  { icon: 'check', text: 'Nothing is sent until you confirm it' },
];

export default function SignInScreen() {
  const theme = useTheme();
  const { signIn, signingIn, error } = useAuth();

  return (
    <SafeAreaView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Logo />
          <AppText variant="largeTitle">Reply to email in minutes, not hours.</AppText>
          <AppText color={theme.muted}>Read your Gmail, tell the AI what to say, then review and send.</AppText>
        </View>
        <View style={styles.features}>
          {FEATURES.map((feature) => (
            <View key={feature.icon} style={styles.feature}>
              <View style={[styles.tile, { backgroundColor: theme.primarySoft }]}>
                <Icon name={feature.icon} color={theme.accent} />
              </View>
              <AppText variant="subhead" style={styles.flex}>
                {feature.text}
              </AppText>
            </View>
          ))}
        </View>
        <View style={styles.actions}>
          {error && <Alert>{error}</Alert>}
          <Button label="Continue with Google" icon="mail" onPress={signIn} loading={signingIn} height={52} />
          <AppText variant="footnote" color={theme.muted} style={styles.center}>
            Asks permission to read your Gmail and send replies.
          </AppText>
          {__DEV__ && (
            // needed once when setting up: the server only returns to addresses it knows
            <AppText variant="footnote" color={theme.muted} style={styles.center} selectable>
              Development: add {redirectUri} to MOBILE_REDIRECT_URIS on the server.
            </AppText>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 48, paddingBottom: 12, gap: 28 },
  hero: { gap: 12 },
  features: { gap: 14 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actions: { marginTop: 'auto', gap: 12 },
  center: { textAlign: 'center' },
});
