from dataclasses import dataclass
from pathlib import Path
import re
from urllib.parse import quote
import uuid

from fastapi import UploadFile
import httpx

from config import Settings, get_settings

MAX_FILES_PER_DELIVERY = 10
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB per file
MAX_TOTAL_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB total per delivery

ALLOWED_EXTENSION_MIMES: dict[str, set[str]] = {
    ".zip": {
        "application/zip",
        "application/x-zip-compressed",
        "multipart/x-zip",
        "application/octet-stream",
    },
    ".pdf": {"application/pdf"},
    ".docx": {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/zip",
        "application/octet-stream",
    },
    ".txt": {"text/plain", "application/octet-stream"},
    ".md": {"text/markdown", "text/plain", "application/octet-stream"},
    ".csv": {"text/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream"},
    ".log": {"text/plain", "application/octet-stream"},
    ".png": {"image/png"},
    ".jpg": {"image/jpeg", "image/pjpeg"},
    ".jpeg": {"image/jpeg", "image/pjpeg"},
    ".py": {"text/x-python", "application/x-python-code", "text/plain", "application/octet-stream"},
    ".js": {"text/javascript", "application/javascript", "text/plain", "application/octet-stream"},
    ".jsx": {"text/jsx", "text/javascript", "application/javascript", "text/plain", "application/octet-stream"},
    ".ts": {"text/typescript", "application/typescript", "text/plain", "application/octet-stream"},
    ".tsx": {"text/tsx", "text/typescript", "application/typescript", "text/plain", "application/octet-stream"},
    ".css": {"text/css", "text/plain", "application/octet-stream"},
    ".html": {"text/html", "text/plain", "application/octet-stream"},
    ".json": {"application/json", "text/json", "text/plain", "application/octet-stream"},
    ".sql": {"application/sql", "text/x-sql", "text/plain", "application/octet-stream"},
    ".yml": {"text/yaml", "application/x-yaml", "text/plain", "application/octet-stream"},
    ".yaml": {"text/yaml", "application/x-yaml", "text/plain", "application/octet-stream"},
    ".xml": {"application/xml", "text/xml", "text/plain", "application/octet-stream"},
}

DEFAULT_MIME_BY_EXTENSION: dict[str, str] = {
    ".zip": "application/zip",
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".csv": "text/csv",
    ".log": "text/plain",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".py": "text/x-python",
    ".js": "application/javascript",
    ".jsx": "text/javascript",
    ".ts": "text/typescript",
    ".tsx": "text/typescript",
    ".css": "text/css",
    ".html": "text/html",
    ".json": "application/json",
    ".sql": "application/sql",
    ".yml": "text/yaml",
    ".yaml": "text/yaml",
    ".xml": "application/xml",
}

TEXT_EXTENSIONS = {
    ".txt",
    ".md",
    ".csv",
    ".log",
    ".py",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".css",
    ".html",
    ".json",
    ".sql",
    ".yml",
    ".yaml",
    ".xml",
}


class FileValidationError(ValueError):
    """Raised when uploaded delivery files fail extension, MIME, size, or content checks."""


class StorageConfigurationError(Exception):
    """Raised when Supabase Storage credentials are missing or invalid."""


class StorageServiceError(Exception):
    """Raised when Supabase Storage upload, delete, or signing fails."""


@dataclass(frozen=True)
class ValidatedUpload:
    original_filename: str
    safe_filename: str
    mime_type: str
    size_bytes: int
    content: bytes


def _sanitize_filename(raw_name: str | None) -> tuple[str, str]:
    base_name = Path((raw_name or "").replace("\\", "/")).name.strip()
    if not base_name or "\x00" in base_name or base_name in {".", ".."}:
        raise FileValidationError("One of the uploaded files has an invalid filename.")
    if len(base_name) > 200:
        raise FileValidationError(f"Filename '{base_name[:40]}...' exceeds 200 characters.")
    safe_slug = re.sub(r"[^A-Za-z0-9._-]", "_", base_name).strip("._") or "deliverable"
    return base_name, safe_slug


def _verify_file_signature(ext: str, data: bytes, original_name: str) -> None:
    if ext == ".pdf" and not data.startswith(b"%PDF-"):
        raise FileValidationError(f"File '{original_name}' does not appear to be a valid PDF document.")
    if ext == ".png" and not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise FileValidationError(f"File '{original_name}' does not appear to be a valid PNG image.")
    if ext in {".jpg", ".jpeg"} and not data.startswith(b"\xff\xd8\xff"):
        raise FileValidationError(f"File '{original_name}' does not appear to be a valid JPEG image.")
    if ext in {".zip", ".docx"} and not (data.startswith(b"PK\x03\x04") or data.startswith(b"PK\x05\x06")):
        raise FileValidationError(f"File '{original_name}' does not appear to be a valid {ext.upper()} archive.")
    if ext in TEXT_EXTENSIONS and b"\x00" in data[:8192]:
        raise FileValidationError(f"File '{original_name}' contains binary null bytes and is not valid text/source.")


async def validate_delivery_files(files: list[UploadFile]) -> list[ValidatedUpload]:
    """Validate uploaded deliverable files for count, extension, MIME type, signature, and size."""
    if not files:
        raise FileValidationError("Please attach at least one deliverable file.")
    if len(files) > MAX_FILES_PER_DELIVERY:
        raise FileValidationError(f"You can upload at most {MAX_FILES_PER_DELIVERY} files per delivery.")

    validated: list[ValidatedUpload] = []
    total_size = 0

    for upload in files:
        original_name, safe_slug = _sanitize_filename(upload.filename)
        ext = Path(original_name).suffix.lower()
        if ext not in ALLOWED_EXTENSION_MIMES:
            raise FileValidationError(
                f"File '{original_name}' has unsupported type '{ext or 'unknown'}'. "
                "Allowed formats: ZIP, PDF, DOCX, TXT, PNG, JPG/JPEG, and common source code files."
            )

        declared_mime = (upload.content_type or "").split(";")[0].strip().lower()
        if declared_mime and declared_mime not in ALLOWED_EXTENSION_MIMES[ext]:
            raise FileValidationError(
                f"File '{original_name}' has disallowed MIME type '{declared_mime}' for {ext}."
            )

        raw_bytes = await upload.read(MAX_FILE_SIZE_BYTES + 1)
        size_bytes = len(raw_bytes)
        if size_bytes == 0:
            raise FileValidationError(f"File '{original_name}' is empty (0 bytes).")
        if size_bytes > MAX_FILE_SIZE_BYTES:
            raise FileValidationError(
                f"File '{original_name}' exceeds the {MAX_FILE_SIZE_BYTES // (1024 * 1024)} MB per-file limit."
            )

        total_size += size_bytes
        if total_size > MAX_TOTAL_UPLOAD_BYTES:
            raise FileValidationError(
                f"Combined upload size exceeds the {MAX_TOTAL_UPLOAD_BYTES // (1024 * 1024)} MB total limit."
            )

        _verify_file_signature(ext, raw_bytes, original_name)

        resolved_mime = (
            declared_mime
            if declared_mime and declared_mime != "application/octet-stream"
            else DEFAULT_MIME_BY_EXTENSION[ext]
        )
        validated.append(
            ValidatedUpload(
                original_filename=original_name,
                safe_filename=safe_slug,
                mime_type=resolved_mime,
                size_bytes=size_bytes,
                content=raw_bytes,
            )
        )

    return validated


def build_storage_object_path(project_id: int, batch_id: str, index: int, safe_filename: str) -> str:
    return f"projects/{project_id}/deliveries/{batch_id}/{index + 1}_{safe_filename}"


def _require_storage_settings(settings: Settings | None = None) -> Settings:
    cfg = settings or get_settings()
    if not cfg.supabase_url or not cfg.supabase_service_role_key or not cfg.supabase_storage_bucket:
        raise StorageConfigurationError(
            "Supabase Storage is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, "
            "and SUPABASE_STORAGE_BUCKET in the backend environment."
        )
    return cfg


def _supabase_headers(cfg: Settings, extra: dict[str, str] | None = None) -> dict[str, str]:
    headers = {
        "apikey": cfg.supabase_service_role_key,
        "Authorization": f"Bearer {cfg.supabase_service_role_key}",
    }
    if extra:
        headers.update(extra)
    return headers


def _encode_object_path(storage_path: str) -> str:
    return quote(storage_path.lstrip("/"), safe="/")


async def upload_delivery_object(
    storage_path: str,
    file_bytes: bytes,
    mime_type: str,
    settings: Settings | None = None,
) -> None:
    """Upload a single file to the private Supabase Storage bucket."""
    cfg = _require_storage_settings(settings)
    url = f"{cfg.supabase_url}/storage/v1/object/{quote(cfg.supabase_storage_bucket)}/{_encode_object_path(storage_path)}"

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                url,
                headers=_supabase_headers(
                    cfg,
                    {"Content-Type": mime_type, "x-upsert": "false"},
                ),
                content=file_bytes,
            )
    except httpx.HTTPError as exc:
        raise StorageServiceError("Failed to connect to Supabase Storage while uploading deliverables.") from exc

    if response.status_code not in {200, 201}:
        raise StorageServiceError(
            f"Supabase Storage rejected the file upload (HTTP {response.status_code})."
        )


async def delete_delivery_objects(
    storage_paths: list[str],
    bucket: str | None = None,
    settings: Settings | None = None,
) -> None:
    """Best-effort cleanup of uploaded objects if a multi-file transaction rolls back."""
    if not storage_paths:
        return
    try:
        cfg = _require_storage_settings(settings)
    except StorageConfigurationError:
        return

    target_bucket = bucket or cfg.supabase_storage_bucket
    url = f"{cfg.supabase_url}/storage/v1/object/{quote(target_bucket)}"
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            await client.request(
                "DELETE",
                url,
                headers=_supabase_headers(cfg, {"Content-Type": "application/json"}),
                json={"prefixes": storage_paths},
            )
    except httpx.HTTPError:
        pass


async def create_signed_download_url(
    storage_path: str,
    original_filename: str,
    bucket: str | None = None,
    settings: Settings | None = None,
) -> tuple[str, int]:
    """Generate a short-lived signed download URL for an object in the private Supabase bucket."""
    cfg = _require_storage_settings(settings)
    target_bucket = bucket or cfg.supabase_storage_bucket
    encoded_path = _encode_object_path(storage_path)
    sign_endpoint = f"{cfg.supabase_url}/storage/v1/object/sign/{quote(target_bucket)}/{encoded_path}"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                sign_endpoint,
                headers=_supabase_headers(cfg, {"Content-Type": "application/json"}),
                json={"expiresIn": cfg.supabase_signed_url_ttl_seconds},
            )
    except httpx.HTTPError as exc:
        raise StorageServiceError("Failed to contact Supabase Storage to create a download link.") from exc

    if response.status_code != 200:
        raise StorageServiceError(
            f"Could not generate a signed download link (HTTP {response.status_code})."
        )

    payload = response.json()
    raw_signed = (payload.get("signedURL") or payload.get("signedUrl") or "").strip()
    if not raw_signed:
        raise StorageServiceError("Supabase Storage did not return a signed URL.")

    if raw_signed.startswith("http://") or raw_signed.startswith("https://"):
        full_url = raw_signed
    elif raw_signed.startswith("/storage/v1/"):
        full_url = f"{cfg.supabase_url}{raw_signed}"
    else:
        full_url = f"{cfg.supabase_url}/storage/v1/{raw_signed.lstrip('/')}"

    separator = "&" if "?" in full_url else "?"
    download_param = quote(original_filename)
    return f"{full_url}{separator}download={download_param}", cfg.supabase_signed_url_ttl_seconds


def new_delivery_batch_id() -> str:
    return uuid.uuid4().hex
