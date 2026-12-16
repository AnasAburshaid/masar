"""Document domain model representing uploaded learning resources and materials."""

from dataclasses import dataclass, field
from datetime import datetime, timezone

from masar.domain.exceptions.base import (
    EmptyFieldError,
    FieldLengthError,
    InvalidIdError,
    ValidationError,
)
from masar.domain.exceptions.document import FileTooLargeError, UnsupportedFileTypeError

MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB limit
ALLOWED_FILE_TYPES = {"pdf", "text", "markdown"}
VALID_EXTRACTION_STATUSES = {"uploaded", "extracted", "failed"}


@dataclass
class Document:
    """Represents a user-uploaded document in Masar."""

    user_id: int
    filename: str
    file_type: str
    file_size_bytes: int
    extracted_text: str
    id: int | None = None
    summary: str | None = None
    extraction_status: str = "uploaded"
    extraction_error: str | None = None
    last_extracted_at: datetime | None = None
    extracted_item_count: int = 0
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    MAX_FILENAME_LENGTH: int = 255
    MAX_EXTRACTION_ERROR_LENGTH: int = 500

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate document invariants."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Document ID must be a positive integer.")

        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        if not self.filename or not self.filename.strip():
            raise EmptyFieldError("Document filename cannot be empty.")

        clean_name = self.filename.strip()
        if len(clean_name) > self.MAX_FILENAME_LENGTH:
            raise FieldLengthError(
                f"Filename cannot exceed {self.MAX_FILENAME_LENGTH} characters."
            )
        self.filename = clean_name

        clean_type = self.file_type.strip().lower()
        if clean_type not in ALLOWED_FILE_TYPES:
            raise UnsupportedFileTypeError(
                f"Unsupported file type '{self.file_type}'. Allowed types: {', '.join(sorted(ALLOWED_FILE_TYPES))}."
            )
        self.file_type = clean_type

        if self.file_size_bytes <= 0:
            raise ValidationError("File size must be greater than 0 bytes.")

        if self.file_size_bytes > MAX_FILE_SIZE_BYTES:
            raise FileTooLargeError(
                f"File size ({self.file_size_bytes} bytes) exceeds maximum limit of {MAX_FILE_SIZE_BYTES} bytes."
            )

        clean_status = (self.extraction_status or "uploaded").strip().lower()
        if clean_status not in VALID_EXTRACTION_STATUSES:
            raise ValidationError(
                f"Invalid extraction status '{self.extraction_status}'. "
                f"Allowed statuses: {', '.join(sorted(VALID_EXTRACTION_STATUSES))}."
            )
        self.extraction_status = clean_status

        if self.extraction_error is not None:
            clean_err = self.extraction_error.strip()
            self.extraction_error = (
                clean_err[: self.MAX_EXTRACTION_ERROR_LENGTH] if clean_err else None
            )

        if self.extracted_item_count < 0:
            raise ValidationError("Extracted item count cannot be negative.")

    def update_summary(self, summary: str) -> None:
        """Update the AI generated summary for the document."""
        self.summary = summary.strip() if summary else None

    def mark_extraction_succeeded(self, item_count: int) -> None:
        """Record successful profile extraction metadata on the document."""
        self.extraction_status = "extracted"
        self.extraction_error = None
        self.last_extracted_at = datetime.now(timezone.utc)
        self.extracted_item_count = max(0, item_count)

    def mark_extraction_failed(self, error: str) -> None:
        """Record failed profile extraction error details on the document."""
        clean_error = (error or "Extraction failed.").strip()
        self.extraction_status = "failed"
        self.extraction_error = clean_error[: self.MAX_EXTRACTION_ERROR_LENGTH]
        self.last_extracted_at = datetime.now(timezone.utc)
