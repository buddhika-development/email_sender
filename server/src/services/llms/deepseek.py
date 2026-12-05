import logging

from langchain_deepseek import ChatDeepSeek

from src.config import config

logger = logging.getLogger(__name__)


class DeepSeekService:
    def get_writer_structure_model(self) -> ChatDeepSeek:
        return self._connect(streaming=False)

    def get_writer_streaming_model(self) -> ChatDeepSeek:
        return self._connect(streaming=True)

    def _connect(self, streaming: bool) -> ChatDeepSeek:
        if not config.DEEPSEEK_API_KEY or not config.DEEPSEEK_WRITER_MODEL:
            logger.error("DeepSeek configuration failed. Missing model or API key.")
            raise ValueError("DEEPSEEK_API_KEY or DEEPSEEK_WRITER_MODEL is not set.")

        return ChatDeepSeek(
            api_key=config.DEEPSEEK_API_KEY,
            model=config.DEEPSEEK_WRITER_MODEL,
            temperature=1.0,
            streaming=streaming,
            # thinking is on by default; it is slow and not needed to write emails
            extra_body={"thinking": {"type": "disabled"}},
        )
