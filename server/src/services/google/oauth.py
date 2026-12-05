"""Talks to Google for sign-in. Nothing here touches Flask or the database."""
import os

from google.auth.transport.requests import Request
from google.oauth2 import id_token
from google_auth_oauthlib.flow import Flow

from src.config import config

# Google lets users untick permissions. Without this, the library raises as soon as
# the granted scopes differ from the requested ones; we check them ourselves instead.
os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")

GMAIL_SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.send",
]

SCOPES = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
    *GMAIL_SCOPES,
]


def is_configured() -> bool:
    return all([
        config.GOOGLE_CLIENT_ID,
        config.GOOGLE_CLIENT_SECRET,
        config.SECRET_KEY,
        config.TOKEN_ENCRYPTION_KEY,
    ])


def _flow(redirect_uri: str | None = None, **kwargs) -> Flow:
    client_config = {
        "web": {
            "client_id": config.GOOGLE_CLIENT_ID,
            "client_secret": config.GOOGLE_CLIENT_SECRET,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
        }
    }
    return Flow.from_client_config(
        client_config, scopes=SCOPES, redirect_uri=redirect_uri or config.GOOGLE_REDIRECT_URI, **kwargs
    )


def build_authorization_url(redirect_uri: str | None = None) -> tuple[str, str, str]:
    """Returns the Google URL, plus the state and PKCE verifier to remember for the callback."""
    flow = _flow(redirect_uri)
    url, state = flow.authorization_url(
        access_type="offline",  # ask for a refresh token
        prompt="consent",  # Google only sends the refresh token again when consent is shown
        include_granted_scopes="true",
    )
    return url, state, flow.code_verifier


def exchange_code(code: str, code_verifier: str, redirect_uri: str | None = None):
    """Swaps the one-time code for tokens and returns (credentials, verified profile)."""
    flow = _flow(redirect_uri, code_verifier=code_verifier)
    flow.fetch_token(code=code)
    credentials = flow.credentials

    profile = id_token.verify_oauth2_token(
        credentials.id_token,
        Request(),
        config.GOOGLE_CLIENT_ID,
        clock_skew_in_seconds=10,
    )
    return credentials, profile
