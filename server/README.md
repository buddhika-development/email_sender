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
