import { useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ModeSwitch,
  ProviderProblem,
  RequestBox,
  ToneChips,
  type Mode,
  type VoiceTarget,
} from '@/components/ai-controls';
import { BottomSheet } from '@/components/bottom-sheet';
import { addChips, RecipientField, Suggestions, type Chip, type NamedPerson } from '@/components/recipient-field';
import { Alert, AppText, Button, IconButton } from '@/components/ui';
import { MicBlockedSheet, VoiceNotice, VoiceSheet } from '@/components/voice';
import { fonts, useTheme } from '@/constants/theme';
import { ApiError, sendEmail, streamEmailDraft, type Tone } from '@/lib/api';
import { appendText, insertText } from '@/lib/text';
import { useAiSettings } from '@/lib/use-ai-settings';
import { useCursor } from '@/lib/use-cursor';
import { useVoice } from '@/lib/use-voice';

const MAX_BODY = 20000;
const MAX_SUBJECT = 250;
const MAX_INSTRUCTIONS = 2000;

type SavedEmail = {
  /** whose unsent email this is, so that nobody else who signs in sees it */
  owner: string;
  to: Chip[];
  typing: string;
  person: NamedPerson | null;
  subject: string;
  body: string;
  instructions: string;
  tone: Tone;
  mode: Mode;
  spoken: boolean;
};

// the unsent email, kept in memory while the screen is closed
let kept: SavedEmail | null = null;

/** A new email, written by hand or by the AI. Only the confirmed Send sends it. */
export function EmailComposer({
  userEmail,
  onClose,
  onOpenSettings,
}: {
  userEmail: string;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [saved] = useState(() => (kept?.owner === userEmail ? kept : null));
  const [to, setTo] = useState<Chip[]>(saved?.to ?? []);
  const [typing, setTyping] = useState(saved?.typing ?? '');
  const [person, setPerson] = useState<NamedPerson | null>(saved?.person ?? null);
  const [subject, setSubject] = useState(saved?.subject ?? '');
  const [body, setBody] = useState(saved?.body ?? '');
  const [instructions, setInstructions] = useState(saved?.instructions ?? '');
  const [tone, setTone] = useState<Tone>(saved?.tone ?? 'professional');
  const [mode, setMode] = useState<Mode>(saved?.mode ?? 'ai');
  // the request holds dictated words, which may be misheard
  const [spoken, setSpoken] = useState(saved?.spoken ?? false);
  const [previous, setPrevious] = useState<{ subject: string; body: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const ai = mode === 'ai';
  const busy = generating || sending;
  const { settings, provider, failed, reload } = useAiSettings();

  useEffect(() => {
    void reload();
  }, [reload]);
  // stop the AI if the user leaves the screen
  useEffect(() => () => abort.current?.abort(), []);

  useEffect(() => {
    kept = { owner: userEmail, to, typing, person, subject, body, instructions, tone, mode, spoken };
  }, [userEmail, to, typing, person, subject, body, instructions, tone, mode, spoken]);

  const cursor = useCursor();
  const voice = useVoice<VoiceTarget>((target, text) => {
    setSentTo(null);
    if (target === 'request') {
      setInstructions((current) => appendText(current, text, MAX_INSTRUCTIONS));
      setSpoken(true);
      return;
    }
    const at = cursor.take();
    setBody((current) => insertText(current, text, at?.start ?? current.length, at?.end ?? current.length, MAX_BODY));
  });
  // gone once the day's voice time is used up
  const mic = voice.supported && Boolean(settings?.voice_available) && !voice.limit;
  const recording = voice.active !== null;
  const blocked = voice.problem?.blocked ? voice.problem : null;
  const notice = voice.problem && !voice.problem.blocked ? voice.problem : null;
  const ready = to.length > 0 && !typing.trim() && subject.trim() && body.trim();
  // names are offered until somebody is on the "To" line
  const asking = person && !to.length && person.contacts.length ? person : null;

  // Android's back button closes what is on top first
  const { cancel, dismiss } = voice;
  useEffect(() => {
    if (!recording && !blocked && !confirming) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (recording) cancel();
      else if (blocked) dismiss();
      else if (!sending) setConfirming(false);
      return true;
    });
    return () => subscription.remove();
  }, [recording, blocked, confirming, sending, cancel, dismiss]);

  function changeInstructions(value: string) {
    setInstructions(value);
    if (!value.trim()) setSpoken(false);
  }

  function changeRecipients(next: Chip[]) {
    setTo(next);
    setSentTo(null);
    if (next.length) setPerson(null);
  }

  async function generate() {
    if (!provider) return;
    const before = { subject, body };
    const controller = new AbortController();
    abort.current = controller;
    cursor.take();
    setGenerating(true);
    setError(null);
    setSentTo(null);

    let written = '';
    let changed = false;
    try {
      await streamEmailDraft(
        {
          instructions: instructions.trim(),
          tone,
          subject,
          draft: body,
          has_recipient: to.length > 0 || typing.trim() !== '',
          spoken,
          provider: provider.id,
        },
        (event) => {
          if (event.subject !== undefined) {
            setSubject(event.subject);
            changed = true;
          }
          if (event.recipients) {
            const found: Chip[] = event.recipients.map((recipient) => ({
              address: recipient.address,
              source: recipient.check ? 'check' : 'request',
            }));
            setTo((current) => (current.length ? current : addChips([], found)));
            setPerson(event.name ? { name: event.name, contacts: event.suggestions ?? [] } : null);
          }
          if (event.content) {
            written += event.content;
            changed = true;
            setBody(written);
          }
        },
        controller.signal,
      );
      changeInstructions('');
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof ApiError ? cause.message : 'Could not write the email.');
        // the service may have stopped being available
        void reload();
      }
    } finally {
      // the old text can be brought back if new text replaced it
      if (changed) setPrevious(before);
      setGenerating(false);
    }
  }

  async function send() {
    const addresses = to.map((chip) => chip.address);
    setSending(true);
    setError(null);
    try {
      await sendEmail({ to: addresses, subject: subject.trim(), body });
      setTo([]);
      setTyping('');
      setPerson(null);
      setSubject('');
      setBody('');
      changeInstructions('');
      setPrevious(null);
      setSentTo(addresses.join(', '));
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

  const undo = !generating && ai && previous !== null;
  const privacy = ai && provider ? `${provider.label} writes the email.${mic ? ' OpenAI turns voice into text.' : ''}` : null;

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <View style={[styles.nav, { borderBottomColor: theme.border }]}>
          <IconButton icon="x" label="Close" onPress={onClose} disabled={sending} />
          <AppText variant="navTitle" style={styles.flex}>
            New email
          </AppText>
        </View>

        <ScrollView style={styles.flex} contentContainerStyle={styles.grow} keyboardShouldPersistTaps="handled">
          {sentTo && (
            <View style={styles.pad}>
              <Alert kind="success">{`Email sent to ${sentTo}.`}</Alert>
            </View>
          )}
          <View style={[styles.modes, { borderBottomColor: theme.border }]}>
            <ModeSwitch mode={mode} onChange={setMode} />
          </View>

          <RecipientField
            to={to}
            onChange={changeRecipients}
            typing={typing}
            onTyping={setTyping}
            person={person}
            editable={!sending}
          />
          <View style={[styles.subjectLine, { borderBottomColor: theme.border }]}>
            <AppText variant="footnote" color={theme.muted} style={styles.label}>
              Subject
            </AppText>
            <TextInput
              value={subject}
              maxLength={MAX_SUBJECT}
              editable={!busy}
              onChangeText={(value) => {
                setSubject(value);
                setSentTo(null);
              }}
              accessibilityLabel="Subject"
              placeholder={ai ? 'Written for you' : 'Add a subject'}
              placeholderTextColor={theme.muted}
              style={[styles.subject, { color: theme.text }]}
            />
          </View>

          {asking && (
            <Suggestions
              contacts={asking.contacts}
              disabled={sending}
              onPick={(address) => {
                changeRecipients(addChips(to, [{ address, source: 'typed' }]));
                setTyping('');
              }}
            />
          )}

          {/* the suggestions take this place until an address is chosen or typed */}
          {ai && !(asking && !typing) && (
            <View style={[styles.aiPanel, { backgroundColor: theme.primarySoft }]}>
              <RequestBox
                value={instructions}
                onChange={changeInstructions}
                editable={!busy}
                onMic={mic ? () => void voice.start('request') : undefined}
                placeholder={
                  body
                    ? mic
                      ? 'What should change? Type it or tap the mic'
                      : 'What should change? For example: make it shorter'
                    : mic
                      ? 'What should the email say, and to whom? Type it or tap the mic'
                      : 'What should the email say, and to whom?'
                }
              />
              {notice?.target === 'request' && (
                <VoiceNotice problem={notice} onRetry={() => void voice.start('request')} />
              )}
              <ToneChips tone={tone} onChange={setTone} disabled={generating} />
              {generating ? (
                <Button kind="secondary" label="Stop" icon="stop" onPress={() => abort.current?.abort()} height={46} />
              ) : (
                <Button
                  label={body ? 'Update draft' : 'Write email'}
                  icon="sparkles"
                  onPress={generate}
                  disabled={sending || !provider || !instructions.trim()}
                  height={46}
                />
              )}
              {spoken && instructions !== '' && !generating && (
                <AppText variant="footnote" color={theme.muted}>
                  Check the words, then tap {body ? 'Update draft' : 'Write email'}.
                </AppText>
              )}
              <ProviderProblem
                settings={settings}
                provider={provider}
                failed={failed}
                reload={reload}
                onOpenSettings={onOpenSettings}
              />
            </View>
          )}

          <TextInput
            value={body}
            onChangeText={(value) => {
              setBody(value);
              setSentTo(null);
            }}
            {...cursor.props}
            multiline
            scrollEnabled={false}
            maxLength={MAX_BODY}
            editable={!busy}
            accessibilityLabel="Message"
            placeholder={generating ? 'Writing…' : ai ? 'The message appears here' : 'Write your message'}
            placeholderTextColor={theme.muted}
            style={[styles.editor, { color: theme.text }]}
          />
        </ScrollView>

        {!ai && mic && (
          <View style={styles.dictate}>
            <Button
              kind="secondary"
              label="Dictate"
              icon="mic"
              disabled={sending}
              onPress={() => void voice.start('message')}
              height={40}
            />
          </View>
        )}
        {notice?.target === 'message' && (
          <View style={styles.pad}>
            <VoiceNotice problem={notice} onRetry={() => void voice.start('message')} />
          </View>
        )}
        {error && (
          <View style={styles.pad}>
            <Alert>{error}</Alert>
          </View>
        )}

        <View style={[styles.footer, { borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, 8) }]}>
          <View style={styles.footerRow}>
            {undo ? (
              <Button
                kind="secondary"
                label="Undo"
                icon="undo"
                disabled={sending}
                onPress={() => {
                  setSubject(previous.subject);
                  setBody(previous.body);
                  setPrevious(null);
                  cursor.take();
                }}
              />
            ) : (
              <AppText variant="footnote" color={generating ? theme.accent : theme.muted} style={styles.flex}>
                {generating
                  ? 'Writing your email…'
                  : `${body.length.toLocaleString('en-US')} / ${MAX_BODY.toLocaleString('en-US')}`}
              </AppText>
            )}
            <Button
              label="Send"
              icon="send"
              onPress={() => setConfirming(true)}
              disabled={busy || !ready}
              style={undo ? styles.flex : undefined}
            />
          </View>
          {privacy && (
            <AppText variant="footnote" color={theme.muted} style={styles.center}>
              {privacy}
            </AppText>
          )}
        </View>
      </KeyboardAvoidingView>

      {voice.active && <VoiceSheet voice={voice.active} onDone={voice.done} onCancel={voice.cancel} />}
      {blocked && <MicBlockedSheet message={blocked.message} onClose={voice.dismiss} />}

      {confirming && (
        <BottomSheet onClose={() => !sending && setConfirming(false)}>
          <AppText variant="largeTitle">Send this email?</AppText>
          <View style={[styles.summary, { backgroundColor: theme.subtle }]}>
            <AppText variant="subheadMedium">To: {to.map((chip) => chip.address).join(', ')}</AppText>
            <AppText variant="subhead" color={theme.muted}>
              Subject: {subject.trim()}
            </AppText>
          </View>
          <AppText variant="subhead" color={theme.muted}>
            The email is sent from {userEmail} and cannot be unsent.
          </AppText>
          <Button label={sending ? 'Sending…' : 'Send now'} icon="send" onPress={send} loading={sending} height={52} />
          <Button kind="secondary" label="Keep editing" onPress={() => setConfirming(false)} disabled={sending} />
        </BottomSheet>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  center: { textAlign: 'center' },
  pad: { paddingHorizontal: 16, paddingVertical: 8 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 6, paddingRight: 16, borderBottomWidth: 1 },
  modes: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
  subjectLine: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderBottomWidth: 1 },
  label: { width: 56 },
  subject: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 8, fontFamily: fonts.medium, fontSize: 15 },
  aiPanel: { paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  editor: { flexGrow: 1, minHeight: 160, padding: 16, textAlignVertical: 'top', fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  dictate: { alignItems: 'flex-start', paddingHorizontal: 16, paddingBottom: 8 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: 1 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summary: { borderRadius: 12, padding: 14, gap: 4 },
});
