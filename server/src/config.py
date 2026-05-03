from dotenv import load_dotenv
import os

load_dotenv(verbose=True)

class Config:
   DATABASE_URL = os.getenv("DATABASE_URL")

   # mistral configurations
   MISTRAL_API_KEY = os.getenv("MISTRAL_API_KEY")
   MISTRAL_WRITER_MODEL= os.getenv("MISTRAL_WRITER_MODEL")

config = Config()