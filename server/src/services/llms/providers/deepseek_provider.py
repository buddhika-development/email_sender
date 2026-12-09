from langchain_deepseek import ChatDeepSeek

from src.config import config
from src.services.llms.base import LLMProvider


class DeepSeekProvider(LLMProvider):
    id = "deepseek"
    label = "DeepSeek"
    api_key_setting = "DEEPSEEK_API_KEY"

    def is_configured(self) -> bool:
        return bool(config.DEEPSEEK_API_KEY and config.DEEPSEEK_WRITER_MODEL)

    def chat_model(self, precise: bool = False) -> ChatDeepSeek:
        return ChatDeepSeek(
            api_key=config.DEEPSEEK_API_KEY,
            model=config.DEEPSEEK_WRITER_MODEL,
            temperature=0.0 if precise else 1.0,
            streaming=True,
            # thinking is on by default; it is slow and not needed to write emails
            extra_body={"thinking": {"type": "disabled"}},
        )

    def error_message(self, error: Exception) -> str:
        if getattr(error, "status_code", None) == 402:
            return "The DeepSeek account has no balance left. Add credit and try again."
        return super().error_message(error)
