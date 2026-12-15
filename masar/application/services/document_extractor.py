"""Document text extraction engine supporting PDF, Plain Text, and Markdown."""

import io
import re
from pathlib import Path

from masar.domain.exceptions.document import (
    DocumentExtractionError,
    EmptyDocumentError,
    UnsupportedFileTypeError,
)

_UNCHECKED_RE = re.compile(r"^(?P<indent>[ \t]*)(?:[-*•▪◦‣]\s*)?(?:☐|□|\[\s*\]|\(\s*\))\s*")
_CHECKED_RE = re.compile(
    r"^(?P<indent>[ \t]*)(?:[-*•▪◦‣]\s*)?(?:☑|✅|✔|✓|\[[xX✓✔]\]|\([xX]\))\s*"
)
_UNICODE_BULLET_RE = re.compile(r"^(?P<indent>[ \t]*)[•▪◦‣–—]\s+")
_COLUMN_GAP_RE = re.compile(r"(?<=\S)[ \t]{3,}(?=\S)")
_EXCESS_SPACES_RE = re.compile(r"(?<=\S)[ \t]{2,}(?=\S)")


def detect_file_type(filename: str) -> str:
    """Determine normalized file type based on file extension."""
    suffix = Path(filename).suffix.lower()
    if suffix in (".pdf",):
        return "pdf"
    if suffix in (".txt", ".text"):
        return "text"
    if suffix in (".md", ".markdown"):
        return "markdown"
    raise UnsupportedFileTypeError(
        f"Unsupported file format '{suffix}'. Supported formats are: PDF (.pdf), Text (.txt), and Markdown (.md)."
    )


def normalize_extracted_line(line: str) -> str:
    """Normalize checkboxes, unicode bullets, and multi-column table gaps on a single line."""
    raw = line.rstrip()
    if not raw.strip():
        return ""

    # Preserve leading indentation for subtopics / nested lists while capping noise spaces
    stripped_leading = raw.lstrip(" \t")
    leading_len = len(raw) - len(stripped_leading)
    # In layout-mode PDFs, page margins often pad every line with common leading spaces.
    # Retain moderate indentation for list nesting; actual de-indent happens at page level.
    prefix = " " * min(leading_len, 16)
    body = stripped_leading

    checked_match = _CHECKED_RE.match(body)
    if checked_match:
        rest = body[checked_match.end() :]
        body = f"[x] {rest}".rstrip()
    else:
        unchecked_match = _UNCHECKED_RE.match(body)
        if unchecked_match:
            rest = body[unchecked_match.end() :]
            body = f"[ ] {rest}".rstrip()
        else:
            bullet_match = _UNICODE_BULLET_RE.match(body)
            if bullet_match:
                rest = body[bullet_match.end() :]
                body = f"- {rest}".rstrip()

    # Preserve table column boundaries when 3+ horizontal spaces separate cells
    if _COLUMN_GAP_RE.search(body) and "|" not in body:
        body = _COLUMN_GAP_RE.sub(" | ", body)
    else:
        body = _EXCESS_SPACES_RE.sub(" ", body)

    return f"{prefix}{body}"


def _clean_page_text(raw_page: str) -> str:
    raw_lines = raw_page.splitlines()
    non_empty = [line for line in raw_lines if line.strip()]
    if not non_empty:
        return ""

    # Remove common left-margin padding emitted by layout PDF extraction
    min_indent = min(len(line) - len(line.lstrip(" \t")) for line in non_empty)
    cleaned_lines: list[str] = []
    blank_streak = 0
    for line in raw_lines:
        if not line.strip():
            blank_streak += 1
            if blank_streak <= 1 and cleaned_lines:
                cleaned_lines.append("")
            continue
        blank_streak = 0
        deindented = line[min_indent:] if len(line) >= min_indent else line
        normalized = normalize_extracted_line(deindented)
        if normalized:
            cleaned_lines.append(normalized)

    return "\n".join(cleaned_lines).strip()


def _extract_pdf_page_text(page: object) -> str:
    extract_fn = getattr(page, "extract_text", None)
    if extract_fn is None:
        return ""

    layout_text = ""
    plain_text = ""
    try:
        layout_text = str(extract_fn(extraction_mode="layout") or "")
    except Exception:
        layout_text = ""
    try:
        plain_text = str(extract_fn(extraction_mode="plain") or "")
    except Exception:
        try:
            plain_text = str(extract_fn() or "")
        except Exception:
            plain_text = ""

    cleaned_layout = _clean_page_text(layout_text) if layout_text.strip() else ""
    cleaned_plain = _clean_page_text(plain_text) if plain_text.strip() else ""

    if not cleaned_layout:
        return cleaned_plain
    if not cleaned_plain:
        return cleaned_layout

    # Prefer layout text when it retains meaningful line/column structure without losing content
    if len(cleaned_layout) >= len(cleaned_plain) * 0.8:
        return cleaned_layout
    return cleaned_plain


def extract_pages_from_bytes(content_bytes: bytes, filename: str) -> tuple[str, list[str]]:
    """Extract normalized text pages from raw document bytes."""
    file_type = detect_file_type(filename)

    if not content_bytes or len(content_bytes.strip()) == 0:
        raise EmptyDocumentError(f"Uploaded file '{filename}' is empty (0 bytes).")

    if file_type in ("text", "markdown"):
        try:
            text = content_bytes.decode("utf-8")
        except UnicodeDecodeError:
            try:
                text = content_bytes.decode("latin-1")
            except Exception as exc:
                raise DocumentExtractionError(
                    f"Could not decode text file '{filename}': {exc}"
                ) from exc

        clean_text = text.strip()
        if not clean_text:
            raise EmptyDocumentError(
                f"Uploaded text document '{filename}' contains no readable content."
            )
        normalized_lines = [normalize_extracted_line(line) for line in clean_text.splitlines()]
        # Preserve intentional single blank lines for sections
        normalized_text = "\n".join(normalized_lines).strip()
        return file_type, [normalized_text]

    if file_type == "pdf":
        try:
            import pypdf

            stream = io.BytesIO(content_bytes)
            reader = pypdf.PdfReader(stream)

            if reader.is_encrypted:
                try:
                    reader.decrypt("")
                except Exception as exc:
                    raise DocumentExtractionError(
                        f"Cannot read password-protected or encrypted PDF '{filename}'."
                    ) from exc

            pages: list[str] = []
            for page in reader.pages:
                try:
                    cleaned = _extract_pdf_page_text(page)
                    if cleaned:
                        pages.append(cleaned)
                except Exception:
                    continue

            if not pages:
                return file_type, [
                    "[Note: This PDF appears to be scanned or contains only images without embedded text layer.]"
                ]

            return file_type, pages
        except Exception as exc:
            if isinstance(exc, (DocumentExtractionError, EmptyDocumentError)):
                raise
            raise DocumentExtractionError(
                f"Failed to parse and extract text from PDF '{filename}': {exc}"
            ) from exc

    raise UnsupportedFileTypeError(f"Unsupported file format for '{filename}'.")


def extract_text_from_bytes(content_bytes: bytes, filename: str) -> tuple[str, str]:
    """Extract normalized text from raw document bytes based on file format."""
    file_type, pages = extract_pages_from_bytes(content_bytes, filename)
    if file_type == "pdf":
        if (
            len(pages) == 1
            and pages[0].startswith("[Note: This PDF appears to be scanned")
        ):
            return file_type, pages[0]
        formatted = "\n\n".join(
            f"--- Page {idx} ---\n{page_text}"
            for idx, page_text in enumerate(pages, start=1)
        )
        return file_type, formatted.strip()
    return file_type, "\n\n".join(pages).strip()
