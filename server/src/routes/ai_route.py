"""The user's AI settings: which service to use, and whether it may sort the inbox."""
from flask import Blueprint, request

from src.extension import db_session
from src.libs.mobile_auth import current_user_id
from src.libs.response.response_types import SUCCESS
from src.services.database.models import User
from src.services.llms import registry

ai_bp = Blueprint('ai', __name__)


def _error(message: str, status: int):
    return {"status": "error", "message": message}, status


def _current_user() -> User | None:
    user_id = current_user_id()
    return db_session.get(User, user_id) if user_id else None


def _providers_data(user: User) -> dict:
    return {
        "providers": [{"id": p.id, "label": p.label} for p in registry.available_providers()],
        # may be missing from the list above, if it is no longer set up
        "selected": registry.selected_id(user.ai_provider),
        "sorting_enabled": user.ai_sorting_enabled,
    }


@ai_bp.after_request
def do_not_cache(response):
    response.headers.setdefault("Cache-Control", "no-store")
    return response


@ai_bp.route('/providers', methods=['GET'])
def list_providers_route():
    user = _current_user()
    if user is None:
        return _error("Please sign in again.", 401)
    return SUCCESS("AI services loaded", [_providers_data(user)])


@ai_bp.route('/preference', methods=['PUT'])
def save_preference_route():
    user = _current_user()
    if user is None:
        return _error("Please sign in again.", 401)

    # only real JSON requests are accepted, which other websites cannot send with the user's cookie
    payload = request.get_json(silent=True)
    provider_id = payload.get('provider') if isinstance(payload, dict) else None
    if not isinstance(provider_id, str) or registry.get_provider(provider_id) is None:
        return _error("This AI service is not available.", 400)

    user.ai_provider = provider_id
    db_session.commit()
    return SUCCESS("AI service saved", [_providers_data(user)])


@ai_bp.route('/sorting', methods=['PUT'])
def save_sorting_route():
    """Turns sorting of the inbox on or off. While it is on, email text goes to the AI service."""
    user = _current_user()
    if user is None:
        return _error("Please sign in again.", 401)

    payload = request.get_json(silent=True)
    enabled = payload.get('enabled') if isinstance(payload, dict) else None
    if not isinstance(enabled, bool):
        return _error("Say whether sorting is on or off.", 400)

    if enabled:
        provider = registry.get_provider(registry.selected_id(user.ai_provider))
        if provider is None:
            return _error("Choose an available AI service first.", 400)
        # saved, so a later change of the server's default cannot send mail somewhere else
        user.ai_provider = provider.id

    user.ai_sorting_enabled = enabled
    db_session.commit()
    return SUCCESS("Setting saved", [_providers_data(user)])
