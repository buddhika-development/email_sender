import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmailFrame } from '@/components/email-frame';
import { LinkSheet } from '@/components/link-sheet';
import { AppText } from '@/components/ui';
import { fonts, useTheme } from '@/constants/theme';
import type { Message } from '@/lib/api';
import { hasRemoteImages, htmlToText, splitLinks } from '@/lib/format';

/**
 * The words of one email. The formatted version comes first, with pictures hidden
 * until asked for, and plain text is one tap away. Fills the space it is given.
 */
export function EmailBody({ message }: { message: Message }) {
  const theme = useTheme();
  const [plain, setPlain] = useState(false);
  const [images, setImages] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const { html } = message;
  const text = message.text.trim() || htmlToText(html ?? '');
  const formatted = html && !plain ? html : null;

  return (
    <View style={styles.flex}>
      {html && (
        <View style={[styles.switchArea, { backgroundColor: theme.surface }]}>
          <View accessibilityRole="tablist" style={[styles.switch, { backgroundColor: theme.subtle }]}>
            <Tab label="Formatted" selected={!plain} onPress={() => setPlain(false)} />
            <Tab label="Plain text" selected={plain} onPress={() => setPlain(true)} />
          </View>
        </View>
      )}

      {formatted && !images && hasRemoteImages(formatted) && (
        <View style={[styles.notice, { backgroundColor: theme.primarySoft }]}>
          <AppText variant="footnote" color={theme.primaryText} style={styles.flex}>
            Images are hidden to protect your privacy.
          </AppText>
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setImages(true)}>
            <AppText variant="subheadMedium" color={theme.accent}>
              Load images
            </AppText>
          </Pressable>
        </View>
      )}

      {formatted ? (
        <EmailFrame html={formatted} images={images} onLink={setLink} />
      ) : (
        <ScrollView style={{ backgroundColor: theme.surface }} contentContainerStyle={styles.text}>
          <AppText selectable>
            {text
              ? splitLinks(text).map((part, index) =>
                  'text' in part ? (
                    part.text
                  ) : (
                    <Text
                      key={index}
                      accessibilityRole="link"
                      onPress={() => setLink(part.link)}
                      style={{ fontFamily: fonts.semibold, color: theme.accent }}>
                      {`${part.site} ↗`}
                    </Text>
                  ),
                )
              : '(no text)'}
          </AppText>
        </ScrollView>
      )}

      <LinkSheet url={link} onClose={() => setLink(null)} />
    </View>
  );
}

function Tab({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.tab,
        selected && { backgroundColor: theme.surface, borderColor: theme.border },
      ]}>
      <AppText variant="subheadMedium" color={selected ? theme.text : theme.muted}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  switchArea: { paddingHorizontal: 16, paddingBottom: 12 },
  switch: { flexDirection: 'row', gap: 3, borderRadius: 10, padding: 3 },
  tab: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingVertical: 6,
  },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  text: { padding: 16 },
});
