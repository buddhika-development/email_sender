# Email Sender web app

The browser app for Email Sender. Users sign in with Google, read their Gmail inbox, and use AI to
sort it, write replies and write new emails.

Built with Next.js 16 (App Router), React 19, TypeScript and Tailwind CSS 4. It has no UI library:
the components in `components/` are its own.

> This version of Next.js has breaking changes compared with older ones. Read the guides in
> `node_modules/next/dist/docs/` before you change routing or config (see `AGENTS.md`).

## What users can do

- **Sign in** with Google (`/login`). The session is kept in a cookie for 7 days.
- **Read the inbox** (`/inbox`): a list on the left, the open conversation on the right, search, and "Load more".
- **Sent** (`/sent`): the emails you sent, with who each one went to. Switch boxes in the left drawer, which can be closed to just its icons.
- **Sort the inbox with AI** (off until switched on in Settings): each conversation gets a category chip
  and an Important chip. Sorting runs in batches of 20 and the chips appear as the answers arrive.
- **Filter the inbox**: the Filter button opens a menu of ticks (categories, and "Only important emails"),
  and the chips under it can be removed one by one. If a filter finds too few emails in the first 40,
  it says what it is doing and offers "Look further back".
- **Choose a default view** (Settings, "Inbox view"): "All emails", or chosen categories and/or only
  important. With a default set and nothing sorted yet, the inbox shows a "Finding your emails" card
  while it reads and sorts, then the matches.
- **Key information**: for important and business conversations, a summary and the facts, each with the quote it came from.
- **Reply with AI**: write instructions, get a draft, edit it, send it.
- **Write a new email with AI** (`/compose`): subject, recipients and body from a short request.
- **Voice typing**: speak instead of typing instructions (needs the microphone, so `localhost` or HTTPS).
- **Categories** (Settings): switch built-in categories off, add up to 10 of your own with a rule for the AI.
- **AI service**: choose between the services the server has set up (DeepSeek, OpenAI).

## Run it

You need Node.js 20 or newer and the server from `../server` running on port 5000.

```powershell
cd client
npm install
npm run dev
```

Open <http://localhost:3000>.

The browser only talks to Next.js. `next.config.ts` forwards every `/api/*` request to the Flask
server, so the session cookie stays on one address. The server address defaults to
`http://127.0.0.1:5000`; change it with the `API_URL` environment variable (for example in `.env.local`).

For Google sign-in, the server's `GOOGLE_REDIRECT_URI` must be
`http://localhost:3000/api/auth/google/callback` and be listed in your Google OAuth client.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build`, `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type check |

## Code

| Folder | Contents |
|---|---|
| `app/(auth)/login` | Sign-in page |
| `app/(mail)` | Signed-in pages: `inbox`, `inbox/[threadId]`, `compose`, `settings`, `settings/categories`. Its `layout.tsx` keeps the list, the sorting, the filter and the open conversation together |
| `components` | The screens' parts: thread list and view, filter menu, finding card, composers, voice, settings, category forms |
| `lib/api.ts` | Every call to the server, with types |
| `lib/use-sorting.ts` | Asks the server to sort the listed conversations and keeps the labels |
| `lib/use-inbox-filter.ts` | The filter, the saved default view and how far to look |
| `lib/use-categories.ts`, `lib/use-ai-settings.ts`, `lib/use-voice.ts` | Categories, AI settings and voice typing |
| `app/globals.css` | Colours from the Figma design (light and dark, following the system) and the Tailwind set-up |
| `public/pcm-worklet.js` | Turns microphone sound into audio for voice typing |

State is shared with React context (`useMail`) from the mail layout, so the list and the open
conversation always see the same labels and filter.
