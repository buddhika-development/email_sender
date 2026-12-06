# Email Sender mobile app

React Native app built with Expo (SDK 58), TypeScript and Expo Router. It uses the same
Flask server as the web app.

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
| `src/app` | Screens: sign in, inbox, conversation, new email |
| `src/components` | Reply and new email composers, voice sheet, message card, shared parts |
| `src/lib` | Server calls, sign-in state, voice typing, date and name helpers |
| `src/constants` | Colours and fonts from the Figma design |

## Checks

```bash
npm run lint
npx tsc --noEmit
npx expo-doctor
```
