# Email Sender server

The API behind the web app and the mobile app. It signs users in with Google, reads and sends
their Gmail, and asks an AI service to sort the inbox, write drafts and pull out key facts.

Built with Python 3.13, Flask, PostgreSQL (with pgvector), Redis and LangChain. It runs in Docker.

## What it does

| Area | What the server does |
|---|---|
| Sign in | Google sign-in for the web app (session cookie) and the mobile app (one-time code, PKCE, bearer token) |
| Inbox | Lists Gmail conversations, 20 per page, cached in Redis for 5 minutes |
| AI sorting | Gives each conversation a category and an important flag; streams one answer per email |
| Key information | For important and business conversations: a short summary and the facts, each with a quote from the email |
| Drafts | Writes a reply, or a new email (subject, recipients, body), from the user's instructions |
| Sending | Sends the reply or new email through Gmail |
| Categories | Five built-in categories (Business, Professional, Personal, Marketing, Other), which can be switched off, and up to 10 of the user's own |
| Inbox view | Saves what the inbox shows when it opens: all emails, or chosen categories and/or only important |
| Voice typing | Hands out a short-lived OpenAI key so the app can send audio straight to OpenAI |

## Run it

You need Docker and a Google OAuth client ("Web application") from Google Cloud.

1. Copy the settings file and fill it in:

   ```powershell
   cd server
   copy .env.example .env
   ```

   Set at least `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SECRET_KEY`, `TOKEN_ENCRYPTION_KEY`,
   `POSTGRES_PASSWORD` (and the same password in `DATABASE_URL`) and one AI key
   (`DEEPSEEK_API_KEY` or `OPENAI_API_KEY`). The file explains each value, and how to make
   the two keys.

2. Start the server, the database and Redis:

   ```powershell
   docker compose up -d --build
   ```

3. Create the tables. This is not done on start, so run it the first time and after every update that adds a migration:

   ```powershell
   docker exec email-writer-api-1 flask --app main db upgrade
   ```

4. Check it: <http://127.0.0.1:5000/api/health/> should answer.

The API listens on `127.0.0.1:5000`, PostgreSQL on `5432` and Redis on `6379`, all on your
own computer only. `./src` is mounted into the container and the server reloads when a file
changes. Run it with `docker compose up`, not `python main.py`, which starts Flask's debugger.

## Settings

All settings are in `.env` (see `.env.example`).

| Setting | Meaning |
|---|---|
| `DEFAULT_LLM_PROVIDER` | The AI service used until a user chooses one: `deepseek` or `openai` |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_WRITER_MODEL` | DeepSeek |
| `OPENAI_API_KEY`, `OPENAI_WRITER_MODEL` | OpenAI. Leave empty to not offer it |
| `OPENAI_TRANSCRIBE_MODEL`, `VOICE_MAX_SECONDS`, `VOICE_DAILY_SECONDS` | Voice typing |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `FRONTEND_URL` | Google sign-in for the web app |
| `MOBILE_GOOGLE_REDIRECT_URI`, `MOBILE_REDIRECT_URIS` | Google sign-in for the mobile app |
| `SECRET_KEY` | Signs the session cookie |
| `TOKEN_ENCRYPTION_KEY` | Encrypts Google tokens, cached inbox lists and key information |
| `SESSION_COOKIE_SECURE` | Set to `true` when the app is served over HTTPS |
| `DATABASE_URL`, `POSTGRES_*`, `REDIS_URL` | Database and cache |

## API

Every route starts with `/api`. Signed-in routes take the session cookie (web) or an
`Authorization: Bearer` token (mobile). Answers have the form `{"status": "success", "message": "...", "data": [...]}`.

| Route | Purpose |
|---|---|
| `GET /health/` | Is the server up |
| `GET /auth/google/login`, `GET /auth/google/callback` | Start and finish Google sign-in |
| `POST /auth/mobile/token` | Mobile swaps its one-time code for a token |
| `GET /auth/me`, `POST /auth/logout` | The signed-in user, sign out |
| `GET /gmail/threads` | A page of the inbox or of sent mail (`?folder=sent`), or search results (`?q=`). The inbox has saved labels |
| `GET /gmail/threads/<id>` | One conversation, without drafts and deleted messages |
| `POST /gmail/threads/labels` | Sort up to 20 conversations; streams one JSON line per email |
| `POST /gmail/threads/<id>/key-info` | Key facts of an important or business conversation |
| `POST /gmail/threads/<id>/draft`, `POST /gmail/threads/<id>/reply` | Write a reply, send a reply |
| `POST /gmail/compose/draft`, `POST /gmail/send` | Write a new email, send it |
| `GET /ai/providers` | AI services, the chosen one, sorting on or off, inbox view, voice available |
| `PUT /ai/preference`, `PUT /ai/sorting`, `PUT /ai/inbox-view` | Save the AI service, the sorting switch, the inbox view |
| `GET/POST /ai/categories`, `PUT/DELETE /ai/categories/<slug>`, `PUT /ai/categories/defaults/<slug>` | Categories |
| `POST /ai/voice/session`, `POST /ai/voice/finish` | Start and finish a voice recording |

## How it works

- **Sorting.** The app sends up to 20 conversation IDs. The server reads each email's sender,
  subject and the first 1,000 characters, sends them to the AI in one request and streams
  back one answer per email. Answers are saved in PostgreSQL (`thread_labels`), so an email
  is sorted once, and again only when a newer message arrives. One sorting request runs per
  user at a time, and only two AI requests run at once on the server.
- **Cache.** Email lists are kept in Redis for 5 minutes, encrypted. Counters and locks
  (sorting lock, voice time per day) also live in Redis. Without Redis the server still works,
  but the list is not cached and voice is refused.
- **AI services.** Each service sits behind one interface in `src/services/llms`, so a new
  service is one new file in `providers/`. A user picks the service in Settings.
- **Privacy.** Sorting is off for each user until they turn it on, because it sends email text
  to the AI service. Drafts send the conversation only when the user asks for a draft. The
  server asks Google only for reading and sending mail (`gmail.readonly`, `gmail.send`).
- **Safety.** Google tokens are stored encrypted. The session cookie is `HttpOnly` and
  `SameSite=Lax`, and lasts 7 days. Email HTML is cleaned with `nh3` before it is shown.

## Code

| Folder | Contents |
|---|---|
| `main.py` | Starts the app |
| `src/app.py`, `src/config.py`, `src/extension.py` | App set-up, settings, database and migrations |
| `src/routes` | The API routes (`auth`, `gmail`, `ai`, `categories`, `health`) |
| `src/services` | The work: Gmail, Google sign-in, labels, categories, inbox view, recipients, voice |
| `src/services/llms` | The AI: provider interface, classifier, key information, email and reply writers |
| `src/services/database` | PostgreSQL models, Redis helpers |
| `src/libs` | Encryption, HTML cleaning, mobile sign-in code, response helpers |
| `src/migrations` | Database migrations (Flask-Alembic) |

Tables: `users`, `google_accounts`, `thread_labels`, `custom_categories`, `disabled_categories`.

## Migrations

Run all migrations:

```powershell
docker exec email-writer-api-1 flask --app main db upgrade
```

`./src` is read-only inside the container, so a new migration is made from a writable copy and then copied out:

```powershell
docker exec email-writer-api-1 sh -c "rm -rf /tmp/gen && mkdir /tmp/gen && cp -r /app/main.py /app/src /tmp/gen/ && cd /tmp/gen && flask --app main db revision 'describe the change'"
docker cp email-writer-api-1:/tmp/gen/src/migrations/. "E:\path\to\email_sender\server\src\migrations"
docker exec email-writer-api-1 rm -rf /tmp/gen
```

Read the new file before you apply it: autogenerate can miss things. Other useful commands:
`flask --app main db current`, `db check` (do the models differ from the database?), `db downgrade -1`.

## Voice typing

Users can speak instead of typing. The app sends the audio straight to OpenAI
(`gpt-live-transcribe`); this server only hands out a key that works for 60 seconds.

- It needs `OPENAI_API_KEY` and Redis. Without either, voice is hidden or refused.
- Each recording is at most `VOICE_MAX_SECONDS`, and each user gets
  `VOICE_DAILY_SECONDS` a day (UTC).
- These limits hold for the app as written. A signed-in user who takes the short-lived
  key could use it for other things, so set a monthly spending limit for the project
  that owns the key in your OpenAI account.
- Browsers only give a page the microphone on `localhost` or over HTTPS.
