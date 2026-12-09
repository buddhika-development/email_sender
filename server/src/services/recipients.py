"""Checks addresses and names before they are used to send or search mail."""
import re
import unicodedata

# deliberately narrow: no characters that could change what a mail header means
ADDRESS = re.compile(
    r"[A-Za-z0-9_%+'-]+(?:\.[A-Za-z0-9_%+'-]+)*"
    r"@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}"
)
MAX_ADDRESS = 254
MAX_NAME = 60

# how addresses sound when they are read out
SPOKEN = {"at": "@", "dot": ".", "underscore": "_", "dash": "-", "hyphen": "-", "plus": "+"}


def is_address(value) -> bool:
    return isinstance(value, str) and len(value) <= MAX_ADDRESS and ADDRESS.fullmatch(value) is not None


def origin(address: str, request_text: str) -> str | None:
    """How an address appears in the user's request: "typed", "spoken", or None if it does not.

    An AI proposes the recipients, so this stops it from making one up.
    """
    if _contains(request_text, address):
        return "typed"
    joined = re.sub(
        r"\s+(" + "|".join(SPOKEN) + r")\s+",
        lambda match: SPOKEN[match[1].lower()],
        request_text,
        flags=re.IGNORECASE,
    )
    return "spoken" if _contains(joined, address) else None


def _contains(text: str, address: str) -> bool:
    # a whole address only, not the end or start of a longer one
    pattern = r"(?<![\w.%+'-])" + re.escape(address) + r"(?![\w-])(?!\.\w)"
    return re.search(pattern, text, re.IGNORECASE) is not None


def clean_name(value: str) -> str | None:
    """A person's name that is safe to put in a Gmail search, or None."""
    name = " ".join(value.split())
    if not 1 < len(name) <= MAX_NAME or not name[0].isalpha():
        return None
    # marks are the vowel signs of scripts such as Sinhala and Tamil
    if not all(c.isalpha() or unicodedata.category(c).startswith("M") or c in " .'-" for c in name):
        return None
    return name
