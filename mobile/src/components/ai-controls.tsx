/** The parts of the writing screens that replies and new emails share. */

import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Alert, AppText, Button } from '@/components/ui';
import { MicButton } from '@/components/voice';
import { fonts, useTheme } from '@/constants/theme';
import type { AiProvider, AiSettings, Tone } from '@/lib/api';

export type Mode = 'manual' | 'ai';

/** The two boxes voice can write into. */
export type VoiceTarget = 'request' | 'message';

const TONES: { value: Tone; label: string }[] = [
  { value: 'professional', label: 'Professional' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'short', label: 'Short' },
];

export function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.segments, { backgroundColor: theme.subtle }]}>
      {(['manual', 'ai'] as const).map((option) => {
        const on = mode === option;
        return (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option)}
            style={[styles.segment, on && { backgroundColor: theme.isDark ? theme.borderStrong : theme.surface }]}>
            <Icon name={option === 'manual' ? 'pencil' : 'sparkles'} color={on ? theme.accent : theme.muted} size={15} />
            <AppText variant="subheadMedium" color={on ? theme.text : theme.muted}>
              {option === 'manual' ? 'Write myself' : 'Generate with AI'}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** What to tell the AI, typed or spoken. */
export function RequestBox({
  value,
  onChange,
  placeholder,
  editable,
  onMic,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  editable: boolean;
  /** left out when voice cannot be offered */
  onMic?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.request, { backgroundColor: theme.surface, borderColor: theme.borderStrong }]}>
      <View style={styles.sparkles}>
        <Icon name="sparkles" color={theme.accent} />
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline
        maxLength={2000}
        editable={editable}
        accessibilityLabel="Instructions for the AI"
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        style={[styles.requestInput, { color: theme.text }]}
      />
      {onMic && <MicButton label="Speak your request" onPress={onMic} disabled={!editable} />}
    </View>
  );
}

export function ToneChips({
  tone,
  onChange,
  disabled,
}: {
  tone: Tone;
  onChange: (tone: Tone) => void;
  disabled: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.tones}>
      {TONES.map((option) => {
        const on = tone === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[
              styles.chip,
              {
                backgroundColor: on ? theme.primary : theme.surface,
                borderColor: on ? theme.primary : theme.borderStrong,
              },
              disabled && styles.faded,
            ]}>
            <AppText variant="subheadMedium" color={on ? theme.onPrimary : theme.text}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Says why the AI cannot be used, if it cannot. */
export function ProviderProblem({
  settings,
  provider,
  failed,
  reload,
  onOpenSettings,
}: {
  settings: AiSettings | null;
  provider: AiProvider | undefined;
  failed: boolean;
  reload: () => void;
  onOpenSettings: () => void;
}) {
  if (settings && !provider) {
    return (
      <>
        <Alert>
          {settings.providers.length
            ? 'The AI service you chose is not available. Choose another one in Settings.'
            : 'AI writing is not set up on the server.'}
        </Alert>
        {settings.providers.length > 0 && (
          <Button kind="secondary" label="Open Settings" onPress={onOpenSettings} height={46} />
        )}
      </>
    );
  }
  if (!settings && failed) {
    return (
      <>
        <Alert>Could not load the AI services.</Alert>
        <Button kind="secondary" label="Try again" icon="undo" onPress={reload} height={46} />
      </>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  faded: { opacity: 0.6 },
  segments: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 11 },
  segment: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 38, borderRadius: 9 },
  request: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderRadius: 12, paddingLeft: 12, paddingRight: 6, paddingVertical: 6 },
  sparkles: { paddingTop: 8 },
  requestInput: { flex: 1, minHeight: 40, maxHeight: 140, paddingHorizontal: 0, paddingTop: 6, paddingBottom: 6, textAlignVertical: 'top', fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  tones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 36, justifyContent: 'center', borderWidth: 1, borderRadius: 18, paddingHorizontal: 16 },
});
