import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import type { Contact } from '@/lib/api';
import { shortDate } from '@/lib/format';

/** `source` says how an address got there: typed, found in the request, or to be checked. */
export type Chip = { address: string; source: 'typed' | 'request' | 'check' };

/** Who a request named, when it gave no address, with matches from the user's mail. */
export type NamedPerson = { name: string; contacts: Contact[] };

export const MAX_RECIPIENTS = 10;

// the same rule as the server, which checks again before anything is sent
const ADDRESS =
  /^[A-Za-z0-9_%+'-]+(\.[A-Za-z0-9_%+'-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/** Adds addresses that are not on the list yet. */
export function addChips(current: Chip[], added: Chip[]): Chip[] {
  const known = new Set(current.map((chip) => chip.address.toLowerCase()));
  return [...current, ...added.filter((chip) => !known.has(chip.address.toLowerCase()))].slice(0, MAX_RECIPIENTS);
}

/** The "To" line: addresses as chips, and a box to type more. */
export function RecipientField({
  to,
  onChange,
  typing,
  onTyping,
  person,
  editable,
}: {
  to: Chip[];
  onChange: (to: Chip[]) => void;
  /** what is typed but not yet added */
  typing: string;
  onTyping: (typing: string) => void;
  person: NamedPerson | null;
  editable: boolean;
}) {
  const theme = useTheme();
  const [invalid, setInvalid] = useState(false);

  /** Turns what was typed into chips. */
  function commit(value = typing) {
    const parts = value.split(/[\s,;]+/).filter(Boolean);
    if (!parts.length) return onTyping('');
    if (!parts.every((part) => part.length <= 254 && ADDRESS.test(part))) {
      onTyping(value.trim());
      setInvalid(true);
      return;
    }
    onChange(addChips(to, parts.map((address) => ({ address, source: 'typed' }))));
    onTyping('');
    setInvalid(false);
  }

  const note = to.some((chip) => chip.source === 'check')
    ? 'check'
    : to.some((chip) => chip.source === 'request')
      ? 'request'
      : null;

  return (
    <View style={[styles.field, { borderBottomColor: theme.border }]}>
      <View style={styles.line}>
        <AppText variant="footnote" color={theme.muted} style={styles.label}>
          To
        </AppText>
        <View style={styles.chips}>
          {to.map((chip) => {
            const color = chip.source === 'check' ? theme.warning : theme.text;
            return (
              <View
                key={chip.address}
                style={[styles.chip, { backgroundColor: chip.source === 'check' ? theme.warningSoft : theme.subtle }]}>
                <AppText variant="footnote" color={color} numberOfLines={1} style={styles.shrink}>
                  {chip.address}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${chip.address}`}
                  disabled={!editable}
                  hitSlop={10}
                  onPress={() => onChange(to.filter((other) => other !== chip))}>
                  <Icon name="x" color={color} size={14} />
                </Pressable>
              </View>
            );
          })}
          {to.length < MAX_RECIPIENTS && (
            <TextInput
              value={typing}
              editable={editable}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="To"
              onChangeText={(value) => {
                setInvalid(false);
                // a space or comma ends an address
                if (/[\s,;]$/.test(value)) commit(value);
                else onTyping(value);
              }}
              onSubmitEditing={() => commit()}
              onBlur={() => commit()}
              placeholder={
                person && !to.length ? `Who is ${person.name}?` : to.length ? '' : 'Add an address or name them below'
              }
              placeholderTextColor={theme.muted}
              style={[styles.input, { color: theme.text }]}
            />
          )}
        </View>
      </View>
      {invalid && (
        <AppText variant="footnote" color={theme.danger} accessibilityRole="alert">
          That is not an email address.
        </AppText>
      )}
      {note === 'request' && (
        <AppText variant="footnote" color={theme.muted}>
          Taken from your request
        </AppText>
      )}
      {note === 'check' && (
        <AppText variant="footnote" color={theme.warning}>
          Worked out from your spoken words. Check every letter before sending.
        </AppText>
      )}
    </View>
  );
}

/** Addresses from past mail for a name; nothing is filled in until one is tapped. */
export function Suggestions({
  contacts,
  onPick,
  disabled,
}: {
  contacts: Contact[];
  onPick: (address: string) => void;
  disabled: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.suggestions, { borderBottomColor: theme.border }]}>
      <AppText variant="footnote" color={theme.muted}>
        From your mail
      </AppText>
      {contacts.map((contact) => (
        <Pressable
          key={contact.address}
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => onPick(contact.address)}
          style={({ pressed }) => [styles.contact, { backgroundColor: theme.subtle }, pressed && styles.pressed]}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {contact.name}
          </AppText>
          <AppText variant="footnote" color={theme.muted} numberOfLines={1}>
            {/* anyone can send mail under any name, so this is worth saying */}
            {contact.address} · {contact.written_to ? '' : 'wrote to you '}
            {shortDate(contact.date)}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.7 },
  field: { paddingHorizontal: 16, paddingVertical: 6, gap: 4, borderBottomWidth: 1 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  label: { width: 56, paddingTop: 9 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', minHeight: 30, borderRadius: 15, paddingLeft: 12, paddingRight: 8 },
  input: { flexGrow: 1, flexBasis: 72, minWidth: 0, minHeight: 36, paddingVertical: 4, fontFamily: fonts.regular, fontSize: 15 },
  suggestions: { paddingHorizontal: 16, paddingVertical: 10, gap: 8, borderBottomWidth: 1 },
  contact: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
});
