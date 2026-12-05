"""The AI providers the app knows. To add one, write its class and list it here."""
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
