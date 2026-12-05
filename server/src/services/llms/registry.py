"""The AI providers the app knows. To add one, write its class and list it here."""
from src.config import config
from src.services.llms.base import LLMProvider
from src.services.llms.providers.deepseek_provider import DeepSeekProvider
from src.services.llms.providers.openai_provider import OpenAIProvider

PROVIDERS: dict[str, LLMProvider] = {
    provider.id: provider for provider in (DeepSeekProvider(), OpenAIProvider())
}


def get_provider(provider_id: str) -> LLMProvider | None:
    """The provider with this id, or None if it is unknown or not set up."""
    provider = PROVIDERS.get(provider_id)
    return provider if provider and provider.is_configured() else None


def available_providers() -> list[LLMProvider]:
    """The providers a user can choose."""
    return [provider for provider in PROVIDERS.values() if provider.is_configured()]


def selected_id(user_choice: str | None) -> str:
    """The user's own choice, or the server's default if they have not made one.

    A choice that is no longer available is kept: switching on its own would send
    private mail to a company the user did not pick.
    """
    return user_choice or config.DEFAULT_LLM_PROVIDER
