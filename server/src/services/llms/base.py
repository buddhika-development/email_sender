"""What every AI provider must offer, so the rest of the app does not care which one is used."""
import logging
from abc import ABC, abstractmethod
from typing import Iterator

from langchain_core.language_models import BaseChatModel

logger = logging.getLogger(__name__)


class LLMError(Exception):
    """The provider failed. The message is safe to show to the user."""


class LLMProvider(ABC):
    # used in settings and the API
    id: str
    # shown to the user
    label: str
    # the setting that holds the API key, named in error messages
    api_key_setting: str

    @abstractmethod
    def is_configured(self) -> bool:
        """True when the server has everything needed to use this provider."""

    @abstractmethod
    def chat_model(self, precise: bool = False) -> BaseChatModel:
        """A new connection to the model. precise: for sorting and extracting facts, not for writing."""

    def error_message(self, error: Exception) -> str:
        """Override this to explain errors that only this provider has."""
        if getattr(error, "status_code", None) == 401:
            return f"{self.label} rejected the API key. Check {self.api_key_setting} on the server."
        return "The AI could not finish. Try again."

    def stream(self, prompt: list, precise: bool = False) -> Iterator[str]:
        """Yields the answer piece by piece. Raises LLMError if it cannot."""
        try:
            for chunk in self.chat_model(precise).stream(prompt):
                text = str(chunk.text)
                if text:
                    yield text
        except Exception as error:
            logger.exception(f"{self.label} could not finish the answer")
            raise LLMError(self.error_message(error)) from error
