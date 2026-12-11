import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Icon } from '@/components/icon';
import { AppText } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { FOLDERS, type Folder } from '@/lib/folders';

/** The choice of mail box, opened from the title of the list. */
export function FolderSheet({
  visible,
  current,
  onChoose,
  onClose,
}: {
  visible: boolean;
  current: Folder;
  onChoose: (folder: Folder) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <BottomSheet onClose={onClose}>
        <View>
          {FOLDERS.map((folder) => {
            const selected = folder.id === current;
            const color = selected ? theme.primaryText : theme.text;
            return (
              <Pressable
                key={folder.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => onChoose(folder.id)}
                style={({ pressed }) => [
                  styles.row,
                  selected && { backgroundColor: theme.primarySoft },
                  pressed && styles.pressed,
                ]}>
                <Icon name={folder.icon} color={color} size={20} />
                <AppText variant="subheadMedium" color={color}>
                  {folder.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, borderRadius: 12, paddingHorizontal: 14 },
  pressed: { opacity: 0.8 },
});
