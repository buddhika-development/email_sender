import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Icon } from '@/components/icon';
import { AppText, Button } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import type { ActiveVoice } from '@/lib/use-voice';
import type { VoiceProblem } from '@/lib/voice';

export function MicButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.mic,
        { backgroundColor: theme.primarySoft },
        (pressed || disabled) && styles.faded,
      ]}>
      <Icon name="mic" color={theme.accent} size={20} />
    </Pressable>
  );
}

/** The sheet shown while the user speaks. Closing it any way but Cancel keeps the words. */
export function VoiceSheet<Target>({
  voice,
  onDone,
  onCancel,
}: {
  voice: ActiveVoice<Target>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const listening = voice.phase === 'listening';
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!listening) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [listening]);

  const seconds = listening ? Math.max(0, Math.floor((now - voice.startedAt) / 1000)) : 0;
  const left = voice.maxSeconds - seconds;
  // the newest words may still change, so they are shown fainter
  const settled =
    voice.latest && voice.text.endsWith(voice.latest) ? voice.text.slice(0, -voice.latest.length) : voice.text;

  return (
    <BottomSheet onClose={onDone}>
      <View style={styles.row}>
        {listening ? (
          <View style={[styles.dot, { backgroundColor: theme.danger }]} />
        ) : (
          <ActivityIndicator color={theme.accent} />
        )}
        <View accessibilityLiveRegion="polite" style={styles.flex}>
          <AppText variant="navTitle">
            {listening ? 'Listening' : voice.phase === 'connecting' ? 'Connecting…' : 'Finishing…'}
          </AppText>
        </View>
        {listening && (
          <AppText variant="footnote" color={theme.muted}>
            {clock(seconds)} / {clock(voice.maxSeconds)}
          </AppText>
        )}
      </View>

      <ScrollView style={[styles.textBox, { backgroundColor: theme.subtle }]} contentContainerStyle={styles.textPad}>
        {voice.text ? (
          <AppText>
            {settled}
            {settled !== voice.text && <AppText color={theme.muted}>{voice.latest}</AppText>}
          </AppText>
        ) : (
          <AppText color={theme.muted}>
            {voice.phase === 'connecting' ? 'Wait before you speak' : 'Your words appear here'}
          </AppText>
        )}
      </ScrollView>

      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.levels}>
        {voice.levels.map((level, index) => (
          <View key={index} style={[styles.level, { backgroundColor: theme.accent, height: 4 + level * 24 }]} />
        ))}
      </View>

      {listening && left <= 10 && (
        <AppText variant="footnote" color={theme.warning} style={styles.center}>
          {Math.max(0, left)} seconds left. What you said so far will be kept.
        </AppText>
      )}

      <Button label="Done" icon="check" onPress={onDone} disabled={!listening} height={52} />
      <Button kind="secondary" label="Cancel" onPress={onCancel} />
      <AppText variant="footnote" color={theme.muted} style={styles.center}>
        Your voice is sent to OpenAI to turn it into text.
      </AppText>
    </BottomSheet>
  );
}

/** Shown when the app may not use the microphone. */
export function MicBlockedSheet({ message, onClose }: { message: string; onClose: () => void }) {
  const theme = useTheme();
  return (
    <BottomSheet onClose={onClose}>
      <AppText variant="largeTitle">The microphone is off</AppText>
      <AppText variant="subhead" color={theme.muted}>
        {message} You can still type it.
      </AppText>
      <Button
        label="Open phone settings"
        onPress={() => {
          onClose();
          void Linking.openSettings();
        }}
        height={52}
      />
      <Button kind="secondary" label="Type instead" onPress={onClose} />
    </BottomSheet>
  );
}

/** Why voice stopped or could not start. Typing keeps working either way. */
export function VoiceNotice({ problem, onRetry }: { problem: VoiceProblem; onRetry: () => void }) {
  const theme = useTheme();
  const color = problem.limit ? theme.muted : theme.danger;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.row}>
      <Icon name="alert" color={color} size={15} />
      <AppText variant="footnote" color={color} style={styles.flex}>
        {problem.message}
      </AppText>
      {problem.retry && (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={onRetry}>
          <AppText variant="footnote" color={theme.accent} style={styles.link}>
            Try again
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  faded: { opacity: 0.45 },
  center: { textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
  mic: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  textBox: { height: 120, flexGrow: 0, borderRadius: 12 },
  textPad: { padding: 14 },
  levels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 30 },
  level: { width: 3, borderRadius: 2 },
});
