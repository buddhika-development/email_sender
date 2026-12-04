from cryptography.fernet import Fernet

from src.config import config


def _fernet() -> Fernet:
    if not config.TOKEN_ENCRYPTION_KEY:
        raise ValueError("TOKEN_ENCRYPTION_KEY is not set.")
    return Fernet(config.TOKEN_ENCRYPTION_KEY)


def encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt(value: str) -> str:
    return _fernet().decrypt(value.encode()).decode()
