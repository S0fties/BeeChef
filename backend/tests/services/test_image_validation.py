"""Unit tests for sniff_image_type: uploads are judged by their bytes, not their header.

Receipt, meal-post, recipe-cover and profile photos accept JPEG, PNG and WebP only
(Requirements Specification 5.2).
"""

import pytest

from app.services.image_validation import sniff_image_type

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 16
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
WEBP = b"RIFF" + b"\x24\x00\x00\x00" + b"WEBP" + b"VP8 " + b"\x00" * 8


@pytest.mark.parametrize(
    ("data", "expected"),
    [(JPEG, "image/jpeg"), (PNG, "image/png"), (WEBP, "image/webp")],
)
def test_supported_images_are_recognised_by_their_signature(data, expected):
    assert sniff_image_type(data) == expected


@pytest.mark.parametrize(
    "data",
    [
        b"GIF89a" + b"\x00" * 16,  # GIF is not an allowed type
        b"%PDF-1.7\n" + b"\x00" * 16,
        b"<svg xmlns='http://www.w3.org/2000/svg'></svg>",  # SVG can carry scripts
        b"RIFF\x24\x00\x00\x00WAVEfmt ",  # RIFF, but audio rather than WebP
        b"plain text pretending to be a photo",
    ],
)
def test_other_files_are_rejected(data):
    assert sniff_image_type(data) is None


@pytest.mark.parametrize("data", [b"", b"\xff", b"\x89PNG", b"RIFF"])
def test_empty_or_truncated_files_are_rejected(data):
    assert sniff_image_type(data) is None
