import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KeyInfoPanel } from '@/components/key-info';
import { ClosedMessage, OpenMessage } from '@/components/message-card';
import { ReplyComposer, type Mode } from '@/components/reply-composer';
import { Alert, AppText, Button, EmptyState, IconButton } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { ApiError, getThread, type Message, type Thread } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function ThreadScreen() {
  const { id, folder } = useLocalSearchParams<{ id: string; folder?: string }>();
  // the key gives every conversation its own state, so a draft never follows to another one
  return <Conversation key={id} threadId={id} fromSent={folder === 'sent'} />;
}

function Conversation({ threadId, fromSent }: { threadId: string; fromSent: boolean }) {
  const theme = useTheme();
  const { user } = useAuth();
  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sent, setSent] = useState(false);
  const [mode, setMode] = useState<Mode>('manual');
  const [replying, setReplying] = useState(false);
  // the message the user chose to read, when it is not the newest
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getThread(threadId)
      .then((loaded) => current && setThread(loaded))
      .catch((cause) => {
        if (current) setError(cause instanceof ApiError ? cause.message : 'Could not load this email.');
      });
    return () => {
      current = false;
    };
  }, [threadId, attempt]);

  // the reply screen covers everything, so it closes for Settings and opens again afterwards
  const resumeReply = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!resumeReply.current) return;
      resumeReply.current = false;
      setReplying(true);
    }, []),
  );

  function openSettings() {
    resumeReply.current = true;
    setReplying(false);
    router.push('/settings');
  }

  /** Reloads the conversation so the sent reply appears in it. */
  const showSentReply = useCallback(() => {
    setReplying(false);
    setSent(true);
    setChosen(null);
    getThread(threadId)
      .then(setThread)
      .catch(() => setError('The reply was sent, but the conversation could not be reloaded.'));
  }, [threadId]);

  function openReply(next: Mode) {
    setMode(next);
    setSent(false);
    setReplying(true);
  }

  if (!user) return null;

  const subject = thread ? thread.subject || '(no subject)' : '';
  // the newest message is the one answered
  const target = thread?.messages.at(-1);
  // one message is open at a time; the others are one line each, above and below it
  const messages = thread?.messages ?? [];
  const openIndex = Math.max(0, messages.findIndex((message) => message.id === (chosen ?? target?.id)));
  const open = messages[openIndex];

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]}>
      <View style={[styles.nav, { borderBottomColor: theme.border }]}>
        <IconButton icon="back" label={fromSent ? 'Back to Sent' : 'Back to inbox'} onPress={() => router.back()} />
        <AppText variant="navTitle" numberOfLines={1} style={styles.flex}>
          {subject}
        </AppText>
      </View>

      <View style={[styles.flex, { backgroundColor: theme.bg }]}>
        {!thread && !error && <ActivityIndicator accessibilityLabel="Loading" style={styles.loading} color={theme.muted} />}
        {!thread && error && (
          <EmptyState
            icon="alert"
            danger
            title="Could not open this email"
            message={error}
            action={{
              label: 'Try again',
              icon: 'undo',
              onPress: () => {
                setError(null);
                setAttempt((count) => count + 1);
              },
            }}
          />
        )}
        {thread && open && (
          <>
            {(error || sent) && (
              <View style={styles.notices}>
                {error && <Alert>{error}</Alert>}
                {sent && <Alert kind="success">Reply sent.</Alert>}
              </View>
            )}
            {!fromSent && <KeyInfoPanel threadId={thread.id} lastMessageId={target?.id ?? ''} />}
            <ClosedMessages messages={messages.slice(0, openIndex)} userEmail={user.email} onOpen={setChosen} />
            <OpenMessage key={open.id} message={open} userEmail={user.email} />
            <ClosedMessages messages={messages.slice(openIndex + 1)} userEmail={user.email} onOpen={setChosen} />
          </>
        )}
      </View>

      {thread && target && (
        <>
          <View style={[styles.replyBar, { borderTopColor: theme.border }]}>
            <Button kind="secondary" label="Reply" icon="reply" onPress={() => openReply('manual')} style={styles.flex} />
            <Button label="Reply with AI" icon="sparkles" onPress={() => openReply('ai')} style={styles.flex} />
          </View>
          <ReplyComposer
            visible={replying}
            threadId={thread.id}
            subject={thread.subject}
            message={target}
            userEmail={user.email}
            mode={mode}
            onModeChange={setMode}
            onClose={() => setReplying(false)}
            onOpenSettings={openSettings}
            onSent={showSentReply}
          />
        </>
      )}
    </SafeAreaView>
  );
}

/** The messages that are not being read. They scroll on their own when there are many. */
function ClosedMessages({
  messages,
  userEmail,
  onOpen,
}: {
  messages: Message[];
  userEmail: string;
  onOpen: (id: string) => void;
}) {
  if (!messages.length) return null;
  return (
    <ScrollView style={styles.closed}>
      {messages.map((message) => (
        <ClosedMessage key={message.id} message={message} userEmail={userEmail} onOpen={() => onOpen(message.id)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  loading: { marginTop: 32 },
  notices: { padding: 12, gap: 10 },
  // about two rows, so the open email keeps most of the screen
  closed: { flexGrow: 0, flexShrink: 0, maxHeight: 112 },
  replyBar: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderTopWidth: 1 },
});
