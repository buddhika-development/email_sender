import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MessageCard } from '@/components/message-card';
import { ReplyComposer, type Mode } from '@/components/reply-composer';
import { Alert, AppText, Button, EmptyState, IconButton } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { ApiError, getThread, type Thread } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { senderAddress, senderName } from '@/lib/format';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // the key gives every conversation its own state, so a draft never follows to another one
  return <Conversation key={id} threadId={id} />;
}

function Conversation({ threadId }: { threadId: string }) {
  const theme = useTheme();
  const { user } = useAuth();
  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sent, setSent] = useState(false);
  const [mode, setMode] = useState<Mode>('manual');
  const [replying, setReplying] = useState(false);
  // messages the user opened or closed by hand
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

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

  /** Reloads the conversation so the sent reply appears in it. */
  const showSentReply = useCallback(() => {
    setReplying(false);
    setSent(true);
    setToggled({});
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

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]}>
      <View style={[styles.nav, { borderBottomColor: theme.border }]}>
        <IconButton icon="back" label="Back to inbox" onPress={() => router.back()} />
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
        {thread && (
          <ScrollView contentContainerStyle={styles.messages}>
            <AppText variant="footnote" color={theme.muted}>
              {summary(thread, user.email)}
            </AppText>
            {error && <Alert>{error}</Alert>}
            {thread.messages.map((message) => {
              const open = toggled[message.id] ?? message.id === target?.id;
              return (
                <MessageCard
                  key={message.id}
                  message={message}
                  userEmail={user.email}
                  open={open}
                  collapsible={thread.messages.length > 1}
                  onToggle={() => setToggled((all) => ({ ...all, [message.id]: !open }))}
                />
              );
            })}
            {sent && <Alert kind="success">Reply sent.</Alert>}
          </ScrollView>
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
            onSent={showSentReply}
          />
        </>
      )}
    </SafeAreaView>
  );
}

/** For example "2 messages · Nimal Fernando and you". */
function summary(thread: Thread, userEmail: string): string {
  const count = thread.messages.length;
  const others = new Set(
    thread.messages
      .filter((message) => senderAddress(message.from).toLowerCase() !== userEmail.toLowerCase())
      .map((message) => senderName(message.from)),
  );
  const people = others.size ? `${[...others].join(', ')} and you` : 'you';
  return `${count} ${count === 1 ? 'message' : 'messages'} · ${people}`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  loading: { marginTop: 32 },
  messages: { padding: 12, gap: 10 },
  replyBar: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderTopWidth: 1 },
});
