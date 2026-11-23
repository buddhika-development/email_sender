from langchain_mistralai import ChatMistralAI
from six import reraise

from src.libs.availability_check import _availability
from src.config import config
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class MistralService:
    def __init__(self):
        self.structured_writer_model = self.connect_structured_chat_model(config.MISTRAL_WRITER_MODEL)
        self.streaming_writer_model = self.connect_streaming_chat_model(config.MISTRAL_WRITER_MODEL)

    def connect_structured_chat_model(self, model_name: str):
        try:
            api_key = config.MISTRAL_API_KEY
            if _availability(model_name) or _availability(api_key):
                raise ValueError("Required field|s are missing in mistral configuration.")

            return ChatMistralAI(
                api_key= api_key,
                model = model_name,
                temperature= 1.0
            )
        except Exception as e:
            logger.error(f"Something went wrong in the mistral connection. : {e}")
            raise

    def connect_streaming_chat_model(self, model_name: str):
        try:
            api_key = config.MISTRAL_API_KEY
            if _availability(model_name) or _availability(api_key):
                logger.error("Mistral configuration failed. Missing model or API key.")
                raise ValueError("Required field|s are missing in mistral configuration.")

            return ChatMistralAI(
                api_key= api_key,
                model = model_name,
                temperature= 1.0,
                streaming = True
            )
        except Exception as e:
            logger.error(f"Something went wrong in the mistral connection. : {e}")
            raise

    def get_writer_structure_model(self):
        return self.structured_writer_model

    def get_writer_streaming_model(self):
        return  self.streaming_writer_model