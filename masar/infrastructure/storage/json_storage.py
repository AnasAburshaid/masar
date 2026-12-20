"""JSON file storage implementation."""

from collections.abc import Callable
import json
import os
import threading
import time
from pathlib import Path
import tempfile
from typing import Any

from pydantic import ValidationError as PydanticValidationError

from masar.application.schemas.storage import validate_storage_data
from masar.domain.exceptions import (
    CorruptedStorageError,
    StorageAccessError,
    StorageError,
)

DEFAULT_SCHEMA: dict[str, list[dict[str, Any]]] = {
    "users": [],
    "journeys": [],
    "sections": [],
    "topics": [],
    "notes": [],
    "documents": [],
    "profile_items": [],
    "conversations": [],
    "conversation_messages": [],
    "action_proposals": [],
    "assessments": [],
    "assessment_questions": [],
    "assessment_attempts": [],
    "attempt_answers": [],
    "revision_schedules": [],
    "review_records": [],
    "flashcards": [],
    "revision_sessions": [],
    "notifications": [],
    "learning_objectives": [],
    "project_requirements": [],
}


_LOCK_REGISTRY_GUARD = threading.Lock()
_FILE_LOCKS: dict[Path, threading.RLock] = {}
_DATA_CACHE: dict[Path, tuple[int, int, int, dict[str, list[dict[str, Any]]]]] = {}


def _clone_json_value(val: Any) -> Any:
    """Fast structural clone for JSON-compatible dicts/lists without copy.deepcopy memo overhead."""
    if isinstance(val, dict):
        return {k: _clone_json_value(v) for k, v in val.items()}
    if isinstance(val, list):
        return [_clone_json_value(x) for x in val]
    return val


def _get_file_lock(resolved_path: Path) -> threading.RLock:
    with _LOCK_REGISTRY_GUARD:
        lock = _FILE_LOCKS.get(resolved_path)
        if lock is None:
            lock = threading.RLock()
            _FILE_LOCKS[resolved_path] = lock
        return lock


class JsonStorage:
    """Handles thread-safe cached reading, atomic writing, and validation of JSON persistence files."""

    _WIN_RETRY_ATTEMPTS = 6

    def __init__(self, file_path: str | Path = "masar_data.json") -> None:
        self.file_path = Path(file_path).resolve()

    @classmethod
    def clear_cache(cls, file_path: str | Path | None = None) -> None:
        """Clear cached storage snapshots (for all paths or a specific file)."""
        with _LOCK_REGISTRY_GUARD:
            if file_path is None:
                _DATA_CACHE.clear()
            else:
                _DATA_CACHE.pop(Path(file_path).resolve(), None)

    def _read_text_with_retry(self) -> str:
        last_err: PermissionError | None = None
        for attempt in range(self._WIN_RETRY_ATTEMPTS):
            try:
                return self.file_path.read_text(encoding="utf-8")
            except PermissionError as err:
                last_err = err
                if attempt < self._WIN_RETRY_ATTEMPTS - 1:
                    time.sleep(0.015 * (attempt + 1))
                    continue
        assert last_err is not None
        raise last_err

    def _replace_with_retry(self, temp_file: Path) -> None:
        last_err: PermissionError | None = None
        for attempt in range(self._WIN_RETRY_ATTEMPTS):
            try:
                os.replace(temp_file, self.file_path)
                return
            except PermissionError as err:
                last_err = err
                if attempt < self._WIN_RETRY_ATTEMPTS - 1:
                    time.sleep(0.02 * (attempt + 1))
                    continue
        assert last_err is not None
        raise last_err

    def _load_cached_locked(self) -> dict[str, list[dict[str, Any]]]:
        """Return the cached JSON snapshot inside the active lock without full-tree cloning."""
        if not self.file_path.exists():
            _DATA_CACHE.pop(self.file_path, None)
            return {key: [] for key in DEFAULT_SCHEMA}

        try:
            stat = self.file_path.stat()
            cached = _DATA_CACHE.get(self.file_path)
            if (
                cached is not None
                and cached[0] == stat.st_mtime_ns
                and cached[1] == stat.st_size
                and cached[2] == stat.st_ino
            ):
                return cached[3]
        except OSError:
            pass

        try:
            content = self._read_text_with_retry()
        except OSError as err:
            raise StorageAccessError(
                f"Cannot read storage file at '{self.file_path}': {err}"
            ) from err

        try:
            data = json.loads(content)
        except json.JSONDecodeError as err:
            raise CorruptedStorageError(
                f"Corrupted or invalid JSON data in '{self.file_path}': {err}"
            ) from err

        if not isinstance(data, dict):
            raise CorruptedStorageError(
                f"Corrupted or invalid JSON data in '{self.file_path}': root element must be an object."
            )

        # Ensure all collections are present
        for key in DEFAULT_SCHEMA:
            if key not in data or not isinstance(data[key], list):
                data[key] = []

        try:
            validate_storage_data(data)
        except PydanticValidationError as err:
            raise CorruptedStorageError(
                f"Corrupted or invalid schema in storage file '{self.file_path}': {err}"
            ) from err

        try:
            stat = self.file_path.stat()
            _DATA_CACHE[self.file_path] = (
                stat.st_mtime_ns,
                stat.st_size,
                stat.st_ino,
                data,
            )
        except OSError:
            pass

        return data

    def load(self) -> dict[str, list[dict[str, Any]]]:
        """Load a mutable snapshot of all collections from JSON storage."""
        lock = _get_file_lock(self.file_path)
        with lock:
            return _clone_json_value(self._load_cached_locked())  # type: ignore[no-any-return]

    def read_collection(self, collection_name: str) -> list[dict[str, Any]]:
        """Read and clone only the requested collection instead of all 21 collections."""
        lock = _get_file_lock(self.file_path)
        with lock:
            snapshot = self._load_cached_locked()
            items = snapshot.get(collection_name, [])
            return _clone_json_value(items)  # type: ignore[no-any-return]

    def filter_collection(
        self,
        collection_name: str,
        predicate: Callable[[dict[str, Any]], bool],
    ) -> list[dict[str, Any]]:
        """Filter a collection under lock and clone only the matching records."""
        lock = _get_file_lock(self.file_path)
        with lock:
            snapshot = self._load_cached_locked()
            items = snapshot.get(collection_name, [])
            return [_clone_json_value(item) for item in items if predicate(item)]

    def save(self, data: dict[str, list[dict[str, Any]]]) -> None:
        """Atomically persist data to the JSON file under a per-path thread lock."""
        lock = _get_file_lock(self.file_path)
        with lock:
            try:
                self.file_path.parent.mkdir(parents=True, exist_ok=True)
            except OSError as err:
                raise StorageAccessError(
                    f"Cannot create directory '{self.file_path.parent}': {err}"
                ) from err

            # Write to temporary file in the same directory, then atomic replace
            temp_file = None
            try:
                with tempfile.NamedTemporaryFile(
                    mode="w",
                    encoding="utf-8",
                    dir=self.file_path.parent,
                    delete=False,
                    suffix=".tmp",
                ) as f:
                    temp_file = Path(f.name)
                    json.dump(data, f, indent=2, ensure_ascii=False)

                # Atomic replace target file with transient Windows lock retry guard
                self._replace_with_retry(temp_file)
                try:
                    stat = self.file_path.stat()
                    _DATA_CACHE[self.file_path] = (
                        stat.st_mtime_ns,
                        stat.st_size,
                        stat.st_ino,
                        _clone_json_value(data),
                    )
                except OSError:
                    _DATA_CACHE.pop(self.file_path, None)
            except OSError as err:
                if temp_file and temp_file.exists():
                    temp_file.unlink(missing_ok=True)
                raise StorageAccessError(f"Failed to save data to '{self.file_path}': {err}") from err
            except Exception as err:
                if temp_file and temp_file.exists():
                    temp_file.unlink(missing_ok=True)
                raise StorageError(f"Failed to save data to '{self.file_path}': {err}") from err
