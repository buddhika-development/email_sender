import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { fonts, useTheme } from '@/constants/theme';

const TEXT = StyleSheet.create({
  largeTitle: { fontFamily: fonts.semibold, fontSize: 28, lineHeight: 34 },
  navTitle: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  subhead: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  subheadMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
  footnote: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
});

export function AppText({
  variant = 'body',
  color,
  style,
  ...props
}: TextProps & { variant?: keyof typeof TEXT; color?: string }) {
  const theme = useTheme();
  return <Text {...props} style={[TEXT[variant], { color: color ?? theme.text }, style]} />;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled = false,
  loading = false,
  height = 48,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const primary = kind === 'primary';
  // fading a button makes its label hard to read in the dark, so it turns grey instead
  const greyed = disabled && theme.isDark;
  const color = greyed ? theme.muted : primary ? theme.onPrimary : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { minHeight: height },
        primary
          ? { backgroundColor: theme.primary }
          : { backgroundColor: theme.surface, borderColor: theme.borderStrong, borderWidth: 1 },
        greyed && { backgroundColor: theme.border, borderWidth: 0 },
        disabled && !theme.isDark && styles.faded,
        pressed && styles.pressed,
        style,
      ]}>
      {loading ? <ActivityIndicator color={color} /> : icon && <Icon name={icon} color={color} size={16} />}
      <AppText variant="subheadMedium" color={color}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, (pressed || disabled) && styles.pressed]}>
      <Icon name={icon} color={theme.text} size={22} />
    </Pressable>
  );
}

export function Avatar({ initials, size = 36 }: { initials: string; size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.primarySoft }]}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: size / 3, color: theme.primaryText }}>{initials}</Text>
    </View>
  );
}

export function Logo({ size = 56, inverted = false }: { size?: number; inverted?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.center,
        { width: size, height: size, borderRadius: size / 4, backgroundColor: inverted ? theme.onPrimary : theme.primary },
      ]}>
      <Icon name="mail" color={inverted ? theme.primary : theme.onPrimary} size={size / 2} />
    </View>
  );
}

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'success'; children: string }) {
  const theme = useTheme();
  const error = kind === 'error';
  const color = error ? theme.danger : theme.success;
  return (
    <View
      accessibilityRole={error ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.alert, { backgroundColor: error ? theme.dangerSoft : theme.successSoft }]}>
      <Icon name={error ? 'alert' : 'check'} color={color} />
      <AppText variant="subhead" color={color} style={styles.flex}>
        {children}
      </AppText>
    </View>
  );
}

/** A centred message for an empty or failed area, with an optional action. */
export function EmptyState({
  icon,
  title,
  danger = false,
  message,
  action,
}: {
  icon: IconName;
  title: string;
  danger?: boolean;
  message: string;
  action?: { label: string; icon: IconName; onPress: () => void };
}) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.center, styles.emptyIcon, { backgroundColor: danger ? theme.dangerSoft : theme.primarySoft }]}>
        <Icon name={icon} color={danger ? theme.danger : theme.accent} size={28} />
      </View>
      <AppText variant="navTitle" style={styles.centerText}>
        {title}
      </AppText>
      <AppText variant="subhead" color={theme.muted} style={styles.centerText}>
        {message}
      </AppText>
      {action && <Button kind="secondary" label={action.label} icon={action.icon} onPress={action.onPress} height={44} />}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 8,
    paddingHorizontal: 20,
  },
  faded: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  alert: { flexDirection: 'row', gap: 10, borderRadius: 12, padding: 12 },
  flex: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32 },
});
