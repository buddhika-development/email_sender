from langchain_openai import ChatOpenAI

from src.config import config
from src.services.llms.base import LLMProvider


class OpenAIProvider(LLMProvider):
    id = "openai"
    label = "OpenAI"
    api_key_setting = "OPENAI_API_KEY"

    def is_configured(self) -> bool:
        return bool(config.OPENAI_API_KEY and config.OPENAI_WRITER_MODEL)

    def chat_model(self, precise: bool = False) -> ChatOpenAI:
        return ChatOpenAI(
            api_key=config.OPENAI_API_KEY,
            model=config.OPENAI_WRITER_MODEL,
            streaming=True,
        )

    def error_message(self, error: Exception) -> str:
        # OpenAI reports an empty balance as a rate limit with its own code
        if getattr(error, "code", None) == "insufficient_quota":
            return "The OpenAI account has no balance left. Add credit and try again."
        status = getattr(error, "status_code", None)
        if status == 429:
            return "OpenAI's rate limit was reached. Wait a moment and try again."
        if status == 404:
            return "OpenAI does not offer this model to your account. Check OPENAI_WRITER_MODEL on the server."
        return super().error_message(error)
