"""Deterministic FSRS-inspired adaptive spaced repetition scheduling engine.

All computations rely solely on the Python Standard Library (FSRS-4.5 DSR
forgetting curve, stability/difficulty updates, and retrievability dynamics)
with zero network, database, or AI dependencies.
"""

from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
import math
from typing import ClassVar, Final, Sequence

from masar.domain.exceptions.revision import InvalidRevisionDataError
from masar.domain.models.revision import ReviewRecord, RevisionSchedule

DEFAULT_FSRS_WEIGHTS: Final[tuple[float, ...]] = (
    0.4872,
    1.4003,
    3.7145,
    13.8206,
    5.1618,
    1.2298,
    0.8975,
    0.0310,
    1.6474,
    0.1367,
    1.0461,
    2.1072,
    0.0793,
    0.3246,
    1.5870,
    0.2272,
    2.8755,
)

OUTCOME_TO_RATING: Final[dict[str, int]] = {
    "again": 1,
    "hard": 2,
    "good": 3,
    "easy": 4,
}
RATING_TO_OUTCOME: Final[dict[int, str]] = {
    1: "again",
    2: "hard",
    3: "good",
    4: "easy",
}


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _ensure_utc(value: datetime | None) -> datetime:
    if value is None:
        return datetime.now(timezone.utc)
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def outcome_from_score(score_percentage: float) -> str:
    """Deterministically map an assessment/quiz score percentage to a review outcome."""
    if isinstance(score_percentage, bool) or not (0.0 <= score_percentage <= 100.0):
        raise InvalidRevisionDataError("score_percentage must be between 0.0 and 100.0.")
    if score_percentage < 50.0:
        return "again"
    if score_percentage < 70.0:
        return "hard"
    if score_percentage < 90.0:
        return "good"
    return "easy"


def combine_review_signals(
    *,
    flashcard_outcomes: Sequence[str] = (),
    score_percentage: float | None = None,
    explicit_outcome: str | None = None,
) -> tuple[str, float | None]:
    """Deterministically combine flashcard recall ratings, MCQ score, and explicit outcome.

    Mapping rules:
    - MCQ score_percentage -> FSRS rating (1..4) via :func:`outcome_from_score`:
      ``<50% -> again (1)``, ``50..<70% -> hard (2)``, ``70..<90% -> good (3)``, ``>=90% -> easy (4)``.
    - Flashcard recall outcomes -> averaged numeric rating (1..4).
    - When both exist, MCQ carries 60% weight and flashcards 40% weight.
    - When only flashcards exist, average rating maps cleanly to an outcome and derived score.
    - When neither MCQ nor flashcards exist, an explicit self-rating outcome is required.
    """
    if score_percentage is not None and (
        isinstance(score_percentage, bool) or not (0.0 <= score_percentage <= 100.0)
    ):
        raise InvalidRevisionDataError("score_percentage must be between 0.0 and 100.0.")

    fc_ratings: list[int] = []
    for raw in flashcard_outcomes:
        clean = raw.strip().lower() if isinstance(raw, str) else ""
        if clean not in OUTCOME_TO_RATING:
            raise InvalidRevisionDataError(
                f"Flashcard recall outcome must be one of {sorted(OUTCOME_TO_RATING)}."
            )
        fc_ratings.append(OUTCOME_TO_RATING[clean])

    if score_percentage is not None and fc_ratings:
        mcq_rating = OUTCOME_TO_RATING[outcome_from_score(score_percentage)]
        avg_fc = sum(fc_ratings) / len(fc_ratings)
        combined = 0.6 * mcq_rating + 0.4 * avg_fc
        rounded = int(_clamp(round(combined), 1, 4))
        return RATING_TO_OUTCOME[rounded], score_percentage

    if score_percentage is not None:
        return outcome_from_score(score_percentage), score_percentage

    if fc_ratings:
        avg_fc = sum(fc_ratings) / len(fc_ratings)
        rounded = int(_clamp(round(avg_fc), 1, 4))
        derived_score = round(((avg_fc - 1.0) / 3.0) * 100.0, 2)
        return RATING_TO_OUTCOME[rounded], derived_score

    if explicit_outcome is not None:
        clean_explicit = explicit_outcome.strip().lower() if isinstance(explicit_outcome, str) else ""
        if clean_explicit not in OUTCOME_TO_RATING:
            raise InvalidRevisionDataError(
                f"Review outcome must be one of {sorted(OUTCOME_TO_RATING)}."
            )
        return clean_explicit, None

    raise InvalidRevisionDataError(
        "Complete at least flashcard ratings, revision quiz answers, or an explicit recall outcome."
    )


@dataclass(frozen=True)
class SchedulingDecision:
    """Result of applying one completed review to a RevisionSchedule."""

    schedule: RevisionSchedule
    record: ReviewRecord


class SpacedRepetitionEngine:
    """Deterministic FSRS-4.5 scheduling engine parameterized by review history and score.

    FSRS state variables (Difficulty D in [1, 10] and Stability S in days) map
    cleanly onto ``RevisionSchedule.ease_factor`` ([1.3, 3.5]) and
    ``RevisionSchedule.interval_days`` (>= 0) so no external FSRS package or
    extra database columns are required.
    """

    FACTOR: ClassVar[float] = 19.0 / 81.0
    DECAY: ClassVar[float] = -0.5
    DEFAULT_DESIRED_RETENTION: ClassVar[float] = 0.9
    MIN_EASE: ClassVar[float] = RevisionSchedule.MIN_EASE_FACTOR
    MAX_EASE: ClassVar[float] = 3.5
    MIN_DIFFICULTY: ClassVar[float] = 1.0
    MAX_DIFFICULTY: ClassVar[float] = 10.0
    MAX_INTERVAL_DAYS: ClassVar[int] = 3650
    RELEARNING_DELAY_MINUTES: ClassVar[int] = 10

    def __init__(
        self,
        weights: tuple[float, ...] = DEFAULT_FSRS_WEIGHTS,
        desired_retention: float = DEFAULT_DESIRED_RETENTION,
    ) -> None:
        if len(weights) != 17:
            raise InvalidRevisionDataError("FSRS requires exactly 17 weight parameters.")
        if not (0.7 <= desired_retention <= 0.97):
            raise InvalidRevisionDataError("desired_retention must be between 0.70 and 0.97.")
        self._w = weights
        self._desired_retention = desired_retention

    @classmethod
    def difficulty_from_ease(cls, ease_factor: float) -> float:
        """Convert persisted ease_factor [1.3, 3.5] to FSRS Difficulty [1.0, 10.0]."""
        clamped = _clamp(ease_factor, cls.MIN_EASE, cls.MAX_EASE)
        ratio = (clamped - cls.MIN_EASE) / (cls.MAX_EASE - cls.MIN_EASE)
        return cls.MAX_DIFFICULTY - ratio * (cls.MAX_DIFFICULTY - cls.MIN_DIFFICULTY)

    @classmethod
    def ease_from_difficulty(cls, difficulty: float) -> float:
        """Convert FSRS Difficulty [1.0, 10.0] back to persisted ease_factor [1.3, 3.5]."""
        clamped = _clamp(difficulty, cls.MIN_DIFFICULTY, cls.MAX_DIFFICULTY)
        ratio = (cls.MAX_DIFFICULTY - clamped) / (cls.MAX_DIFFICULTY - cls.MIN_DIFFICULTY)
        return round(cls.MIN_EASE + ratio * (cls.MAX_EASE - cls.MIN_EASE), 4)

    def retrievability(self, elapsed_days: float, stability_days: float) -> float:
        """Compute predicted recall probability using the FSRS power-law forgetting curve."""
        safe_s = max(0.4, stability_days)
        safe_t = max(0.0, elapsed_days)
        value = (1.0 + self.FACTOR * (safe_t / safe_s)) ** self.DECAY
        return _clamp(value, 0.01, 1.0)

    def interval_for_stability(self, stability_days: float) -> int:
        """Convert stability S (in days) to an integer day interval at desired retention."""
        retention_factor = (self._desired_retention ** (1.0 / self.DECAY) - 1.0) / self.FACTOR
        raw_days = stability_days * retention_factor
        return int(_clamp(round(raw_days), 1, self.MAX_INTERVAL_DAYS))

    def create_initial_schedule(
        self,
        *,
        user_id: int,
        journey_id: int,
        target_type: str,
        target_id: int,
        eligible_at: datetime | None = None,
        initial_score_percentage: float | None = None,
    ) -> RevisionSchedule:
        """Compute the initial hidden schedule when a topic or section becomes completed."""
        base_time = _ensure_utc(eligible_at)
        normalized_type = target_type.strip().lower()

        if initial_score_percentage is not None:
            if isinstance(initial_score_percentage, bool) or not (
                0.0 <= initial_score_percentage <= 100.0
            ):
                raise InvalidRevisionDataError(
                    "initial_score_percentage must be between 0.0 and 100.0."
                )
            if initial_score_percentage >= 90.0:
                initial_days, initial_ease = 3, 2.7
            elif initial_score_percentage >= 70.0:
                initial_days, initial_ease = 2, 2.55
            elif initial_score_percentage >= 50.0:
                initial_days, initial_ease = 1, 2.35
            else:
                initial_days, initial_ease = 1, 2.1
        else:
            initial_days = 2 if normalized_type == "section" else 1
            initial_ease = 2.5

        return RevisionSchedule(
            user_id=user_id,
            journey_id=journey_id,
            target_type=normalized_type,
            target_id=target_id,
            next_review_at=base_time + timedelta(days=initial_days),
            state="new",
            interval_days=initial_days,
            ease_factor=initial_ease,
            repetitions=0,
            lapses=0,
            last_reviewed_at=None,
            created_at=base_time,
            updated_at=base_time,
        )

    def schedule_review(
        self,
        schedule: RevisionSchedule,
        outcome: str,
        *,
        reviewed_at: datetime | None = None,
        score_percentage: float | None = None,
        history: Sequence[ReviewRecord] = (),
        assessment_attempt_id: int | None = None,
    ) -> SchedulingDecision:
        """Advance a schedule after a completed review and produce an append-only ReviewRecord."""
        clean_outcome = outcome.strip().lower() if isinstance(outcome, str) else ""
        rating = OUTCOME_TO_RATING.get(clean_outcome)
        if rating is None:
            raise InvalidRevisionDataError(
                f"Review outcome must be one of {sorted(OUTCOME_TO_RATING)}."
            )
        if score_percentage is not None and (
            isinstance(score_percentage, bool) or not (0.0 <= score_percentage <= 100.0)
        ):
            raise InvalidRevisionDataError("score_percentage must be between 0.0 and 100.0.")

        now = _ensure_utc(reviewed_at)
        sorted_history = sorted(history, key=lambda r: (r.reviewed_at, r.id or 0))
        prev_state = schedule.state
        prev_interval = schedule.interval_days
        scheduled_for = schedule.next_review_at

        is_first_review = schedule.last_reviewed_at is None and len(sorted_history) == 0
        perf_factor = self._performance_multiplier(score_percentage, sorted_history)
        history_factor = self._history_stability_multiplier(sorted_history)

        current_d = self.difficulty_from_ease(schedule.ease_factor)
        if is_first_review:
            new_d = self._initial_difficulty(rating, current_d, score_percentage)
            new_s, new_state, new_interval_days, next_review_at = self._first_review_step(
                rating=rating,
                perf_factor=perf_factor,
                now=now,
            )
        else:
            anchor = schedule.last_reviewed_at or sorted_history[-1].reviewed_at
            elapsed_days = max(0.0, (now - anchor).total_seconds() / 86400.0)
            prev_s = self._recover_prior_stability(schedule, sorted_history)
            r = self.retrievability(elapsed_days, prev_s)
            new_d = self._next_difficulty(current_d, rating, score_percentage)
            new_s, new_state, new_interval_days, next_review_at = self._subsequent_review_step(
                schedule=schedule,
                rating=rating,
                difficulty=new_d,
                prev_s=prev_s,
                retrievability=r,
                elapsed_days=elapsed_days,
                perf_factor=perf_factor,
                history_factor=history_factor,
                now=now,
            )

        _ = new_s  # Stability directly determines new_interval_days / next_review_at
        new_ease = self.ease_from_difficulty(new_d)
        new_lapses = schedule.lapses + (1 if rating == 1 else 0)
        new_repetitions = 0 if rating == 1 else schedule.repetitions + 1

        updated_schedule = replace(
            schedule,
            next_review_at=next_review_at,
            state=new_state,
            interval_days=new_interval_days,
            ease_factor=new_ease,
            repetitions=new_repetitions,
            lapses=new_lapses,
            last_reviewed_at=now,
            updated_at=now,
        )
        updated_schedule.validate()

        record = ReviewRecord(
            schedule_id=schedule.id or 1,
            user_id=schedule.user_id,
            outcome=clean_outcome,
            scheduled_for=scheduled_for,
            previous_state=prev_state,
            new_state=new_state,
            previous_interval_days=prev_interval,
            new_interval_days=new_interval_days,
            score_percentage=score_percentage,
            assessment_attempt_id=assessment_attempt_id,
            reviewed_at=now,
        )
        return SchedulingDecision(schedule=updated_schedule, record=record)

    @staticmethod
    def _performance_multiplier(
        score_percentage: float | None,
        sorted_history: Sequence[ReviewRecord],
    ) -> float:
        recent_scores = [r.score_percentage for r in sorted_history[-3:] if r.score_percentage is not None]
        if score_percentage is not None and recent_scores:
            blended_score = 0.7 * score_percentage + 0.3 * (sum(recent_scores) / len(recent_scores))
        elif score_percentage is not None:
            blended_score = score_percentage
        elif recent_scores:
            blended_score = sum(recent_scores) / len(recent_scores)
        else:
            return 1.0
        return _clamp(1.0 + ((blended_score - 75.0) / 100.0) * 0.25, 0.80, 1.15)

    @staticmethod
    def _history_stability_multiplier(sorted_history: Sequence[ReviewRecord]) -> float:
        if not sorted_history:
            return 1.0
        recent = sorted_history[-4:]
        recent_lapses = sum(1 for r in recent if r.outcome == "again")
        return _clamp(1.0 - 0.08 * recent_lapses, 0.70, 1.0)

    def _initial_difficulty(
        self, rating: int, seeded_d: float, score_percentage: float | None
    ) -> float:
        d0 = self._w[4] - self._w[5] * (rating - 3)
        blended = 0.75 * d0 + 0.25 * seeded_d
        if score_percentage is not None:
            blended -= ((score_percentage - 75.0) / 25.0) * 0.35
        return _clamp(blended, self.MIN_DIFFICULTY, self.MAX_DIFFICULTY)

    def _next_difficulty(
        self, current_d: float, rating: int, score_percentage: float | None
    ) -> float:
        d0_good = self._w[4]
        delta_d = -self._w[6] * (rating - 3)
        if score_percentage is not None:
            delta_d -= ((score_percentage - 75.0) / 50.0) * 0.25
        next_d = self._w[7] * d0_good + (1.0 - self._w[7]) * (current_d + delta_d)
        return _clamp(next_d, self.MIN_DIFFICULTY, self.MAX_DIFFICULTY)

    @staticmethod
    def _recover_prior_stability(
        schedule: RevisionSchedule, sorted_history: Sequence[ReviewRecord]
    ) -> float:
        if schedule.interval_days > 0:
            return float(schedule.interval_days)
        for rec in reversed(sorted_history):
            if rec.new_interval_days > 0:
                return float(rec.new_interval_days)
            if rec.previous_interval_days > 0:
                return float(rec.previous_interval_days)
        return 1.0 if schedule.state == "relearning" else 0.5

    def _first_review_step(
        self,
        *,
        rating: int,
        perf_factor: float,
        now: datetime,
    ) -> tuple[float, str, int, datetime]:
        s_base = self._w[rating - 1]
        if rating == 1:
            return (
                s_base,
                "learning",
                0,
                now + timedelta(minutes=self.RELEARNING_DELAY_MINUTES),
            )
        scaled_s = max(1.0, s_base * perf_factor)
        days = self.interval_for_stability(scaled_s)
        if rating == 2:
            days = max(1, min(days, 2))
            return scaled_s, "learning", days, now + timedelta(days=days)
        if rating == 3:
            days = max(3, days)
            return scaled_s, "review", days, now + timedelta(days=days)
        # Easy
        good_days = max(3, self.interval_for_stability(max(1.0, self._w[2] * perf_factor)))
        days = max(good_days + 2, days)
        return scaled_s, "review", days, now + timedelta(days=days)

    def _post_lapse_stability(self, difficulty: float, prev_s: float, retrievability: float) -> float:
        raw = (
            self._w[11]
            * (difficulty ** (-self._w[12]))
            * (((prev_s + 1.0) ** self._w[13]) - 1.0)
            * math.exp(self._w[14] * (1.0 - retrievability))
        )
        return _clamp(raw, 1.0, max(1.0, prev_s))

    def _recall_stability(
        self,
        *,
        rating: int,
        difficulty: float,
        prev_s: float,
        retrievability: float,
        perf_factor: float,
        history_factor: float,
    ) -> float:
        hard_penalty = self._w[15] if rating == 2 else 1.0
        easy_bonus = self._w[16] if rating == 4 else 1.0
        growth = (
            math.exp(self._w[8])
            * (11.0 - difficulty)
            * math.pow(max(0.4, prev_s), -self._w[9])
            * (math.exp(self._w[10] * (1.0 - retrievability)) - 1.0)
            * hard_penalty
            * easy_bonus
        )
        return float(max(1.0, prev_s * (1.0 + growth * perf_factor * history_factor)))

    def _subsequent_review_step(
        self,
        *,
        schedule: RevisionSchedule,
        rating: int,
        difficulty: float,
        prev_s: float,
        retrievability: float,
        elapsed_days: float,
        perf_factor: float,
        history_factor: float,
        now: datetime,
    ) -> tuple[float, str, int, datetime]:
        if rating == 1:
            s_lapse = self._post_lapse_stability(difficulty, prev_s, retrievability)
            new_state = "learning" if schedule.state in ("new", "learning") else "relearning"
            return (
                s_lapse,
                new_state,
                0,
                now + timedelta(minutes=self.RELEARNING_DELAY_MINUTES),
            )

        if schedule.state in ("learning", "relearning") and schedule.interval_days == 0:
            base = self._post_lapse_stability(difficulty, prev_s, retrievability)
            outcome_scale = {2: 0.7, 3: 1.0, 4: 1.4}[rating]
            s_new = max(1.0, base * outcome_scale * perf_factor * history_factor)
            days = self.interval_for_stability(s_new)
            good_ref = self.interval_for_stability(max(1.0, base * perf_factor * history_factor))
            if rating == 4:
                days = max(good_ref + 1, days)
            return s_new, "review", days, now + timedelta(days=days)

        s_good_raw = self._recall_stability(
            rating=3,
            difficulty=difficulty,
            prev_s=prev_s,
            retrievability=retrievability,
            perf_factor=perf_factor,
            history_factor=history_factor,
        )
        s_target = self._recall_stability(
            rating=rating,
            difficulty=difficulty,
            prev_s=prev_s,
            retrievability=retrievability,
            perf_factor=perf_factor,
            history_factor=history_factor,
        )

        days_good = self.interval_for_stability(s_good_raw)
        if schedule.state == "review" and elapsed_days >= 0.5:
            days_good = max(schedule.interval_days + 1, days_good)

        if rating == 2:
            days = self.interval_for_stability(s_target)
            days = min(days, max(1, days_good))
            return s_target, "review", days, now + timedelta(days=days)
        if rating == 3:
            days = min(days_good, self.MAX_INTERVAL_DAYS)
            return s_target, "review", days, now + timedelta(days=days)

        days = max(days_good + 1, self.interval_for_stability(s_target))
        days = min(days, self.MAX_INTERVAL_DAYS)
        return s_target, "review", days, now + timedelta(days=days)
