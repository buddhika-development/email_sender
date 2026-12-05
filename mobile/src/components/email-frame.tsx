import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

// Email HTML is written by strangers. The server cleans it, and it is locked down
// here too:
// - scripts are turned off;
// - the policy below blocks everything loaded from outside, which also stops
//   tracking pixels from telling the sender the mail was opened. Only pictures
//   are allowed, and only after the user asks for them;
// - forms cannot send anything (default-src does not cover them).
function document(html: string, images: boolean): string {
  const policy = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    images ? 'img-src data: https:' : 'img-src data:',
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ');
  // a picture that is not loaded keeps its place
  const hidden = images ? '' : 'img[src^="http"] { background: #f2f4f7; outline: 1px dashed #d0d5dd; }';
  return `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { font-family: sans-serif; margin: 12px; overflow-wrap: anywhere; } img { max-width: 100%; } ${hidden}</style>
${html}`;
}

/**
 * The email as its sender designed it. Links never open inside it: `onLink` is told
 * the address so the user can check it first. Android lets a page load if that answer
 * takes too long, so the server also removes anything that could move the page by itself.
 */
export function EmailFrame({ html, images, onLink }: { html: string; images: boolean; onLink: (url: string) => void }) {
  return (
    <WebView
      // a new page when pictures are allowed
      key={images ? 'with-images' : 'without-images'}
      source={{ html: document(html, images) }}
      originWhitelist={['*']}
      javaScriptEnabled={false}
      domStorageEnabled={false}
      thirdPartyCookiesEnabled={false}
      mixedContentMode="never"
      // emails assume a white background, also on a dark phone
      forceDarkOn={false}
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={({ url }) => {
        // the email itself, and jumps inside it
        if (url === 'about:blank' || url.startsWith('about:blank#')) return true;
        onLink(url);
        return false;
      }}
      style={styles.frame}
    />
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: '#ffffff' },
});
