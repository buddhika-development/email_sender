from dotenv import load_dotenv
import os

load_dotenv(verbose=True)

class Config:
   DATABASE_URL = os.getenv("DATABASE_URL")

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
   # set to true when the app is served over HTTPS
   SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"

config = Config()
