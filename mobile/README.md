# Email Sender mobile app

The phone app for Email Sender. Users sign in with Google, read their Gmail inbox, and use AI to
sort it, write replies and write new emails. It uses the same Flask server as the web app
(see `../server`), and what a user chooses in Settings is shared between the two apps.

Built with React Native 0.88 and Expo SDK 58, TypeScript and Expo Router (React 19, React Compiler
on). Colours and fonts (Geist) come from the Figma design, in light and dark.

## What users can do

- **Sign in** with Google in the phone's browser. The token is kept in the phone's keychain.
- **Read the inbox**: pull to refresh, endless scroll, search, and a conversation screen with the messages.
- **Sort the inbox with AI** (off until switched on in Settings): each conversation gets a category chip
  and an Important chip, filled in as the answers arrive.
- **Filter the inbox**: the Filter button opens a sheet of ticks (categories, and "Only important emails").
  Chips under the header show what is ticked. If a filter finds too few emails in the first 40,
  it says what it is doing and offers "Look further back".
- **Choose a default view** (Settings, "Inbox view"): "All emails", or chosen categories and/or only
  important. With a default set and nothing sorted yet, the inbox shows a "Finding your emails" card
  while it reads and sorts, then the matches.
- **Key information** for important and business conversations: a summary and the facts, with quotes.
- **Sent**: tap the "Inbox" title to see the emails you sent, with who each one went to.
- **Reply with AI** and **write a new email with AI**: give instructions, edit the draft, send.
- **Voice typing**: speak instead of typing instructions.
- **Categories**: switch built-in categories off, add your own with a rule for the AI.
- **AI service**: choose between the services the server has set up.

## Run on a real phone with Expo Go

Google sign-in happens in the phone's browser, which cannot reach `localhost` on your
computer. The server therefore needs a public HTTPS address, for example from a tunnel.

> A tunnel puts your server on the internet. Run it with `docker compose up` (not
> `python main.py`, which starts Flask's debugger). Close the tunnel when you are not
> testing.

1. Start the server in `server/`:

   ```bash
   docker compose up -d
   ```

2. Install [ngrok](https://ngrok.com), sign up for a free account and add your token once:

   ```powershell
   winget install ngrok -s msstore
   ngrok config add-authtoken YOUR-TOKEN
   ```

   Then start a tunnel to port 5000 and leave it running:

   ```powershell
   ngrok http 5000
   ```

   It shows your address, such as `https://your-name.ngrok-free.app`. A free account keeps
   the same one. The phone browser may show an ngrok warning page at sign-in; tap **Visit Site**.

3. In Google Cloud, open the OAuth client and add this to "Authorized redirect URIs":

   ```
   https://your-name.ngrok-free.app/api/auth/google/callback
   ```

4. Add to `server/.env`, then restart with `docker compose up -d`:

   ```
   MOBILE_GOOGLE_REDIRECT_URI=https://your-name.ngrok-free.app/api/auth/google/callback
   MOBILE_REDIRECT_URIS=emailsender://auth,exp://YOUR-COMPUTER-IP:8081/--/auth
   ```

   The sign-in screen of the app shows the exact `exp://` address to use.

5. Create `mobile/.env.local`:

   ```
   EXPO_PUBLIC_API_URL=https://your-name.ngrok-free.app
   ```

6. In `mobile/`:

   ```bash
   npm install
   npx expo login
   npm start
   ```

7. Sign in to the same Expo account in Expo Go and scan the QR code (iPhone: Camera app,
   Android: Expo Go). The phone must be on the same router as the computer. If it cannot
   connect, use `npx expo start --tunnel`; the `exp://` address changes then.

The web app keeps working with its own `GOOGLE_REDIRECT_URI`.

## Voice typing

The microphone needs `OPENAI_API_KEY` on the server (see `server/README.md`). After
pulling this change, run `npm install` and restart Expo with `npx expo start --clear`.
In a web browser the mobile app has no microphone button.

## How sign-in works

1. The app opens `/api/auth/google/login?client=mobile` in the browser.
2. After Google, the server sends a code (valid 2 minutes) back to the app.
3. The app swaps the code for a token, using a secret only it knows (PKCE).
4. The token is kept in the phone's keychain and expires after 7 days.

## Code

| Folder | Contents |
|---|---|
| `src/app` | Screens: `sign-in`, `auth` (sign-in return), `index` (inbox), `thread/[id]`, `compose`, `settings`, `categories`, `category` |
| `src/components` | Thread row, message card, composers, voice sheet, filter sheet, finding card, bottom sheets, shared parts |
| `src/lib/api.ts` | Every call to the server, with types |
| `src/lib/auth-context.tsx`, `session-store.ts` | Sign-in state and the token in the keychain |
| `src/lib/sorting.tsx` | Asks the server to sort the listed conversations and keeps the labels |
| `src/lib/inbox-filter.tsx` | The filter, the saved default view and how far to look |
| `src/lib/use-threads.ts` | The inbox or search results, loaded page by page |
| `src/lib/categories.tsx`, `use-ai-settings.ts`, `use-voice.ts` | Categories, AI settings and voice typing |
| `src/constants` | Colours and fonts from the Figma design |

The providers for sign-in, sorting, categories and the inbox filter sit in `src/app/_layout.tsx`,
above the screens, so the labels and the filter stay while a conversation is open.

## Run in a web browser

`npm run web` opens the app in a browser. The browser cannot read the keychain, so sign-in
does not persist there, and there is no microphone button. Use it only for a quick look at screens.

## Checks

```bash
npm run lint
npx tsc --noEmit
npx expo-doctor
```
