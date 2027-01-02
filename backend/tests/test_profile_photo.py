import asyncio
from io import BytesIO

import pytest
from fastapi import HTTPException, Request
from PIL import Image
from profile_photo import MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, read_photo


def upload(media, *chunks):
    parts = iter(chunks)

    async def receive():
        body = next(parts, b"")
        return {"type": "http.request", "body": body, "more_body": bool(body)}

    headers = [(b"content-type", media.encode())]
    return asyncio.run(read_photo(Request({"type": "http", "headers": headers}, receive)))


def encode(fmt, size=(20, 10), **kwargs):
    output = BytesIO()
    Image.new("RGB", size, "red").save(output, fmt, **kwargs)
    return output.getvalue()


@pytest.mark.parametrize(
    "media, body, status",
    [
        ("text/plain", b"bad", 415),
        ("image/jpeg", encode("PNG"), 415),
        ("image/png", b"invalid", 422),
        ("image/png", encode("TIFF"), 422),
        ("image/jpeg", encode("TIFF"), 422),
        ("image/jpeg", b"", 422),
        ("image/jpeg", encode("JPEG")[:-10], 422),
    ],
)
def test_invalid_photo(media, body, status):
    with pytest.raises(HTTPException) as error:
        upload(media, body)
    assert error.value.status_code == status


def test_stream_limit():
    with pytest.raises(HTTPException) as error:
        upload("image/png", bytes(MAX_INPUT_BYTES), b"x")
    assert error.value.status_code == 413


def test_pixel_limit():
    with pytest.raises(HTTPException) as error:
        upload("image/png", encode("PNG", (4000, 3001)))
    assert error.value.status_code == 413


def test_animation():
    second = Image.new("RGB", (20, 10), "blue")
    with pytest.raises(HTTPException) as error:
        upload("image/png", encode("PNG", save_all=True, append_images=[second]))
    assert error.value.status_code == 422


def test_orient_before_resize_and_strip_metadata():
    exif = Image.Exif()
    exif[274] = 6
    exif[270] = "private description"
    source = encode("JPEG", (1200, 600), exif=exif, icc_profile=b"private profile")
    result = upload("image/jpeg", source)
    assert len(result) <= MAX_OUTPUT_BYTES
    assert b"private" not in result
    with Image.open(BytesIO(result)) as photo:
        photo.load()
        assert photo.format == "JPEG"
        assert photo.mode == "RGB"
        assert photo.size == (320, 640)
        assert not photo.getexif()
        assert "icc_profile" not in photo.info


def test_png_to_jpeg():
    result = upload("image/png", encode("PNG", (960, 480)))
    with Image.open(BytesIO(result)) as photo:
        assert photo.format == "JPEG"
        assert photo.size == (480, 240)
