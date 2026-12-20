"""JSON repository implementation for topic assessments and attempts."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.domain.exceptions.assessment import AssessmentAttemptNotFoundError
from masar.domain.models.assessment import (
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    AttemptAnswer,
)
from masar.infrastructure.storage.json_storage import JsonStorage


def _parse_datetime(raw: Any, *, allow_none: bool = False) -> datetime | None:
    if raw is None:
        return None if allow_none else datetime.now(timezone.utc)
    if isinstance(raw, datetime):
        return raw
    if isinstance(raw, str):
        try:
            return datetime.fromisoformat(raw)
        except ValueError:
            pass
    return None if allow_none else datetime.now(timezone.utc)


class JsonAssessmentRepository(AssessmentRepository):
    """JSON file persistence adapter for Assessments and AssessmentAttempts."""

    def __init__(self, storage: JsonStorage | str | Path | None = None) -> None:
        if isinstance(storage, JsonStorage):
            self._storage = storage
        elif storage is not None:
            self._storage = JsonStorage(storage)
        else:
            self._storage = JsonStorage("masar_data.json")

    @staticmethod
    def _to_question_entity(item: dict[str, Any]) -> AssessmentQuestion:
        return AssessmentQuestion(
            id=int(item["id"]),
            assessment_id=int(item["assessment_id"]),
            order_index=int(item.get("order_index", 0)),
            prompt=str(item["prompt"]),
            options=[str(o) for o in item.get("options", [])],
            correct_option_index=int(item["correct_option_index"]),
            explanation=str(item["explanation"]),
            tested_concept=str(item["tested_concept"]),
            difficulty=str(item.get("difficulty", "medium")),
        )

    @staticmethod
    def _to_question_dict(q: AssessmentQuestion) -> dict[str, Any]:
        return {
            "id": q.id,
            "assessment_id": q.assessment_id,
            "order_index": q.order_index,
            "prompt": q.prompt,
            "options": list(q.options),
            "correct_option_index": q.correct_option_index,
            "explanation": q.explanation,
            "tested_concept": q.tested_concept,
            "difficulty": q.difficulty,
        }

    @classmethod
    def _to_assessment_entity(
        cls,
        item: dict[str, Any],
        question_records: list[dict[str, Any]],
    ) -> Assessment:
        assessment_id = int(item["id"])
        questions = [
            cls._to_question_entity(q)
            for q in question_records
            if q.get("assessment_id") == assessment_id
        ]
        questions.sort(key=lambda q: (q.order_index, q.id or 0))
        created_at = _parse_datetime(item.get("created_at")) or datetime.now(timezone.utc)
        updated_at = _parse_datetime(item.get("updated_at")) or created_at
        return Assessment(
            id=assessment_id,
            topic_id=int(item["topic_id"]),
            user_id=int(item["user_id"]),
            title=str(item["title"]),
            questions=questions,
            created_at=created_at,
            updated_at=updated_at,
        )

    @staticmethod
    def _to_assessment_dict(assessment: Assessment) -> dict[str, Any]:
        return {
            "id": assessment.id,
            "topic_id": assessment.topic_id,
            "user_id": assessment.user_id,
            "title": assessment.title,
            "created_at": assessment.created_at.isoformat(),
            "updated_at": assessment.updated_at.isoformat(),
        }

    @staticmethod
    def _to_answer_entity(item: dict[str, Any]) -> AttemptAnswer:
        return AttemptAnswer(
            id=int(item["id"]),
            attempt_id=int(item["attempt_id"]),
            question_id=int(item["question_id"]),
            selected_option_index=int(item["selected_option_index"]),
            is_correct=bool(item["is_correct"]),
        )

    @staticmethod
    def _to_answer_dict(ans: AttemptAnswer) -> dict[str, Any]:
        return {
            "id": ans.id,
            "attempt_id": ans.attempt_id,
            "question_id": ans.question_id,
            "selected_option_index": ans.selected_option_index,
            "is_correct": ans.is_correct,
        }

    @classmethod
    def _to_attempt_entity(
        cls,
        item: dict[str, Any],
        answer_records: list[dict[str, Any]],
    ) -> AssessmentAttempt:
        attempt_id = int(item["id"])
        answers = [
            cls._to_answer_entity(ans)
            for ans in answer_records
            if ans.get("attempt_id") == attempt_id
        ]
        answers.sort(key=lambda ans: ans.id or 0)
        created_at = _parse_datetime(item.get("created_at")) or datetime.now(timezone.utc)
        submitted_at = _parse_datetime(item.get("submitted_at"), allow_none=True)
        return AssessmentAttempt(
            id=attempt_id,
            assessment_id=int(item["assessment_id"]),
            user_id=int(item["user_id"]),
            answers=answers,
            score=int(item.get("score", 0)),
            total_questions=int(item.get("total_questions", 0)),
            percentage=float(item.get("percentage", 0.0)),
            passed=bool(item.get("passed", False)),
            status=str(item.get("status", "completed")),
            created_at=created_at,
            submitted_at=submitted_at,
        )

    @staticmethod
    def _to_attempt_dict(attempt: AssessmentAttempt) -> dict[str, Any]:
        return {
            "id": attempt.id,
            "assessment_id": attempt.assessment_id,
            "user_id": attempt.user_id,
            "score": attempt.score,
            "total_questions": attempt.total_questions,
            "percentage": attempt.percentage,
            "passed": attempt.passed,
            "status": attempt.status,
            "created_at": attempt.created_at.isoformat(),
            "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
        }

    def add_assessment(self, assessment: Assessment) -> Assessment:
        data = self._storage.load()
        assessments = data.get("assessments", [])
        questions = data.get("assessment_questions", [])

        if assessment.id is None:
            max_id = max((int(a["id"]) for a in assessments), default=0)
            assessment.id = max_id + 1

        next_q_id = max((int(q["id"]) for q in questions), default=0) + 1
        for idx, q in enumerate(assessment.questions):
            q.assessment_id = assessment.id
            if q.order_index == 0 and idx > 0:
                q.order_index = idx
            if q.id is None:
                q.id = next_q_id
                next_q_id += 1
            questions.append(self._to_question_dict(q))

        assessments.append(self._to_assessment_dict(assessment))
        data["assessments"] = assessments
        data["assessment_questions"] = questions
        self._storage.save(data)
        return assessment

    def get_assessment_by_id(self, assessment_id: int) -> Assessment | None:
        matches = self._storage.filter_collection(
            "assessments", lambda item: item.get("id") == assessment_id
        )
        if not matches:
            return None
        questions = self._storage.filter_collection(
            "assessment_questions", lambda q: q.get("assessment_id") == assessment_id
        )
        return self._to_assessment_entity(matches[0], questions)

    def list_assessments_by_topic(self, topic_id: int, user_id: int) -> list[Assessment]:
        matches = self._storage.filter_collection(
            "assessments",
            lambda item: item.get("topic_id") == topic_id and item.get("user_id") == user_id,
        )
        if not matches:
            return []
        aid_set = {m.get("id") for m in matches}
        questions = self._storage.filter_collection(
            "assessment_questions", lambda q: q.get("assessment_id") in aid_set
        )
        items = [self._to_assessment_entity(item, questions) for item in matches]
        items.sort(key=lambda a: (a.created_at, a.id or 0), reverse=True)
        return items

    def list_assessments_by_topics(
        self, topic_ids: list[int], user_id: int
    ) -> list[Assessment]:
        target = set(topic_ids)
        if not target:
            return []
        matches = self._storage.filter_collection(
            "assessments",
            lambda item: item.get("topic_id") in target and item.get("user_id") == user_id,
        )
        if not matches:
            return []
        aid_set = {m.get("id") for m in matches}
        questions = self._storage.filter_collection(
            "assessment_questions", lambda q: q.get("assessment_id") in aid_set
        )
        items = [self._to_assessment_entity(item, questions) for item in matches]
        items.sort(key=lambda a: (a.created_at, a.id or 0), reverse=True)
        return items

    def list_assessments_by_user(self, user_id: int) -> list[Assessment]:
        matches = self._storage.filter_collection(
            "assessments", lambda item: item.get("user_id") == user_id
        )
        if not matches:
            return []
        aid_set = {m.get("id") for m in matches}
        questions = self._storage.filter_collection(
            "assessment_questions", lambda q: q.get("assessment_id") in aid_set
        )
        items = [self._to_assessment_entity(item, questions) for item in matches]
        items.sort(key=lambda a: (a.created_at, a.id or 0), reverse=True)
        return items

    def delete_assessment(self, assessment_id: int) -> bool:
        data = self._storage.load()
        assessments = data.get("assessments", [])
        remaining = [a for a in assessments if a.get("id") != assessment_id]
        if len(remaining) == len(assessments):
            return False

        deleted_attempt_ids = {
            att.get("id")
            for att in data.get("assessment_attempts", [])
            if att.get("assessment_id") == assessment_id
        }
        data["assessments"] = remaining
        data["assessment_questions"] = [
            q
            for q in data.get("assessment_questions", [])
            if q.get("assessment_id") != assessment_id
        ]
        data["assessment_attempts"] = [
            att
            for att in data.get("assessment_attempts", [])
            if att.get("assessment_id") != assessment_id
        ]
        data["attempt_answers"] = [
            ans
            for ans in data.get("attempt_answers", [])
            if ans.get("attempt_id") not in deleted_attempt_ids
        ]
        for sched in data.get("revision_schedules", []):
            if sched.get("revision_assessment_id") == assessment_id:
                sched["revision_assessment_id"] = None
        self._storage.save(data)
        return True

    def delete_assessments_by_topic(self, topic_id: int) -> int:
        data = self._storage.load()
        assessments = data.get("assessments", [])
        deleted_ids = {
            a.get("id") for a in assessments if a.get("topic_id") == topic_id
        }
        if not deleted_ids:
            return 0

        remaining = [a for a in assessments if a.get("topic_id") != topic_id]
        deleted_attempt_ids = {
            att.get("id")
            for att in data.get("assessment_attempts", [])
            if att.get("assessment_id") in deleted_ids
        }
        data["assessments"] = remaining
        data["assessment_questions"] = [
            q
            for q in data.get("assessment_questions", [])
            if q.get("assessment_id") not in deleted_ids
        ]
        data["assessment_attempts"] = [
            att
            for att in data.get("assessment_attempts", [])
            if att.get("assessment_id") not in deleted_ids
        ]
        data["attempt_answers"] = [
            ans
            for ans in data.get("attempt_answers", [])
            if ans.get("attempt_id") not in deleted_attempt_ids
        ]
        for sched in data.get("revision_schedules", []):
            if sched.get("revision_assessment_id") in deleted_ids:
                sched["revision_assessment_id"] = None
        self._storage.save(data)
        return len(deleted_ids)

    def add_attempt(self, attempt: AssessmentAttempt) -> AssessmentAttempt:
        data = self._storage.load()
        attempts = data.get("assessment_attempts", [])
        answers = data.get("attempt_answers", [])

        if attempt.id is None:
            max_id = max((int(a["id"]) for a in attempts), default=0)
            attempt.id = max_id + 1

        next_ans_id = max((int(ans["id"]) for ans in answers), default=0) + 1
        for ans in attempt.answers:
            ans.attempt_id = attempt.id
            if ans.id is None:
                ans.id = next_ans_id
                next_ans_id += 1
            answers.append(self._to_answer_dict(ans))

        attempts.append(self._to_attempt_dict(attempt))
        data["assessment_attempts"] = attempts
        data["attempt_answers"] = answers
        self._storage.save(data)
        return attempt

    def get_attempt_by_id(self, attempt_id: int) -> AssessmentAttempt | None:
        matches = self._storage.filter_collection(
            "assessment_attempts", lambda item: item.get("id") == attempt_id
        )
        if not matches:
            return None
        answers = self._storage.filter_collection(
            "attempt_answers", lambda a: a.get("attempt_id") == attempt_id
        )
        return self._to_attempt_entity(matches[0], answers)

    def update_attempt(self, attempt: AssessmentAttempt) -> AssessmentAttempt:
        if attempt.id is None:
            raise AssessmentAttemptNotFoundError("Assessment attempt ID is required for update.")
        data = self._storage.load()
        attempts = data.get("assessment_attempts", [])
        answers = data.get("attempt_answers", [])

        idx_found: int | None = None
        for idx, item in enumerate(attempts):
            if item.get("id") == attempt.id:
                idx_found = idx
                break
        if idx_found is None:
            raise AssessmentAttemptNotFoundError(
                f"Assessment attempt with ID {attempt.id} was not found."
            )

        remaining_answers = [ans for ans in answers if ans.get("attempt_id") != attempt.id]
        next_ans_id = max((int(ans["id"]) for ans in answers), default=0) + 1
        for ans in attempt.answers:
            ans.attempt_id = attempt.id
            if ans.id is None:
                ans.id = next_ans_id
                next_ans_id += 1
            remaining_answers.append(self._to_answer_dict(ans))

        attempts[idx_found] = self._to_attempt_dict(attempt)
        data["assessment_attempts"] = attempts
        data["attempt_answers"] = remaining_answers
        self._storage.save(data)
        return attempt

    def list_attempts_by_assessment(
        self, assessment_id: int, user_id: int
    ) -> list[AssessmentAttempt]:
        matches = self._storage.filter_collection(
            "assessment_attempts",
            lambda item: item.get("assessment_id") == assessment_id
            and item.get("user_id") == user_id,
        )
        if not matches:
            return []
        att_ids = {m.get("id") for m in matches}
        answers = self._storage.filter_collection(
            "attempt_answers", lambda a: a.get("attempt_id") in att_ids
        )
        items = [self._to_attempt_entity(item, answers) for item in matches]
        items.sort(key=lambda att: (att.created_at, att.id or 0), reverse=True)
        return items

    def list_attempts_by_assessments(
        self, assessment_ids: list[int], user_id: int
    ) -> list[AssessmentAttempt]:
        target = set(assessment_ids)
        if not target:
            return []
        matches = self._storage.filter_collection(
            "assessment_attempts",
            lambda item: item.get("assessment_id") in target
            and item.get("user_id") == user_id,
        )
        if not matches:
            return []
        att_ids = {m.get("id") for m in matches}
        answers = self._storage.filter_collection(
            "attempt_answers", lambda a: a.get("attempt_id") in att_ids
        )
        items = [self._to_attempt_entity(item, answers) for item in matches]
        items.sort(key=lambda att: (att.created_at, att.id or 0), reverse=True)
        return items
