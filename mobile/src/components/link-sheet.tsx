import { Linking, Modal, ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { AppText, Button } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { isLookalike, linkTarget } from '@/lib/format';

/** Shows where a link from an email really goes before anything opens. */
export function LinkSheet({ url, onClose }: { url: string | null; onClose: () => void }) {
  const theme = useTheme();
  // other kinds of link (files, other apps) are never opened
  const site = url ? linkTarget(url) : null;
  if (!url || !site) return null;

  const mail = /^mailto:/i.test(url);
  const risky = isLookalike(site);

  function open(address: string) {
    onClose();
    // there may be no app for it, such as no mail app
    Linking.openURL(address).catch(() => {});
  }

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <BottomSheet onClose={onClose}>
        <AppText variant="navTitle">{mail ? 'Write to this address?' : 'Open this website?'}</AppText>
        <AppText variant="largeTitle" color={risky ? theme.danger : theme.text}>
          {site}
        </AppText>
        {risky && (
          <View accessibilityRole="alert" style={[styles.box, { backgroundColor: theme.dangerSoft }]}>
            <AppText variant="subheadMedium" color={theme.danger}>
              Careful: this name uses special letters that can imitate another website.
            </AppText>
          </View>
        )}
        <View style={[styles.box, { backgroundColor: theme.subtle }]}>
          <AppText variant="footnote" color={theme.muted}>
            Full link
          </AppText>
          <ScrollView style={styles.link}>
            <AppText variant="footnote" selectable>
              {url}
            </AppText>
          </ScrollView>
        </View>
        <View style={styles.actions}>
          {/* for a doubtful name the safe choice is the main button */}
          <Button kind={risky ? 'primary' : 'secondary'} label="Cancel" onPress={onClose} style={styles.flex} />
          <Button
            kind={risky ? 'secondary' : 'primary'}
            label={risky ? 'Open anyway' : mail ? 'Open mail' : 'Open website'}
            onPress={() => open(url)}
            style={styles.flex}
          />
        </View>
      </BottomSheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, gap: 4 },
  link: { maxHeight: 90 },
  actions: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
});
