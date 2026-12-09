import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useTheme } from '@/constants/theme';

/** A tick box with what it is for beside it. The whole row can be pressed. */
export function TickRow({
  checked,
  onChange,
  label,
  disabled = false,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** what a screen reader says; the visible content is `children` */
  label: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => [styles.row, (pressed || disabled) && styles.faded]}>
      <View
        style={[
          styles.box,
          { borderColor: checked ? theme.primary : theme.borderStrong, backgroundColor: checked ? theme.primary : theme.surface },
        ]}>
        {checked && <Icon name="check" color={theme.onPrimary} size={14} />}
      </View>
      <View style={styles.content}>{children}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  faded: { opacity: 0.6 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, alignItems: 'flex-start' },
});
