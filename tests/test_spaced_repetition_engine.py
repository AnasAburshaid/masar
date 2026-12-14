"""Unit tests for the deterministic FSRS-4.5 adaptive spaced repetition engine."""

from datetime import datetime, timedelta, timezone
import unittest

from masar.domain.exceptions.revision import InvalidRevisionDataError
from masar.domain.models.revision import ReviewRecord, RevisionSchedule
from masar.domain.services.spaced_repetition import (
    SpacedRepetitionEngine,
    outcome_from_score,
)

T0 = datetime(2026, 12, 14, 9, 0, tzinfo=timezone.utc)


class TestSpacedRepetitionEngine(unittest.TestCase):
    """Verify FSRS determinism, outcome sensitivity, adaptation, and overdue handling."""

    def setUp(self) -> None:
        self.engine = SpacedRepetitionEngine()

    def test_outcome_from_score_boundaries(self) -> None:
        self.assertEqual(outcome_from_score(0.0), "again")
        self.assertEqual(outcome_from_score(49.9), "again")
        self.assertEqual(outcome_from_score(50.0), "hard")
        self.assertEqual(outcome_from_score(69.9), "hard")
        self.assertEqual(outcome_from_score(70.0), "good")
        self.assertEqual(outcome_from_score(89.9), "good")
        self.assertEqual(outcome_from_score(90.0), "easy")
        self.assertEqual(outcome_from_score(100.0), "easy")
        with self.assertRaises(InvalidRevisionDataError):
            outcome_from_score(-1.0)
        with self.assertRaises(InvalidRevisionDataError):
            outcome_from_score(101.0)

    def test_engine_is_deterministic_given_identical_inputs(self) -> None:
        s1 = self.engine.create_initial_schedule(
            user_id=1, journey_id=10, target_type="topic", target_id=42, eligible_at=T0
        )
        s2 = self.engine.create_initial_schedule(
            user_id=1, journey_id=10, target_type="topic", target_id=42, eligible_at=T0
        )
        self.assertEqual(s1.next_review_at, s2.next_review_at)
        self.assertEqual(s1.interval_days, 1)

        d1 = self.engine.schedule_review(s1, "good", reviewed_at=s1.next_review_at, score_percentage=84.0)
        d2 = self.engine.schedule_review(s2, "good", reviewed_at=s2.next_review_at, score_percentage=84.0)
        self.assertEqual(d1.schedule.next_review_at, d2.schedule.next_review_at)
        self.assertEqual(d1.schedule.interval_days, d2.schedule.interval_days)
        self.assertEqual(d1.schedule.ease_factor, d2.schedule.ease_factor)
        self.assertEqual(d1.record.new_state, d2.record.new_state)

    def test_initial_schedule_adapts_to_assessment_performance_and_target_type(self) -> None:
        topic_default = self.engine.create_initial_schedule(
            user_id=1, journey_id=1, target_type="topic", target_id=5, eligible_at=T0
        )
        section_default = self.engine.create_initial_schedule(
            user_id=1, journey_id=1, target_type="section", target_id=2, eligible_at=T0
        )
        high_score = self.engine.create_initial_schedule(
            user_id=1,
            journey_id=1,
            target_type="topic",
            target_id=5,
            eligible_at=T0,
            initial_score_percentage=95.0,
        )
        low_score = self.engine.create_initial_schedule(
            user_id=2,
            journey_id=1,
            target_type="topic",
            target_id=5,
            eligible_at=T0,
            initial_score_percentage=40.0,
        )
        self.assertEqual(topic_default.interval_days, 1)
        self.assertEqual(section_default.interval_days, 2)
        self.assertGreater(high_score.next_review_at, low_score.next_review_at)
        self.assertGreater(high_score.ease_factor, low_score.ease_factor)

    def test_outcomes_produce_strictly_ordered_scheduling_decisions(self) -> None:
        base = self.engine.create_initial_schedule(
            user_id=1, journey_id=1, target_type="topic", target_id=1, eligible_at=T0
        )
        review_time = base.next_review_at
        decisions = {
            outcome: self.engine.schedule_review(base, outcome, reviewed_at=review_time)
            for outcome in ("again", "hard", "good", "easy")
        }

        self.assertLess(
            decisions["again"].schedule.next_review_at,
            decisions["hard"].schedule.next_review_at,
        )
        self.assertLessEqual(
            decisions["hard"].schedule.interval_days,
            decisions["good"].schedule.interval_days,
        )
        self.assertLess(
            decisions["good"].schedule.interval_days,
            decisions["easy"].schedule.interval_days,
        )
        self.assertEqual(decisions["again"].schedule.lapses, 1)
        self.assertEqual(decisions["again"].schedule.repetitions, 0)
        self.assertEqual(decisions["again"].schedule.state, "learning")
        self.assertEqual(decisions["hard"].schedule.state, "learning")
        self.assertEqual(decisions["good"].schedule.state, "review")
        self.assertEqual(decisions["easy"].schedule.state, "review")
        self.assertLess(
            decisions["hard"].schedule.ease_factor,
            decisions["easy"].schedule.ease_factor,
        )

    def test_repeated_good_reviews_progressively_expand_intervals(self) -> None:
        schedule = self.engine.create_initial_schedule(
            user_id=1, journey_id=1, target_type="topic", target_id=7, eligible_at=T0
        )
        history: list[ReviewRecord] = []
        intervals: list[int] = []

        for idx in range(4):
            decision = self.engine.schedule_review(
                schedule,
                "good",
                reviewed_at=schedule.next_review_at,
                history=history,
            )
            schedule = decision.schedule
            history.append(decision.record)
            intervals.append(schedule.interval_days)

        self.assertEqual(schedule.repetitions, 4)
        self.assertEqual(schedule.lapses, 0)
        self.assertEqual(intervals, sorted(intervals))
        self.assertTrue(all(b > a for a, b in zip(intervals, intervals[1:])))

    def test_hard_vs_easy_and_lapse_recovery_with_history(self) -> None:
        # User A reviews easily; User B struggles with Hard/Again on identical target.
        sched_a = self.engine.create_initial_schedule(
            user_id=1, journey_id=1, target_type="topic", target_id=9, eligible_at=T0
        )
        sched_b = self.engine.create_initial_schedule(
            user_id=2, journey_id=1, target_type="topic", target_id=9, eligible_at=T0
        )
        hist_a: list[ReviewRecord] = []
        hist_b: list[ReviewRecord] = []

        for _ in range(3):
            da = self.engine.schedule_review(
                sched_a, "easy", reviewed_at=sched_a.next_review_at, score_percentage=96.0, history=hist_a
            )
            sched_a = da.schedule
            hist_a.append(da.record)

            db = self.engine.schedule_review(
                sched_b, "hard", reviewed_at=sched_b.next_review_at, score_percentage=55.0, history=hist_b
            )
            sched_b = db.schedule
            hist_b.append(db.record)

        self.assertGreater(sched_a.interval_days, sched_b.interval_days)
        self.assertGreater(sched_a.ease_factor, sched_b.ease_factor)

        # User A lapses from a long interval -> transitions to relearning without losing history.
        pre_lapse_interval = sched_a.interval_days
        lapse_time = sched_a.next_review_at
        lapse_decision = self.engine.schedule_review(
            sched_a, "again", reviewed_at=lapse_time, score_percentage=30.0, history=hist_a
        )
        self.assertEqual(lapse_decision.schedule.state, "relearning")
        self.assertEqual(lapse_decision.schedule.lapses, 1)
        self.assertEqual(lapse_decision.schedule.repetitions, 0)
        self.assertEqual(lapse_decision.schedule.interval_days, 0)
        self.assertEqual(lapse_decision.record.previous_interval_days, pre_lapse_interval)
        hist_a.append(lapse_decision.record)

        # Recovery 15 minutes later graduates back to review with shorter interval than pre-lapse.
        recovery = self.engine.schedule_review(
            lapse_decision.schedule,
            "good",
            reviewed_at=lapse_time + timedelta(minutes=15),
            history=hist_a,
        )
        self.assertEqual(recovery.schedule.state, "review")
        self.assertEqual(recovery.schedule.lapses, 1)
        self.assertGreaterEqual(recovery.schedule.interval_days, 1)
        self.assertLess(recovery.schedule.interval_days, pre_lapse_interval)

    def test_overdue_review_handles_delay_without_losing_history(self) -> None:
        base = self.engine.create_initial_schedule(
            user_id=1, journey_id=1, target_type="topic", target_id=3, eligible_at=T0
        )
        first = self.engine.schedule_review(base, "good", reviewed_at=base.next_review_at)
        on_time_due = first.schedule.next_review_at

        # Compare remembering on time vs remembering after being 12 days overdue.
        on_time_next = self.engine.schedule_review(
            first.schedule, "good", reviewed_at=on_time_due, history=[first.record]
        )
        overdue_at = on_time_due + timedelta(days=12)
        overdue_next = self.engine.schedule_review(
            first.schedule, "good", reviewed_at=overdue_at, history=[first.record]
        )

        self.assertEqual(overdue_next.record.scheduled_for, on_time_due)
        self.assertEqual(overdue_next.record.reviewed_at, overdue_at)
        self.assertGreater(overdue_next.schedule.interval_days, on_time_next.schedule.interval_days)

    def test_invalid_inputs_raise_domain_errors(self) -> None:
        with self.assertRaises(InvalidRevisionDataError):
            SpacedRepetitionEngine(weights=(1.0, 2.0))
        with self.assertRaises(InvalidRevisionDataError):
            SpacedRepetitionEngine(desired_retention=0.5)

        sched = RevisionSchedule(
            user_id=1, journey_id=1, target_type="topic", target_id=1, next_review_at=T0
        )
        with self.assertRaises(InvalidRevisionDataError):
            self.engine.schedule_review(sched, "perfect", reviewed_at=T0)
        with self.assertRaises(InvalidRevisionDataError):
            self.engine.schedule_review(sched, "good", reviewed_at=T0, score_percentage=120.0)


if __name__ == "__main__":
    unittest.main()
