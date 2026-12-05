import { useState } from 'react';
import { Alert as NativeAlert, Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { AppText } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import type { Message } from '@/lib/api';
import { htmlToText } from '@/lib/format';

// Email HTML is written by strangers, so it is locked down:
// - scripts are turned off;
// - the policy below blocks everything loaded from outside, which also stops
//   tracking pixels from telling the sender the mail was opened.
const SAFE_HEAD = `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { font-family: sans-serif; margin: 12px; overflow-wrap: anywhere; }</style>`;

/** An email as readable text, with its original layout one tap away. */
export function EmailBody({ message }: { message: Message }) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const [original, setOriginal] = useState(false);
  const text = message.text.trim() || htmlToText(message.html ?? '');

  return (
    <View style={styles.body}>
      {original && message.html ? (
        // emails assume a white background
        <View style={[styles.frame, { height: height * 0.5, borderColor: theme.border }]}>
          <WebView
            source={{ html: SAFE_HEAD + message.html }}
            originWhitelist={['*']}
            javaScriptEnabled={false}
            domStorageEnabled={false}
            nestedScrollEnabled
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={openOutside}
          />
        </View>
      ) : (
        <AppText selectable>{text || '(no text)'}</AppText>
      )}
      {message.html && (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOriginal((shown) => !shown)}>
          <AppText variant="subheadMedium" color={theme.accent}>
            {original ? 'Show as text' : 'Show original layout'}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Links never open inside the email. The user sees the real address first, which also
 * stops an email from opening a page by itself.
 */
function openOutside({ url }: WebViewNavigation): boolean {
  // the email itself
  if (url.startsWith('about:') || url.startsWith('data:')) return true;
  if (/^(https?|mailto):/i.test(url)) {
    NativeAlert.alert('Open this link?', url.slice(0, 300), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open', onPress: () => void Linking.openURL(url) },
    ]);
  }
  return false;
}

const styles = StyleSheet.create({
  body: { gap: 10 },
  frame: { overflow: 'hidden', borderRadius: 8, borderWidth: 1, backgroundColor: '#ffffff' },
});
