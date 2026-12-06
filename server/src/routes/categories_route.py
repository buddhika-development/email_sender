"""The user's email categories: the built-in ones they can switch off, and their own."""
from flask import Blueprint, request

from src.extension import db_session
from src.libs.mobile_auth import current_user_id
from src.libs.response.response_types import SUCCESS
from src.services import categories
from src.services.categories import CategoryError

categories_bp = Blueprint('categories', __name__)


def _error(message: str, status: int):
    return {"status": "error", "message": message}, status


def _json_body() -> dict | None:
    # only real JSON requests are accepted, which other websites cannot send with the user's cookie
    payload = request.get_json(silent=True)
    return payload if isinstance(payload, dict) else None


@categories_bp.before_request
def require_user():
    if not current_user_id():
        return _error("Please sign in again.", 401)


@categories_bp.after_request
def do_not_cache(response):
    response.headers.setdefault("Cache-Control", "no-store")
    return response


@categories_bp.errorhandler(CategoryError)
def category_error_handler(error: CategoryError):
    db_session.rollback()
    return _error(str(error), error.status)


@categories_bp.route('/categories', methods=['GET'])
def list_categories_route():
    return SUCCESS("Categories loaded", [categories.overview(current_user_id())])


@categories_bp.route('/categories/defaults/<slug>', methods=['PUT'])
def switch_built_in_route(slug: str):
    """Switches a built-in category on or off."""
    payload = _json_body()
    enabled = payload.get('enabled') if payload else None
    if not isinstance(enabled, bool):
        return _error("Say whether the category is on or off.", 400)
    cleared = categories.set_built_in(current_user_id(), slug, enabled)
    return SUCCESS("Category saved", [{"cleared": cleared, **categories.overview(current_user_id())}])


@categories_bp.route('/categories', methods=['POST'])
def create_category_route():
    payload = _json_body()
    if payload is None:
        return _error("Send a JSON request.", 400)
    created = categories.create(
        current_user_id(), payload.get('name'), payload.get('slug'), payload.get('criteria')
    )
    response, _ = SUCCESS("Category created", [{"category": created}])
    return response, 201


@categories_bp.route('/categories/<slug>', methods=['PUT'])
def update_category_route(slug: str):
    """Changes a category of the user's own. Only the fields that are sent change."""
    payload = _json_body()
    if payload is None:
        return _error("Send a JSON request.", 400)
    changes = {key: payload[key] for key in ('name', 'criteria', 'enabled') if key in payload}
    if not changes:
        return _error("Nothing to change.", 400)
    category, cleared = categories.update(current_user_id(), slug, changes)
    return SUCCESS("Category saved", [{"category": category, "cleared": cleared}])


@categories_bp.route('/categories/<slug>', methods=['DELETE'])
def delete_category_route(slug: str):
    cleared = categories.delete_own(current_user_id(), slug)
    return SUCCESS("Category removed", [{"cleared": cleared}])
