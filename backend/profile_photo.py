"""Normalize untrusted profile uploads into metadata-free JPEGs."""

from io import BytesIO

from fastapi import HTTPException, Request
from PIL import Image, ImageOps
from starlette.concurrency import run_in_threadpool

MAX_INPUT_BYTES = 2 * 1024 * 1024
MAX_PIXELS = 12_000_000
MAX_OUTPUT_BYTES = 256 * 1024
_FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG"}


async def read_photo(request: Request) -> bytes:
    media = request.headers.get("content-type", "").partition(";")[0].strip().lower()
    if media not in _FORMATS:
        raise HTTPException(415, "Expected a JPEG or PNG image")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_INPUT_BYTES:
            raise HTTPException(413, "Photo exceeds 2 MiB")
        body.extend(chunk)
    return await run_in_threadpool(_normalize, body, _FORMATS[media])


def _normalize(body: bytearray, expected: str) -> bytes:
    try:
        with Image.open(BytesIO(body), formats=("JPEG", "PNG")) as image:
            if image.format != expected:
                raise HTTPException(415, "Image does not match Content-Type")
            if image.width * image.height > MAX_PIXELS:
                raise HTTPException(413, "Photo exceeds pixel limit")
            if getattr(image, "is_animated", False) or "loop" in image.info:
                raise HTTPException(422, "Animated photos are not supported")
            ImageOps.exif_transpose(image, in_place=True)
            image.thumbnail((480, 640), Image.Resampling.LANCZOS)
            rgba = image.convert("RGBA")
            clean = Image.new("RGB", rgba.size, "white")
            clean.paste(rgba, mask=rgba.getchannel("A"))
    except Image.DecompressionBombError as exc:
        raise HTTPException(413, "Photo exceeds pixel limit") from exc
    except (OSError, ValueError, SyntaxError, TypeError, IndexError, OverflowError) as exc:
        raise HTTPException(422, "Invalid or damaged photo") from exc

    for quality in (85, 70):
        output = BytesIO()
        clean.save(output, "JPEG", quality=quality)
        if output.tell() <= MAX_OUTPUT_BYTES:
            return output.getvalue()
    raise HTTPException(413, "Normalized photo exceeds size limit")
