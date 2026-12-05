import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { EmailBody } from '@/components/email-body';
import { Icon } from '@/components/icon';
import { AppText, Avatar } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import type { Message } from '@/lib/api';
import { initials, preview, senderAddress, senderName, shortDate } from '@/lib/format';

/** An email that is not being read: one preview line that opens it. */
export function ClosedMessage({
  message,
  userEmail,
  onOpen,
}: {
  message: Message;
  userEmail: string;
  onOpen: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: false }}
      onPress={onOpen}
      style={[styles.closed, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
      <Header message={message} userEmail={userEmail} line={preview(message)} />
    </Pressable>
  );
}

/** The email being read. It takes the space left over and scrolls inside. */
export function OpenMessage({ message, userEmail }: { message: Message; userEmail: string }) {
  const theme = useTheme();
  const to = senderAddress(message.to).toLowerCase() === userEmail.toLowerCase() ? 'me' : message.to;

  return (
    <View style={styles.open}>
      <View style={[styles.sender, { backgroundColor: theme.surface }]}>
        <Header message={message} userEmail={userEmail} line={`${senderAddress(message.from)} · to ${to}`} />
        {message.attachments.length > 0 && (
          // one row, so a long list does not push the email off the screen
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.attachments}>
            {message.attachments.map((name, index) => (
              <View key={index} style={[styles.attachment, { backgroundColor: theme.subtle }]}>
                <Icon name="paperclip" color={theme.muted} size={16} />
                <AppText variant="subheadMedium" numberOfLines={1} style={styles.shrink}>
                  {name}
                </AppText>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      <EmailBody message={message} />
    </View>
  );
}

function Header({ message, userEmail, line }: { message: Message; userEmail: string; line: string }) {
  const theme = useTheme();
  const own = senderAddress(message.from).toLowerCase() === userEmail.toLowerCase();
  return (
    <View style={styles.header}>
      <Avatar initials={initials(message.from)} />
      <View style={styles.flex}>
        <AppText variant="subheadMedium" numberOfLines={1}>
          {own ? 'You' : senderName(message.from)}
        </AppText>
        <AppText variant="footnote" color={theme.muted} numberOfLines={1}>
          {line}
        </AppText>
      </View>
      <AppText variant="footnote" color={theme.muted}>
        {shortDate(message.date)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  closed: { paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1 },
  open: { flex: 1 },
  sender: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  attachments: { gap: 8 },
  attachment: { maxWidth: 260, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, padding: 10 },
});
