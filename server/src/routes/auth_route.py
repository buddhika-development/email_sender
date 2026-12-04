import logging
import secrets
from datetime import timezone

from flask import Blueprint, redirect, request, session
from sqlalchemy import select

from src.config import config
from src.extension import db_session
from src.libs.crypto import encrypt
from src.libs.response.response_types import SUCCESS
from src.services.database.models import GoogleAccount, User
from src.services.google import oauth

logger = logging.getLogger(__name__)

auth_bp = Blueprint('auth', __name__)


def _login_failed(reason: str):
    return redirect(f"{config.FRONTEND_URL}/login?error={reason}")


@auth_bp.route('/google/login', methods=['GET'])
def google_login_route():
    if not oauth.is_configured():
        logger.error("Google sign-in is not configured. Check the Google, SECRET_KEY and encryption settings.")
        return _login_failed("not_configured")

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

    if not expected_state or not secrets.compare_digest(state.encode(), expected_state.encode()):
        return _login_failed("invalid_state")

    if request.args.get('error'):
        return _login_failed("access_denied")

    code = request.args.get('code')
    if not code:
        return _login_failed("failed")

    try:
        credentials, profile = oauth.exchange_code(code, code_verifier)

        granted = set(credentials.granted_scopes or [])
        if not set(oauth.GMAIL_SCOPES) <= granted:
            return _login_failed("missing_permissions")

        user = _save_user(profile, credentials, granted)
    except Exception:
        db_session.rollback()
        logger.exception("Google sign-in failed")
        return _login_failed("failed")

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


@auth_bp.route('/me', methods=['GET'])
def current_user_route():
    user_id = session.get('user_id')
    user = db_session.get(User, user_id) if user_id else None

    if user is None:
        return {"status": "error", "message": "Not signed in"}, 401

    return SUCCESS("Signed in", [{"email": user.email, "name": user.name, "picture": user.picture}])


@auth_bp.route('/logout', methods=['POST'])
def logout_route():
    session.clear()
    return SUCCESS("Signed out", [])
