"""Shared standard-library validation helpers for domain models."""

from masar.domain.exceptions import FieldLengthError, ValidationError


def normalize_optional_text(
    value: str | None,
    *,
    field_name: str,
    max_length: int,
) -> str:
    """Strip optional text and enforce maximum character length."""
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ValidationError(f"{field_name} must be a string.")
    cleaned = value.strip()
    if len(cleaned) > max_length:
        raise FieldLengthError(f"{field_name} cannot exceed {max_length} characters.")
    return cleaned


def normalize_string_list(
    values: list[str] | None,
    *,
    field_name: str,
    max_items: int = 50,
    max_item_length: int = 300,
) -> list[str]:
    """Validate, strip, deduplicate, and bound a list of non-empty strings."""
    if values is None:
        return []
    if not isinstance(values, list):
        raise ValidationError(f"{field_name} must be a list of strings.")

    normalized: list[str] = []
    seen_lower: set[str] = set()
    for raw in values:
        if not isinstance(raw, str):
            raise ValidationError(f"All items in {field_name} must be strings.")
        cleaned = raw.strip()
        if not cleaned:
            continue
        if len(cleaned) > max_item_length:
            raise FieldLengthError(
                f"Items in {field_name} cannot exceed {max_item_length} characters."
            )
        lowered = cleaned.lower()
        if lowered not in seen_lower:
            seen_lower.add(lowered)
            normalized.append(cleaned)

    if len(normalized) > max_items:
        raise ValidationError(f"{field_name} cannot contain more than {max_items} items.")
    return normalized
