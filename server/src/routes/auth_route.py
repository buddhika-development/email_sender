import logging
import secrets
from datetime import timezone
from urllib.parse import urlencode

from flask import Blueprint, redirect, request, session
from sqlalchemy import select

from src.config import config
from src.extension import db_session
from src.libs import mobile_auth
from src.libs.crypto import encrypt
from src.libs.response.response_types import SUCCESS
from src.services.database import redis as inbox_cache
from src.services.database.models import GoogleAccount, User
from src.services.google import oauth

logger = logging.getLogger(__name__)

auth_bp = Blueprint('auth', __name__)


def _login_failed(reason: str, app_uri: str | None = None):
    """Back to the web sign-in page, or to the mobile app that asked."""
    target = app_uri or f"{config.FRONTEND_URL}/login"
    return redirect(f"{target}?{urlencode({'error': reason})}")


def _user_data(user: User) -> dict:
    return {"email": user.email, "name": user.name, "picture": user.picture}


@auth_bp.route('/google/login', methods=['GET'])
def google_login_route():
    # a sign-in started earlier in this browser must not change where this one ends
    session.pop('mobile', None)

    mobile = None
    if request.args.get('client') == 'mobile':
        app_uri = request.args.get('redirect_uri', '')
        challenge = request.args.get('code_challenge', '')
        if not mobile_auth.is_allowed_redirect(app_uri):
            logger.warning(f"Mobile sign-in refused. To allow it, add {app_uri!r} to MOBILE_REDIRECT_URIS.")
            return {"status": "error", "message": "This app address is not allowed. See the server log."}, 400
        if not mobile_auth.is_challenge(challenge):
            return {"status": "error", "message": "The sign-in request is not valid."}, 400
        mobile = {"redirect_uri": app_uri, "challenge": challenge}

    if not oauth.is_configured():
        logger.error("Google sign-in is not configured. Check the Google, SECRET_KEY and encryption settings.")
        return _login_failed("not_configured", mobile and mobile["redirect_uri"])

    if mobile:
        url, state, code_verifier = oauth.build_authorization_url(config.MOBILE_GOOGLE_REDIRECT_URI)
        session['mobile'] = mobile
    else:
        url, state, code_verifier = oauth.build_authorization_url()
    session['oauth_state'] = state
    session['oauth_code_verifier'] = code_verifier
    return redirect(url)


@auth_bp.route('/google/callback', methods=['GET'])
def google_callback_route():
    # pop: each state can be used only once
    expected_state = session.pop('oauth_state', None)
    code_verifier = session.pop('oauth_code_verifier', None)
    state = request.args.get('state', '')
    mobile = session.pop('mobile', None)
    app_uri = mobile and mobile["redirect_uri"]

    if not expected_state or not secrets.compare_digest(state.encode(), expected_state.encode()):
        return _login_failed("invalid_state", app_uri)

    if request.args.get('error'):
        return _login_failed("access_denied", app_uri)

    code = request.args.get('code')
    if not code:
        return _login_failed("failed", app_uri)

    try:
        if mobile:
            credentials, profile = oauth.exchange_code(code, code_verifier, config.MOBILE_GOOGLE_REDIRECT_URI)
        else:
            credentials, profile = oauth.exchange_code(code, code_verifier)

        granted = set(credentials.granted_scopes or [])
        if not set(oauth.GMAIL_SCOPES) <= granted:
            return _login_failed("missing_permissions", app_uri)

        user = _save_user(profile, credentials, granted)
        inbox_cache.clear_thread_lists(user.id)
    except Exception:
        db_session.rollback()
        logger.exception("Google sign-in failed")
        return _login_failed("failed", app_uri)

    if mobile:
        # the phone's browser is not signed in; only the app gets the code
        session.clear()
        query = urlencode({"code": mobile_auth.make_code(user.id, mobile["challenge"])})
        return redirect(f"{app_uri}?{query}")

    session.clear()
    session.permanent = True
    session['user_id'] = user.id
    return redirect(f"{config.FRONTEND_URL}/inbox")


def _save_user(profile: dict, credentials, granted: set[str]) -> User:
    user = db_session.scalar(select(User).where(User.google_sub == profile['sub']))
    if user is None:
        user = User(google_sub=profile['sub'])
        db_session.add(user)

    user.email = profile['email']
    user.name = profile.get('name')
    user.picture = profile.get('picture')

    account = user.google_account or GoogleAccount()
    user.google_account = account
    account.access_token_encrypted = encrypt(credentials.token)
    # keep the old refresh token if Google did not send a new one
    if credentials.refresh_token:
        account.refresh_token_encrypted = encrypt(credentials.refresh_token)
    # google-auth gives the expiry as UTC without a timezone
    account.expires_at = credentials.expiry.replace(tzinfo=timezone.utc) if credentials.expiry else None
    account.scopes = " ".join(sorted(granted))

    db_session.commit()
    return user


@auth_bp.route('/mobile/token', methods=['POST'])
def mobile_token_route():
    """The app swaps its one-time code for the token it sends with every request."""
    payload = request.get_json(silent=True)
    payload = payload if isinstance(payload, dict) else {}
    code, verifier = payload.get('code'), payload.get('code_verifier')

    user_id = None
    if config.SECRET_KEY and isinstance(code, str) and isinstance(verifier, str):
        user_id = mobile_auth.read_code(code, verifier)
    user = db_session.get(User, user_id) if user_id else None
    if user is None:
        return {"status": "error", "message": "The sign-in expired. Please try again."}, 401

    response, status = SUCCESS("Signed in", [{"token": mobile_auth.make_token(user.id), "user": _user_data(user)}])
    response.headers["Cache-Control"] = "no-store"
    return response, status


@auth_bp.route('/me', methods=['GET'])
def current_user_route():
    user_id = mobile_auth.current_user_id()
    user = db_session.get(User, user_id) if user_id else None

    if user is None:
        return {"status": "error", "message": "Not signed in"}, 401

    return SUCCESS("Signed in", [_user_data(user)])


@auth_bp.route('/logout', methods=['POST'])
def logout_route():
    user_id = session.get('user_id')
    if user_id:
        inbox_cache.clear_thread_lists(user_id)
    session.clear()
    return SUCCESS("Signed out", [])
