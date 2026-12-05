import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/bottom-sheet';
import { Icon } from '@/components/icon';
import { Alert, AppText, Button, IconButton } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import { ApiError, sendReply, streamDraft, type Message, type Tone } from '@/lib/api';
import { senderName } from '@/lib/format';
import { useAiSettings } from '@/lib/use-ai-settings';

export type Mode = 'manual' | 'ai';

const MAX_DRAFT = 20000;
const TONES: { value: Tone; label: string }[] = [
  { value: 'professional', label: 'Professional' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'short', label: 'Short' },
];

/**
 * The full-screen reply. Both modes edit the same draft; only the confirmed Send sends it.
 * It stays mounted while hidden, so closing it keeps the draft.
 */
export function ReplyComposer({
  visible,
  threadId,
  subject,
  message,
  userEmail,
  mode,
  onModeChange,
  onClose,
  onOpenSettings,
  onSent,
}: {
  visible: boolean;
  threadId: string;
  subject: string;
  message: Message;
  userEmail: string;
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  onClose: () => void;
  onOpenSettings: () => void;
  onSent: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const [instructions, setInstructions] = useState('');
  const [tone, setTone] = useState<Tone>('professional');
  const [previousDraft, setPreviousDraft] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  // stop the AI if the user leaves the conversation
  useEffect(() => () => abort.current?.abort(), []);

  const ai = mode === 'ai';
  const busy = generating || sending;

  const { settings, provider, failed, reload } = useAiSettings();
  // asked again each time the AI reply is shown, for example after visiting Settings
  useEffect(() => {
    if (visible && ai) void reload();
  }, [visible, ai, reload]);

  function close() {
    if (sending) return;
    if (confirming) setConfirming(false);
    else onClose();
  }

  async function generate() {
    if (!provider) return;
    const before = draft;
    const controller = new AbortController();
    abort.current = controller;
    setGenerating(true);
    setError(null);

    let written = '';
    try {
      await streamDraft(
        threadId,
        { message_id: message.id, instructions: instructions.trim(), tone, draft: before, provider: provider.id },
        (piece) => {
          written += piece;
          setDraft(written);
        },
        controller.signal,
      );
      setInstructions('');
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof ApiError ? cause.message : 'Could not write the reply.');
        // the service may have stopped being available
        void reload();
      }
    } finally {
      // the old text can be brought back if the new text replaced it
      if (written) setPreviousDraft(before);
      setGenerating(false);
    }
  }

  async function send() {
    setSending(true);
    setError(null);
    try {
      await sendReply(threadId, message.id, draft);
      setDraft('');
      setInstructions('');
      setPreviousDraft(null);
      onSent();
    } catch (cause) {
      // no answer from the server does not mean the email was not sent
      setError(
        cause instanceof ApiError && cause.status !== 0
          ? cause.message
          : 'Could not confirm the send. Check your Sent folder before trying again.',
      );
    } finally {
      setSending(false);
      setConfirming(false);
    }
  }

  const counter = `${draft.length.toLocaleString('en-US')} / ${MAX_DRAFT.toLocaleString('en-US')}`;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={[styles.flex, { backgroundColor: theme.surface, paddingTop: insets.top }]}>
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <View style={[styles.nav, { borderBottomColor: theme.border }]}>
            <IconButton icon="x" label="Back to the email" onPress={close} disabled={sending} />
            <AppText variant="navTitle" numberOfLines={1} style={styles.flex}>
              Reply to {senderName(message.reply_to) || '(no address)'}
            </AppText>
          </View>

          <View style={[styles.modes, { borderBottomColor: theme.border }]}>
            <View style={[styles.segments, { backgroundColor: theme.subtle }]}>
              {(['manual', 'ai'] as const).map((option) => {
                const on = mode === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => onModeChange(option)}
                    style={[styles.segment, on && { backgroundColor: theme.isDark ? theme.borderStrong : theme.surface }]}>
                    <Icon
                      name={option === 'manual' ? 'pencil' : 'sparkles'}
                      color={on ? theme.accent : theme.muted}
                      size={15}
                    />
                    <AppText variant="subheadMedium" color={on ? theme.text : theme.muted}>
                      {option === 'manual' ? 'Write myself' : 'Generate with AI'}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.to}>
              <AppText variant="footnote" color={theme.muted}>
                To
              </AppText>
              <View style={[styles.pill, { backgroundColor: theme.subtle }]}>
                <AppText variant="footnote" numberOfLines={1}>
                  {message.reply_to || '(no address)'}
                </AppText>
              </View>
            </View>
          </View>

          {ai && (
            <View style={[styles.aiPanel, { backgroundColor: theme.primarySoft }]}>
              <View style={[styles.instructions, { backgroundColor: theme.surface, borderColor: theme.borderStrong }]}>
                <Icon name="sparkles" color={theme.accent} />
                <TextInput
                  value={instructions}
                  onChangeText={setInstructions}
                  multiline
                  maxLength={2000}
                  editable={!generating}
                  accessibilityLabel="Instructions for the AI"
                  placeholder={
                    draft
                      ? 'What should change? For example: make it shorter'
                      : 'What should the reply say? For example: accept and suggest Tuesday'
                  }
                  placeholderTextColor={theme.muted}
                  style={[styles.instructionsInput, { color: theme.text }]}
                />
              </View>
              <View style={styles.tones}>
                {TONES.map((option) => {
                  const on = tone === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on, disabled: generating }}
                      disabled={generating}
                      onPress={() => setTone(option.value)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: on ? theme.primary : theme.surface,
                          borderColor: on ? theme.primary : theme.borderStrong,
                        },
                        generating && styles.faded,
                      ]}>
                      <AppText variant="subheadMedium" color={on ? theme.onPrimary : theme.text}>
                        {option.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              {generating ? (
                <Button kind="secondary" label="Stop" icon="stop" onPress={() => abort.current?.abort()} height={46} />
              ) : (
                <Button
                  label={draft ? 'Update draft' : 'Generate'}
                  icon="sparkles"
                  onPress={generate}
                  disabled={sending || !provider || !instructions.trim()}
                  height={46}
                />
              )}
              {settings && !provider && (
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
              )}
              {!settings && failed && (
                <>
                  <Alert>Could not load the AI services.</Alert>
                  <Button kind="secondary" label="Try again" icon="undo" onPress={reload} height={46} />
                </>
              )}
            </View>
          )}

          <TextInput
            value={draft}
            onChangeText={setDraft}
            multiline
            maxLength={MAX_DRAFT}
            editable={!busy}
            accessibilityLabel="Your reply"
            placeholder={generating ? 'Writing…' : 'Write your reply'}
            placeholderTextColor={theme.muted}
            style={[styles.editor, { color: theme.text }]}
          />

          {error && (
            <View style={styles.error}>
              <Alert>{error}</Alert>
            </View>
          )}

          <View style={[styles.footer, { borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, 8) }]}>
            <View style={styles.footerRow}>
              {!generating && ai && previousDraft !== null && (
                <Button
                  kind="secondary"
                  label="Undo"
                  icon="undo"
                  disabled={sending}
                  onPress={() => {
                    setDraft(previousDraft);
                    setPreviousDraft(null);
                  }}
                />
              )}
              {generating ? (
                <AppText variant="footnote" color={theme.accent} style={styles.flex}>
                  Writing your draft…
                </AppText>
              ) : (
                !(ai && previousDraft !== null) && (
                  <AppText variant="footnote" color={theme.muted} style={styles.flex}>
                    {counter}
                  </AppText>
                )
              )}
              <Button
                label="Send"
                icon="send"
                onPress={() => setConfirming(true)}
                disabled={busy || !draft.trim() || !message.reply_to}
                style={ai && !generating && previousDraft !== null ? styles.flex : undefined}
              />
            </View>
            {ai && (provider || (settings && settings.providers.length > 0)) && (
              <View style={styles.privacyBlock}>
                <AppText variant="footnote" color={theme.muted} style={styles.privacy}>
                  {provider
                    ? `This conversation is sent to ${provider.label} to write the draft.`
                    : 'Nothing is sent to an AI service until you choose one.'}
                </AppText>
                {provider && (
                  <Pressable accessibilityRole="link" hitSlop={12} disabled={busy} onPress={onOpenSettings}>
                    <AppText variant="footnote" color={theme.accent} style={styles.link}>
                      Change in Settings
                    </AppText>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        </KeyboardAvoidingView>

        {confirming && (
          <BottomSheet onClose={() => !sending && setConfirming(false)}>
            <AppText variant="largeTitle">Send this reply?</AppText>
            <View style={[styles.summary, { backgroundColor: theme.subtle }]}>
              <AppText variant="subheadMedium">To: {message.reply_to}</AppText>
              <AppText variant="subhead" color={theme.muted}>
                Subject: {/^re:/i.test(subject) ? subject : `Re: ${subject}`}
              </AppText>
            </View>
            <AppText variant="subhead" color={theme.muted}>
              The email is sent from {userEmail} and cannot be unsent.
            </AppText>
            <Button label={sending ? 'Sending…' : 'Send now'} icon="send" onPress={send} loading={sending} height={52} />
            <Button kind="secondary" label="Keep editing" onPress={() => setConfirming(false)} disabled={sending} />
          </BottomSheet>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  faded: { opacity: 0.6 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  modes: { paddingHorizontal: 16, paddingVertical: 10, gap: 10, borderBottomWidth: 1 },
  segments: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 11 },
  segment: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 38, borderRadius: 9 },
  to: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { flexShrink: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  aiPanel: { paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  instructions: { flexDirection: 'row', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
  instructionsInput: { flex: 1, maxHeight: 96, padding: 0, fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  tones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 36, justifyContent: 'center', borderWidth: 1, borderRadius: 18, paddingHorizontal: 16 },
  editor: { flex: 1, minHeight: 64, padding: 16, textAlignVertical: 'top', fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  error: { paddingHorizontal: 16, paddingBottom: 8 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: 1 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  privacyBlock: { alignItems: 'center', gap: 4 },
  privacy: { textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
  summary: { borderRadius: 12, padding: 14, gap: 4 },
});
