"""Upload validation and thumbnail generation. Never trusts the client's file name, content type
or extension: the format is detected from the bytes and then fully decoded by Pillow."""

import hashlib
import io
import re
import unicodedata
import warnings
from dataclasses import dataclass
from typing import BinaryIO

from PIL import Image, ImageOps, UnidentifiedImageError

# format name (as reported by Pillow) -> content type we store and serve
# MPO is what Pillow calls many phone-camera JPEGs (JPEG with extra embedded images): still a normal JPEG file.
ALLOWED_FORMATS = {"JPEG": "image/jpeg", "MPO": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
_CHUNK = 1024 * 1024


class InvalidImage(Exception):
    """The upload is not an acceptable image. The message is safe to show to the user."""


class FileTooLarge(InvalidImage):
    pass


@dataclass(frozen=True)
class ProcessedImage:
    content_type: str
    width: int
    height: int
    sha256: str
    thumbnail: bytes


def read_limited(stream: BinaryIO, max_bytes: int) -> bytes:
    """Reads at most max_bytes; raises FileTooLarge as soon as the limit is exceeded (no full buffering)."""
    buffer = bytearray()
    while True:
        chunk = stream.read(_CHUNK)
        if not chunk:
            break
        buffer.extend(chunk)
        if len(buffer) > max_bytes:
            raise FileTooLarge(f"File is larger than {max_bytes // (1024 * 1024)} MB")
    return bytes(buffer)


def sniff_format(head: bytes) -> str | None:
    """Cheap magic-byte check before handing anything to the image decoder."""
    if head.startswith(b"\xff\xd8\xff"):
        return "JPEG"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "PNG"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "WEBP"
    return None


def sanitize_filename(name: str | None) -> str:
    """Keeps only a safe base name: no directories, no control characters, bounded length."""
    base = (name or "").replace("\\", "/").rsplit("/", 1)[-1]
    base = unicodedata.normalize("NFKC", base)
    base = re.sub(r"[\x00-\x1f\x7f]", "", base).strip().strip(".")
    if not base:
        return "photo"
    if len(base) > 200:
        stem, dot, ext = base.rpartition(".")
        base = (stem[: 195 - len(ext)] + dot + ext) if dot and len(ext) <= 8 else base[:200]
    return base


def process_image(data: bytes, max_pixels: int, thumbnail_size: int) -> ProcessedImage:
    if sniff_format(data[:16]) is None:
        raise InvalidImage("Unsupported file type. Use JPG, PNG or WEBP.")

    Image.MAX_IMAGE_PIXELS = max_pixels
    try:
        with warnings.catch_warnings():
            # Between 1x and 2x the pixel limit Pillow only warns; we treat that as an error too.
            warnings.simplefilter("error", Image.DecompressionBombWarning)

            with Image.open(io.BytesIO(data)) as probe:
                detected = probe.format
                if detected not in ALLOWED_FORMATS:
                    raise InvalidImage("Unsupported file type. Use JPG, PNG or WEBP.")
                probe.verify()  # structural check; invalidates the object

            with Image.open(io.BytesIO(data)) as image:
                image.load()  # full decode: catches truncated / corrupt files
                oriented = ImageOps.exif_transpose(image)  # thumbnail/dimensions follow the camera rotation
                width, height = oriented.size
                thumb = oriented.copy()
    except InvalidImage:
        raise
    except Image.DecompressionBombError as exc:
        raise InvalidImage("Image dimensions are too large") from exc
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombWarning) as exc:
        raise InvalidImage("This file is not a valid image or is corrupted") from exc

    thumb.thumbnail((thumbnail_size, thumbnail_size), Image.Resampling.LANCZOS)
    if thumb.mode in ("RGBA", "LA") or (thumb.mode == "P" and "transparency" in thumb.info):
        rgba = thumb.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.getchannel("A"))
        thumb = background
    else:
        thumb = thumb.convert("RGB")

    out = io.BytesIO()
    thumb.save(out, format="JPEG", quality=82, optimize=True)

    return ProcessedImage(
        content_type=ALLOWED_FORMATS[detected],
        width=width,
        height=height,
        sha256=hashlib.sha256(data).hexdigest(),
        thumbnail=out.getvalue(),
    )
