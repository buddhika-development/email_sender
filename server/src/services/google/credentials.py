"""Turns the stored tokens of a user back into Google credentials."""
from datetime import timezone

from cryptography.fernet import InvalidToken
from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials

from src.config import config
from src.extension import db_session
from src.libs.crypto import decrypt, encrypt
from src.services.database.models import GoogleAccount


class ReauthRequired(Exception):
    """The stored tokens cannot be used any more; the user has to sign in again."""


def load_credentials(account: GoogleAccount) -> Credentials:
    """Returns usable credentials, refreshing and saving the access token if it expired."""
    try:
        access_token = decrypt(account.access_token_encrypted)
        refresh_token = (
            decrypt(account.refresh_token_encrypted) if account.refresh_token_encrypted else None
        )
    except InvalidToken as error:
        raise ReauthRequired("Stored tokens cannot be decrypted.") from error

    # google-auth expects the expiry as UTC without a timezone
    expiry = account.expires_at
    if expiry is not None:
        expiry = expiry.astimezone(timezone.utc).replace(tzinfo=None)

    credentials = Credentials(
        token=access_token,
        refresh_token=refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=config.GOOGLE_CLIENT_ID,
        client_secret=config.GOOGLE_CLIENT_SECRET,
        expiry=expiry,
    )

    if credentials.expired:
        if not refresh_token:
            raise ReauthRequired("No refresh token is stored.")
        try:
            credentials.refresh(Request())
        except RefreshError as error:
            # revoked, or older than 7 days while the Google app is in Testing
            raise ReauthRequired("Google refused to refresh the token.") from error

        account.access_token_encrypted = encrypt(credentials.token)
        account.expires_at = credentials.expiry.replace(tzinfo=timezone.utc)
        db_session.commit()

    return credentials
