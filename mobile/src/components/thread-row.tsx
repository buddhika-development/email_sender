import { Pressable, StyleSheet, View } from 'react-native';

import { LabelChips } from '@/components/label-chips';
import { AppText, Avatar } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import type { Label, ThreadSummary } from '@/lib/api';
import { initials, senderName, shortDate } from '@/lib/format';

export function ThreadRow({
  thread,
  label,
  waiting,
  sent,
  onPress,
}: {
  thread: ThreadSummary;
  label: Label | null;
  /** the AI is about to say what this conversation is */
  waiting: boolean;
  /** a row in Sent is about who it went to */
  sent: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const person = sent ? (thread.to[0] ?? '') : thread.from;
  const who = sent ? `To: ${thread.to.join(', ') || '(no recipient)'}` : senderName(thread.from);
  const name = who + (thread.message_count > 1 ? ` (${thread.message_count})` : '');
  const strong = thread.unread ? { fontFamily: fonts.semibold } : { fontFamily: fonts.medium };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the conversation"
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: theme.border }, pressed && { backgroundColor: theme.subtle }]}>
      <Avatar initials={initials(person)} />
      <View style={styles.text}>
        <View style={styles.top}>
          <AppText variant="subhead" numberOfLines={1} style={[styles.flex, strong]}>
            {name}
          </AppText>
          <AppText
            variant="footnote"
            color={thread.unread ? theme.accent : theme.muted}
            style={thread.unread && { fontFamily: fonts.semibold }}>
            {shortDate(thread.date)}
          </AppText>
          {thread.unread && <View accessibilityLabel="Unread" style={[styles.dot, { backgroundColor: theme.primary }]} />}
        </View>
        <AppText variant="footnote" numberOfLines={1} style={thread.unread && { fontFamily: fonts.medium }}>
          {thread.subject || '(no subject)'}
        </AppText>
        <AppText variant="footnote" numberOfLines={1} color={theme.muted}>
          {thread.snippet}
        </AppText>
        {(label || waiting) && <LabelChips label={label} />}
      </View>
    </Pressable>
  );
}

/** Placeholder rows while the first page loads. */
export function ThreadSkeleton({ rows = 6 }: { rows?: number }) {
  const theme = useTheme();
  const fill = { backgroundColor: theme.subtle };
  return (
    <View accessibilityLabel="Loading your mail">
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={styles.row}>
          <View style={[styles.avatarShape, fill]} />
          <View style={styles.skeletonLines}>
            <View style={[styles.line, fill, { width: '45%' }]} />
            <View style={[styles.line, fill, { width: '70%' }]} />
            <View style={[styles.line, fill, { width: '88%' }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent' },
  text: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  avatarShape: { width: 36, height: 36, borderRadius: 18 },
  skeletonLines: { flex: 1, gap: 10, paddingVertical: 4 },
  line: { height: 10, borderRadius: 5 },
});
