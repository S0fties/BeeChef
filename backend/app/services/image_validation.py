"""Helpers for checking uploaded images by their content."""


def sniff_image_type(data: bytes) -> str | None:
    """Return the real media type from the file signature, or None if unsupported.

    The Content-Type header comes from the client and can be anything, so the
    first bytes of the file decide what it actually is.
    """
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None
