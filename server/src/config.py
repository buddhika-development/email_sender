from dotenv import load_dotenv
import os

load_dotenv(verbose=True)

class Config:
   DATABASE_URL = os.getenv("DATABASE_URL")
   REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

   # the AI service used until a user chooses one: deepseek or openai
   DEFAULT_LLM_PROVIDER = os.getenv("DEFAULT_LLM_PROVIDER") or "deepseek"

   # OpenAI configurations. Without a key and a model, OpenAI is not offered.
   OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
   OPENAI_WRITER_MODEL = os.getenv("OPENAI_WRITER_MODEL")

   # voice typing, which also needs OPENAI_API_KEY
   OPENAI_TRANSCRIBE_MODEL = os.getenv("OPENAI_TRANSCRIBE_MODEL") or "gpt-live-transcribe"
   # how long one recording may be, and how much a user may record in a day
   VOICE_MAX_SECONDS = int(os.getenv("VOICE_MAX_SECONDS") or 120)
   VOICE_DAILY_SECONDS = int(os.getenv("VOICE_DAILY_SECONDS") or 1800)

   # DeepSeek configurations
   DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY")
   DEEPSEEK_WRITER_MODEL = os.getenv("DEEPSEEK_WRITER_MODEL", "deepseek-flash")

   # Google sign-in
   GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
   GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
   GOOGLE_REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI", "http://localhost:3000/api/auth/google/callback")
   FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")

   # signs the session cookie
   SECRET_KEY = os.getenv("SECRET_KEY")
   # encrypts Google tokens in the database (a Fernet key)
   TOKEN_ENCRYPTION_KEY = os.getenv("TOKEN_ENCRYPTION_KEY")
   # the mobile app. Google must be able to send the phone's browser back to this server,
   # so on a real phone this is a public HTTPS address
   MOBILE_GOOGLE_REDIRECT_URI = os.getenv("MOBILE_GOOGLE_REDIRECT_URI") or GOOGLE_REDIRECT_URI
   # app addresses that may receive a sign-in, separated by commas
   MOBILE_REDIRECT_URIS = [
      uri.strip() for uri in os.getenv("MOBILE_REDIRECT_URIS", "emailsender://auth").split(",") if uri.strip()
   ]
   # set to true when the app is served over HTTPS
   SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"

config = Config()
