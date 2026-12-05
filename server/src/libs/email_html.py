"""Cleans the HTML of an email before it is sent to the web or mobile app.

Anyone can send an email, so only what is listed here survives. Scripts, forms,
frames, <meta> redirects, <base>, event handlers and javascript: or data: links
are all removed. The viewers lock the page down too; this is the first layer.
"""
import nh3

# formatting that emails use to lay themselves out
_TAGS = nh3.ALLOWED_TAGS | {"address", "big", "font", "main", "section", "style", "tfoot"}
# removed together with what is inside them; other unknown tags keep their text
_DROPPED = {
    "iframe", "math", "noembed", "noframes", "noscript", "object", "script", "select",
    "svg", "template", "textarea", "title",
}
_ATTRIBUTES = {
    "*": {
        "align", "bgcolor", "border", "class", "dir", "height", "id", "lang", "role", "style",
        "title", "valign", "width",
    },
    "a": {"href", "name"},
    "font": {"color", "face", "size"},
    "hr": {"color", "size"},
    "img": {"alt", "src"},
    "ol": {"start", "type"},
    "table": {"cellpadding", "cellspacing"},
    "td": {"colspan", "nowrap", "rowspan"},
    "th": {"colspan", "nowrap", "rowspan", "scope"},
}
_LINKS = ("http://", "https://", "mailto:")
# cid: points at a picture attached to the email
_PICTURES = ("http://", "https://", "cid:", "data:image/")


def _check_address(tag: str, attribute: str, value: str) -> str | None:
    """Keeps a web address only if it is a kind that is safe in that place."""
    if attribute not in ("href", "src"):
        return value
    allowed = _PICTURES if tag == "img" else _LINKS
    return value if value.strip().lower().startswith(allowed) else None


def clean_email_html(html: str) -> str:
    return nh3.clean(
        html,
        tags=_TAGS,
        clean_content_tags=_DROPPED,
        attributes=_ATTRIBUTES,
        attribute_filter=_check_address,
        url_schemes={"http", "https", "mailto", "cid", "data"},
    )
