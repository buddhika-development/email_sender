import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { ApiError, getKeyInfo, type KeyInfo, type KeyInfoSection } from '@/lib/api';
import { useSorting } from '@/lib/sorting';

// warnings come first, so nothing risky is missed
const SECTIONS: { key: KeyInfoSection; title: string }[] = [
  { key: 'warnings', title: 'Warnings' },
  { key: 'actions', title: 'To do' },
  { key: 'dates', title: 'Dates' },
  { key: 'money', title: 'Money' },
  { key: 'questions', title: 'Questions' },
  { key: 'changes', title: 'Changes' },
  { key: 'statements', title: 'Key statements' },
];

type Answer = { version: string; info?: KeyInfo; error?: string };

/**
 * The facts that matter in an important or business conversation, above its emails.
 * Shows nothing for other conversations, or while sorting is off.
 */
export function KeyInfoPanel({ threadId, lastMessageId }: { threadId: string; lastMessageId: string }) {
  const theme = useTheme();
  const sorting = useSorting();
  const { height } = useWindowDimensions();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(true);

  const enabled = sorting.enabled === true;
  const label = sorting.labels.get(threadId);
  const wanted = label ? label.is_important || label.category === 'business' : null;
  // asked again when a newer message arrives or the label changes
  const version = `${lastMessageId} ${label ? `${label.last_message_id} ${wanted}` : 'unsorted'} ${attempt}`;
  const ask = enabled && wanted !== false;

  useEffect(() => {
    if (!ask) return;
    let current = true;
    getKeyInfo(threadId)
      .then((info) => current && setAnswer({ version, info }))
      .catch((cause) => {
        if (!current) return;
        const status = cause instanceof ApiError ? cause.status : 0;
        // sorting was turned off elsewhere: there is nothing to show
        if (status === 403) setAnswer(null);
        else setAnswer({ version, error: cause instanceof ApiError ? cause.message : 'Check your connection.' });
      });
    return () => {
      current = false;
    };
  }, [ask, threadId, version]);

  if (!ask) return null;

  const latest = answer?.version === version ? answer : null;
  const info = latest?.info;
  const waiting = sorting.pending.has(threadId);

  // an unknown conversation shows nothing until the server says there is something
  if (!latest && !wanted) return null;
  if (info?.status === 'not_needed') return null;
  if (info?.status === 'not_sorted' && !waiting) return null;

  return (
    // never more than about half the screen, so the email can still be read
    <ScrollView style={[styles.area, open && { maxHeight: height * 0.45 }]}>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          hitSlop={8}
          onPress={() => setOpen((shown) => !shown)}
          style={styles.heading}>
          <Icon name="sparkles" color={theme.accent} />
          <AppText variant="bodyStrong" style={styles.flex}>
            Key information
          </AppText>
          <View style={open && styles.turned}>
            <Icon name="chevron" color={theme.muted} />
          </View>
        </Pressable>

        {open && !latest && (
          <View style={styles.group}>
            <AppText variant="footnote" color={theme.muted}>
              Finding the important parts…
            </AppText>
            {(['90%', '70%', '80%'] as const).map((width) => (
              <View key={width} style={[styles.bar, { width, backgroundColor: theme.subtle }]} />
            ))}
          </View>
        )}
        {open && latest?.error && (
          <View accessibilityRole="alert" style={[styles.error, { backgroundColor: theme.dangerSoft }]}>
            <Icon name="alert" color={theme.danger} />
            <AppText variant="footnote" color={theme.danger} style={styles.flex}>
              {`Could not get it. ${latest.error}`}
            </AppText>
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setAttempt((count) => count + 1)}>
              <AppText variant="subheadMedium" color={theme.danger}>
                Try again
              </AppText>
            </Pressable>
          </View>
        )}
        {open && info?.status === 'not_sorted' && (
          <AppText variant="footnote" color={theme.muted}>
            This conversation has not been sorted yet. Key information appears once it has.
          </AppText>
        )}
        {open && info?.status === 'ready' && <Facts info={info} />}
      </View>
    </ScrollView>
  );
}

function Facts({ info }: { info: Extract<KeyInfo, { status: 'ready' }> }) {
  const theme = useTheme();
  return (
    <>
      <AppText variant="subhead" selectable>
        {info.key_info.summary}
      </AppText>
      {SECTIONS.map(({ key, title }) => {
        const facts = info.key_info[key];
        if (!facts.length) return null;
        const warning = key === 'warnings';
        return (
          <View key={key} style={[styles.group, warning && [styles.warning, { backgroundColor: theme.warningSoft }]]}>
            <AppText variant="footnote" accessibilityRole="header" color={warning ? theme.warning : theme.muted}>
              {title}
            </AppText>
            {facts.map((fact, index) => (
              <View key={index}>
                <AppText variant="subheadMedium" selectable>
                  {fact.text}
                </AppText>
                <AppText variant="footnote" color={theme.muted} selectable>
                  {`“${fact.quote}”`}
                </AppText>
              </View>
            ))}
          </View>
        );
      })}
      <AppText variant="footnote" color={theme.muted}>
        Written by AI. Check it against the email.
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  area: { flexGrow: 0, flexShrink: 0 },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 10, margin: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  turned: { transform: [{ rotate: '180deg' }] },
  group: { gap: 4 },
  warning: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  bar: { height: 12, borderRadius: 6, marginTop: 6 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8, padding: 12 },
});
