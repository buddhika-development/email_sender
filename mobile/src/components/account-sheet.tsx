import { Modal, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { AppText, Avatar, Button } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import type { User } from '@/lib/api';
import { initials } from '@/lib/format';

export function AccountSheet({
  user,
  visible,
  onClose,
  onSettings,
  onSignOut,
}: {
  user: User;
  visible: boolean;
  onClose: () => void;
  onSettings: () => void;
  onSignOut: () => void;
}) {
  const theme = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <BottomSheet onClose={onClose}>
        <View style={styles.who}>
          <Avatar initials={initials(user.name || user.email)} size={64} />
          {user.name && <AppText variant="navTitle">{user.name}</AppText>}
          <AppText variant="subhead" color={theme.muted}>
            {user.email}
          </AppText>
        </View>
        <Button kind="secondary" label="Settings" onPress={onSettings} />
        <Button kind="secondary" label="Sign out" icon="logout" onPress={onSignOut} />
      </BottomSheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  who: { alignItems: 'center', gap: 8 },
});
