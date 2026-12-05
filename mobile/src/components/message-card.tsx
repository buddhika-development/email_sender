import { Pressable, StyleSheet, View } from 'react-native';

import { EmailBody } from '@/components/email-body';
import { Icon } from '@/components/icon';
import { AppText, Avatar } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import type { Message } from '@/lib/api';
import { initials, preview, senderAddress, senderName, shortDate } from '@/lib/format';

/** One email of a conversation. Closed, it is a single preview line. */
export function MessageCard({
  message,
  userEmail,
  open,
  collapsible,
  onToggle,
}: {
  message: Message;
  userEmail: string;
  open: boolean;
  collapsible: boolean;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const to = senderAddress(message.to).toLowerCase() === userEmail.toLowerCase() ? 'me' : message.to;

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable
        accessibilityRole={collapsible ? 'button' : undefined}
        accessibilityState={collapsible ? { expanded: open } : undefined}
        disabled={!collapsible}
        onPress={onToggle}
        style={styles.header}>
        <Avatar initials={initials(message.from)} />
        <View style={styles.flex}>
          <AppText variant="subheadMedium" numberOfLines={1}>
            {senderName(message.from)}
          </AppText>
          <AppText variant="footnote" color={theme.muted} numberOfLines={open ? 2 : 1}>
            {open ? `${senderAddress(message.from)} · to ${to}` : preview(message)}
          </AppText>
        </View>
        <AppText variant="footnote" color={theme.muted}>
          {shortDate(message.date)}
        </AppText>
      </Pressable>

      {open && <EmailBody message={message} />}

      {open && message.attachments.length > 0 && (
        <View style={styles.attachments}>
          {message.attachments.map((name, index) => (
            <View key={index} style={[styles.attachment, { backgroundColor: theme.subtle }]}>
              <Icon name="paperclip" color={theme.muted} size={16} />
              <AppText variant="subheadMedium" numberOfLines={1} style={styles.shrink}>
                {name}
              </AppText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  attachments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  attachment: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, padding: 10 },
});
