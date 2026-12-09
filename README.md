# Email Sender

An email app that works on top of your Gmail. You read your inbox, and AI helps you with the
slow parts: it sorts the emails into categories, marks the important ones, pulls out the key
facts, and writes replies and new emails from a short instruction, typed or spoken. You always
read and edit the draft before anything is sent.

It comes as a **web app** and a **phone app**. Both use the same server and the same account,
so a setting changed on one shows on the other.

## What you can do

| Feature | What it means |
|---|---|
| Google sign-in | No new password. The app asks Google only to read and send mail |
| Inbox | Conversations from Gmail, with search and paging |
| AI sorting | Each conversation gets a category (Business, Professional, Personal, Marketing, Other, or your own) and an Important mark. Off until you turn it on |
| Inbox filter | Tick categories and/or "Only important emails" to see only those |
| Default view | Choose in Settings whether the inbox opens with all emails or with chosen categories already ticked. A "Finding your emails" card shows while the first sort runs |
| Key information | For important and business conversations (needs AI sorting on): a short summary and the facts, each with the quote it came from |
| Reply and new email with AI | Say what you want, get a draft, edit it, send it through Gmail |
| Voice typing | Speak instead of typing your instruction |
| Own categories | Switch built-in categories off, and add up to 10 of your own with a rule the AI follows |
| Choice of AI | DeepSeek or OpenAI, chosen by each user in Settings |

## How it works

```mermaid
flowchart LR
    Web["Web app<br/>Next.js"] -->|"/api (cookie)"| API
    Mobile["Phone app<br/>Expo / React Native"] -->|"/api (bearer token)"| API
    API["Server<br/>Flask"] --> PG[("PostgreSQL<br/>users, labels, categories")]
    API --> Redis[("Redis<br/>inbox cache, locks")]
    API --> Gmail["Gmail API<br/>read and send"]
    API --> AI["AI service<br/>DeepSeek or OpenAI"]
    Web -.->|"audio"| Voice["OpenAI<br/>speech to text"]
    Mobile -.->|"audio"| Voice
```

1. **Sign in.** The app sends the user to Google. Google sends them back to the server, which saves
   the Google tokens (encrypted) and starts a session: a cookie for the web, a one-time code swapped
   for a token for the phone.
2. **Load the inbox.** The server asks Gmail for 20 conversations and keeps the list in Redis for
   5 minutes. Labels already saved in PostgreSQL are added to each row.
3. **Sort.** If the user turned sorting on, the app sends the unlabelled conversations, 20 at a
   time. The server sends the sender, the subject and the first part of each email to the AI in one
   request, and streams back one answer per email. The labels appear in the list one by one and are
   saved, so each email is sorted once (and again only if a newer message arrives).
4. **Filter.** The filter works on those labels in the app. With a default view saved, the app starts
   already filtered: it reads and sorts until it has 10 matches or has checked 40 emails, then
   shows them. "Look further back" checks 20 more.
5. **Key information.** When an important or business conversation is opened, the AI lists its
   summary and facts. Each fact has a quote that is checked against the email.
6. **Write and send.** The user's instruction and the conversation go to the AI, which returns a
   draft. The user edits it and the server sends it with Gmail.
7. **Voice.** The server only gives the app a key that works for 60 seconds. The audio goes straight
   from the app to OpenAI, so it never passes through the server.

### Privacy and safety

- Sorting is **off** for every user until they switch it on, because it sends email text to the AI
  service they chose. Drafts send a conversation only when the user asks for a draft.
- Google tokens, cached inbox lists and key information are stored encrypted.
- The web session cookie is `HttpOnly` and `SameSite=Lax`. The phone keeps its token in the keychain.
- Email HTML is cleaned before it is shown. Email text is fenced off in the AI prompts so an email
  cannot give the AI orders.
- Voice usage has a limit per recording and per user per day. Set a monthly spending limit on the
  OpenAI account that owns the key.

## Technologies

| Part | Technologies |
|---|---|
| Server | Python 3.13, Flask, Gunicorn, SQLAlchemy, Flask-Alembic (migrations), `uv` for packages |
| Data | PostgreSQL 17 with pgvector, Redis 7 |
| AI | LangChain with DeepSeek and OpenAI models, OpenAI realtime transcription for voice |
| Google | Google OAuth 2.0 (with PKCE for the phone), Gmail API |
| Security | `cryptography` (Fernet) for stored data, `nh3` to clean email HTML |
| Web app | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Phone app | React Native 0.88, Expo SDK 58, Expo Router, TypeScript, React Compiler |
| Tools | Docker and Docker Compose, ESLint, draw.io (diagrams), Figma (designs) |

## Folders

| Folder | What is in it |
|---|---|
| [`server`](server/README.md) | The Flask API, AI code, database models and migrations, Docker files |
| [`client`](client/README.md) | The web app |
| [`mobile`](mobile/README.md) | The phone app |
| [`docs/diagrams`](docs/diagrams/README.md) | Draw.io diagrams: architecture, sign-in, sorting, key information, drafts, voice, stored data |

## Run everything on your computer

You need Docker, Node.js 20 or newer, and a Google OAuth client ("Web application") from Google Cloud.

1. **Server.** Copy `server/.env.example` to `server/.env`, fill it in, then:

   ```powershell
   cd server
   docker compose up -d --build
   docker exec email-writer-api-1 flask --app main db upgrade
   ```

2. **Web app.**

   ```powershell
   cd client
   npm install
   npm run dev
   ```

   Open <http://localhost:3000>.

3. **Phone app.** It needs a public HTTPS address for the server (for example from ngrok), because
   Google sign-in happens in the phone's browser. The steps are in [`mobile/README.md`](mobile/README.md).

Each folder's README has the details: settings, scripts, code layout and checks.

## Current state

- The checks in the project are the linters and type checks (`npm run lint`, `npx tsc --noEmit`).
  There is no automated test suite in the repository yet.
- Voice typing with the real OpenAI service has not been tried on a phone yet.
