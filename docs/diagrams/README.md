# Workflow diagrams

`email-sender-workflows.drawio` holds every diagram of the app as it is built now, one page per workflow.
Open it in [draw.io](https://app.diagrams.net) or the draw.io extension for VS Code, and use the page tabs at the bottom.

| Page | Shows |
|---|---|
| 1 Architecture | Web app, mobile app, API server, PostgreSQL, Redis, Google, AI services, OpenAI voice |
| 2 Sign in (web) | Google sign-in with a session cookie |
| 3 Sign in (mobile) | Google sign-in with a one-time code and PKCE, then a bearer token |
| 4 Load inbox | Refresh, Redis cache, Gmail, saved labels |
| 5 AI sorting | Streamed labels, the lock and the AI slots |
| 6 Key information | Facts of an important or business conversation |
| 7 AI reply | Draft with AI, then send |
| 8 AI new email | Subject, recipients, body, then send |
| 9 Voice typing | Short-lived key, direct audio to OpenAI, unused time given back |
| 10 Stored data | Tables and Redis keys |

The diagrams follow the code in `server/src`. When a route changes, change its page too.
