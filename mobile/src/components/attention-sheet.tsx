import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Icon } from '@/components/icon';
import { Alert, AppText, Button } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';

/**
 * Tells the user what a change will do before it is made. Swiping it away, tapping outside and
 * Cancel all mean "do nothing". `danger` is for something that cannot be undone.
 */
export function AttentionSheet({
  title,
  intro,
  points,
  confirm,
  danger = false,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  title: string;
  intro: string;
  points: string[];
  confirm: string;
  danger?: boolean;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const theme = useTheme();
  const cancel = () => {
    if (!busy) onCancel();
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={cancel}>
      <BottomSheet onClose={cancel}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: danger ? theme.dangerSoft : theme.warningSoft }]}>
            <Icon name="alert" color={danger ? theme.danger : theme.warning} size={20} />
          </View>
          <AppText variant="largeTitle" accessibilityRole="header" style={styles.title}>
            {title}
          </AppText>
        </View>
        <AppText variant="subhead" color={theme.muted}>
          {intro}
        </AppText>

        <View style={[styles.box, { backgroundColor: theme.subtle }]}>
          <AppText variant="footnote" style={{ fontFamily: fonts.semibold }}>
            What will happen
          </AppText>
          {points.map((point) => (
            <View key={point} style={styles.point}>
              <AppText variant="footnote" color={theme.muted}>
                •
              </AppText>
              <AppText variant="footnote" style={styles.pointText}>
                {point}
              </AppText>
            </View>
          ))}
        </View>

        {error && <Alert>{error}</Alert>}

        <ConfirmButton danger={danger} busy={busy} label={confirm} onPress={onConfirm} />
        <Button kind="secondary" label="Cancel" onPress={cancel} disabled={busy} />
      </BottomSheet>
    </Modal>
  );
}


/** The main button of the sheet; red when the change cannot be undone. */
function ConfirmButton({
  danger,
  busy,
  label,
  onPress,
}: {
  danger: boolean;
  busy: boolean;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  if (!danger) return <Button label={label} onPress={onPress} loading={busy} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.danger, { backgroundColor: theme.danger }, (pressed || busy) && styles.faded]}>
      {busy ? (
        <ActivityIndicator color={theme.isDark ? theme.bg : theme.onPrimary} />
      ) : (
        <AppText variant="subheadMedium" color={theme.isDark ? theme.bg : theme.onPrimary}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 24, lineHeight: 30 },
  box: { borderRadius: 12, padding: 14, gap: 8 },
  point: { flexDirection: 'row', gap: 8 },
  pointText: { flex: 1 },
  danger: { minHeight: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  faded: { opacity: 0.6 },
});
