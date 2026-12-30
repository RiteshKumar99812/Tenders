import uuid
from pathlib import Path
from typing import Tuple
from fastapi import HTTPException, UploadFile, status
from ..config import settings

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
ALLOWED_MIME_TYPES = {"application/pdf", "image/jpeg", "image/png"}


def _detect_magic_mime(data: bytes) -> str:
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    return ""


async def validate_and_save_upload(
    file: UploadFile,
    subdir: str,
    prefix: str,
) -> Tuple[str, str, str, int]:
    """
    Strictly validates uploaded file:
      - PDF / JPG / PNG only (extension AND magic bytes)
      - Enforces MAX_UPLOAD_SIZE_MB
      - Stores under UUID safe filename inside storage/<subdir>/
    Returns (relative_path, original_filename, detected_mime, size_bytes).
    """
    orig_name = Path(file.filename or "upload.pdf").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF, JPG, and PNG files are allowed.",
        )

    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    data = await file.read()
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum size limit of {settings.max_upload_size_mb} MB.",
        )

    detected_mime = _detect_magic_mime(data)
    if detected_mime not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content does not match a valid PDF, JPG, or PNG signature.",
        )

    safe_ext = ".jpg" if detected_mime == "image/jpeg" else (".png" if detected_mime == "image/png" else ".pdf")
    dest_dir = Path(settings.storage_dir) / subdir
    dest_dir.mkdir(parents=True, exist_ok=True)
    safe_filename = f"{prefix}_{uuid.uuid4().hex}{safe_ext}"
    abs_path = dest_dir / safe_filename
    abs_path.write_bytes(data)

    return f"{subdir}/{safe_filename}", orig_name[:250], detected_mime, len(data)
