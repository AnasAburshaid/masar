"""Unit and integration tests for Assessment domain models, persistence adapters, and migrations."""

from pathlib import Path
import tempfile
import unittest

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.domain.exceptions.assessment import (
    AssessmentAccessDeniedError,
    InvalidAssessmentDataError,
)
from masar.domain.exceptions.base import EmptyFieldError, InvalidIdError
from masar.domain.models.assessment import (
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    AttemptAnswer,
)
from masar.domain.models.journey import Journey
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic
from masar.domain.models.user import User
from masar.infrastructure.database.session import Base
from masar.infrastructure.repositories.database.assessment_repository import (
    SqlAssessmentRepository,
)
from masar.infrastructure.repositories.database.journey_repository import (
    SqlJourneyRepository,
)
from masar.infrastructure.repositories.database.section_repository import (
    SqlSectionRepository,
)
from masar.infrastructure.repositories.database.topic_repository import (
    SqlTopicRepository,
)
from masar.infrastructure.repositories.database.user_repository import SqlUserRepository
from masar.infrastructure.repositories.in_memory.assessment_repository import (
    InMemoryAssessmentRepository,
)
from masar.infrastructure.repositories.json.assessment_repository import (
    JsonAssessmentRepository,
)


def _sample_questions() -> list[AssessmentQuestion]:
    return [
        AssessmentQuestion(
            order_index=0,
            prompt="What does ACID stand for in relational database transactions?",
            options=[
                "Atomicity, Consistency, Isolation, Durability",
                "Availability, Concurrency, Indexing, Distribution",
                "Authentication, Caching, Integrity, Delivery",
                "Allocation, Compression, Isolation, Durability",
            ],
            correct_option_index=0,
            explanation="ACID guarantees reliable transaction processing via Atomicity, Consistency, Isolation, and Durability.",
            tested_concept="Database Transactions",
            difficulty="medium",
        ),
        AssessmentQuestion(
            order_index=1,
            prompt="Which HTTP status code best indicates a resource conflict such as a duplicate entry?",
            options=["200 OK", "401 Unauthorized", "404 Not Found", "409 Conflict"],
            correct_option_index=3,
            explanation="409 Conflict indicates a request conflicts with the current state of the target resource.",
            tested_concept="REST HTTP Semantics",
            difficulty="hard",
        ),
    ]


class TestAssessmentDomainModels(unittest.TestCase):
    """Verify domain invariants and ownership rules for Assessments and Attempts."""

    def test_question_requires_four_options_explanation_and_concept(self) -> None:
        with self.assertRaises(InvalidAssessmentDataError):
            AssessmentQuestion(
                prompt="Q1?",
                options=["Only", "Three", "Options"],
                correct_option_index=0,
                explanation="Explanation text",
                tested_concept="Core Concept",
            )

        with self.assertRaises(InvalidAssessmentDataError):
            AssessmentQuestion(
                prompt="Q1?",
                options=["A", "B", "C", "D"],
                correct_option_index=4,
                explanation="Explanation text",
                tested_concept="Core Concept",
            )

        with self.assertRaises(InvalidAssessmentDataError):
            AssessmentQuestion(
                prompt="Q1?",
                options=["A", "B", "C", "D"],
                correct_option_index=0,
                explanation="Explanation text",
                tested_concept="Core Concept",
                difficulty="impossible",
            )

        with self.assertRaises(EmptyFieldError):
            AssessmentQuestion(
                prompt="Q1?",
                options=["A", "B", "C", "D"],
                correct_option_index=1,
                explanation="   ",
                tested_concept="Core Concept",
            )

        with self.assertRaises(EmptyFieldError):
            AssessmentQuestion(
                prompt="Q1?",
                options=["A", "B", "C", "D"],
                correct_option_index=1,
                explanation="Valid explanation",
                tested_concept="",
            )

        q = _sample_questions()[0]
        self.assertTrue(q.is_correct_answer(0))
        self.assertFalse(q.is_correct_answer(2))

    def test_assessment_invariants_and_ownership(self) -> None:
        with self.assertRaises(InvalidAssessmentDataError):
            Assessment(
                topic_id=1,
                user_id=1,
                title="Empty Quiz",
                questions=[],
            )

        with self.assertRaises(InvalidIdError):
            Assessment(
                topic_id=0,
                user_id=1,
                title="Valid Title",
                questions=_sample_questions(),
            )

        assessment = Assessment(
            topic_id=10,
            user_id=1,
            title="Transactions Checkpoint",
            questions=_sample_questions(),
        )
        self.assertEqual(assessment.total_questions, 2)
        assessment.verify_ownership(1)
        with self.assertRaises(AssessmentAccessDeniedError):
            assessment.verify_ownership(2)

    def test_attempt_score_bounds_and_ownership(self) -> None:
        with self.assertRaises(InvalidAssessmentDataError):
            AssessmentAttempt(
                assessment_id=1,
                user_id=1,
                answers=[],
                score=3,
                total_questions=2,
                percentage=100.0,
                passed=True,
            )

        with self.assertRaises(InvalidAssessmentDataError):
            AssessmentAttempt(
                assessment_id=1,
                user_id=1,
                answers=[],
                score=1,
                total_questions=2,
                percentage=120.0,
                passed=True,
            )

        attempt = AssessmentAttempt(
            assessment_id=1,
            user_id=7,
            answers=[AttemptAnswer(question_id=1, selected_option_index=0, is_correct=True)],
            score=1,
            total_questions=2,
            percentage=50.0,
            passed=False,
        )
        attempt.verify_ownership(7)
        with self.assertRaises(AssessmentAccessDeniedError):
            attempt.verify_ownership(8)


class TestAssessmentRepositories(unittest.TestCase):
    """Verify AssessmentRepository contract across InMemory, JSON, and SQLAlchemy implementations."""

    def _run_repository_contract(
        self,
        repo: AssessmentRepository,
        user_a_id: int,
        user_b_id: int,
        topic_a_id: int,
        topic_b_id: int,
    ) -> None:
        assessment_a = repo.add_assessment(
            Assessment(
                topic_id=topic_a_id,
                user_id=user_a_id,
                title="Database Fundamentals Quiz",
                questions=_sample_questions(),
            )
        )
        self.assertIsNotNone(assessment_a.id)
        self.assertEqual(len(assessment_a.questions), 2)
        for q in assessment_a.questions:
            self.assertIsNotNone(q.id)

        assessment_b = repo.add_assessment(
            Assessment(
                topic_id=topic_b_id,
                user_id=user_b_id,
                title="User B Quiz",
                questions=_sample_questions(),
            )
        )

        # Fetch by ID
        fetched = repo.get_assessment_by_id(assessment_a.id or 1)
        self.assertIsNotNone(fetched)
        assert fetched is not None
        self.assertEqual(fetched.title, "Database Fundamentals Quiz")
        self.assertEqual(fetched.questions[0].tested_concept, "Database Transactions")
        self.assertEqual(fetched.questions[0].difficulty, "medium")
        self.assertEqual(fetched.questions[1].correct_option_index, 3)
        self.assertEqual(fetched.questions[1].difficulty, "hard")

        # Ownership scoping on lists
        user_a_topic_assessments = repo.list_assessments_by_topic(topic_a_id, user_a_id)
        self.assertEqual([a.id for a in user_a_topic_assessments], [assessment_a.id])
        self.assertEqual(repo.list_assessments_by_topic(topic_a_id, user_b_id), [])
        self.assertEqual([a.id for a in repo.list_assessments_by_user(user_b_id)], [assessment_b.id])

        # Multiple attempts belonging to the same assessment preserving answers and scores
        q1_id = fetched.questions[0].id or 1
        q2_id = fetched.questions[1].id or 2

        attempt_1 = repo.add_attempt(
            AssessmentAttempt(
                assessment_id=assessment_a.id or 1,
                user_id=user_a_id,
                answers=[
                    AttemptAnswer(question_id=q1_id, selected_option_index=0, is_correct=True),
                    AttemptAnswer(question_id=q2_id, selected_option_index=1, is_correct=False),
                ],
                score=1,
                total_questions=2,
                percentage=50.0,
                passed=False,
            )
        )
        attempt_2 = repo.add_attempt(
            AssessmentAttempt(
                assessment_id=assessment_a.id or 1,
                user_id=user_a_id,
                answers=[
                    AttemptAnswer(question_id=q1_id, selected_option_index=0, is_correct=True),
                    AttemptAnswer(question_id=q2_id, selected_option_index=3, is_correct=True),
                ],
                score=2,
                total_questions=2,
                percentage=100.0,
                passed=True,
            )
        )

        fetched_attempt = repo.get_attempt_by_id(attempt_1.id or 1)
        self.assertIsNotNone(fetched_attempt)
        assert fetched_attempt is not None
        self.assertEqual(fetched_attempt.score, 1)
        self.assertFalse(fetched_attempt.passed)
        self.assertEqual(len(fetched_attempt.answers), 2)
        self.assertEqual(fetched_attempt.answers[1].selected_option_index, 1)

        # In-progress attempt lifecycle transition + update_attempt persistence
        in_progress = repo.add_attempt(
            AssessmentAttempt(
                assessment_id=assessment_a.id or 1,
                user_id=user_a_id,
                total_questions=2,
                status="in_progress",
            )
        )
        self.assertEqual(in_progress.status, "in_progress")
        self.assertIsNone(in_progress.submitted_at)
        in_progress.submit(
            answers=[
                AttemptAnswer(question_id=q1_id, selected_option_index=0, is_correct=True),
                AttemptAnswer(question_id=q2_id, selected_option_index=3, is_correct=True),
            ],
            total_questions=2,
        )
        updated_attempt = repo.update_attempt(in_progress)
        self.assertEqual(updated_attempt.status, "completed")
        self.assertEqual(updated_attempt.score, 2)
        self.assertEqual(updated_attempt.percentage, 100.0)
        self.assertTrue(updated_attempt.passed)
        self.assertIsNotNone(updated_attempt.submitted_at)
        self.assertEqual(len(updated_attempt.answers), 2)
        reloaded_updated = repo.get_attempt_by_id(in_progress.id or 1)
        self.assertIsNotNone(reloaded_updated)
        assert reloaded_updated is not None
        self.assertEqual(reloaded_updated.status, "completed")
        self.assertEqual(reloaded_updated.score, 2)
        self.assertEqual(len(reloaded_updated.answers), 2)

        attempts = repo.list_attempts_by_assessment(assessment_a.id or 1, user_a_id)
        self.assertEqual(len(attempts), 3)
        self.assertEqual(
            {a.id for a in attempts},
            {attempt_1.id, attempt_2.id, in_progress.id},
        )
        self.assertEqual(repo.list_attempts_by_assessment(assessment_a.id or 1, user_b_id), [])

        # Deleting assessment cascades cleanly
        self.assertTrue(repo.delete_assessment(assessment_a.id or 1))
        self.assertIsNone(repo.get_assessment_by_id(assessment_a.id or 1))
        self.assertIsNone(repo.get_attempt_by_id(attempt_1.id or 1))
        self.assertEqual(repo.list_attempts_by_assessment(assessment_a.id or 1, user_a_id), [])

    def test_in_memory_assessment_repository(self) -> None:
        repo = InMemoryAssessmentRepository()
        self._run_repository_contract(repo, user_a_id=1, user_b_id=2, topic_a_id=10, topic_b_id=20)

    def test_json_assessment_repository_persists_across_restarts(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            data_path = Path(tmpdir) / "assessment_test.json"
            repo_1 = JsonAssessmentRepository(data_path)
            saved = repo_1.add_assessment(
                Assessment(
                    topic_id=15,
                    user_id=1,
                    title="Persisted Quiz",
                    questions=_sample_questions(),
                )
            )
            q1_id = saved.questions[0].id or 1
            q2_id = saved.questions[1].id or 2
            repo_1.add_attempt(
                AssessmentAttempt(
                    assessment_id=saved.id or 1,
                    user_id=1,
                    answers=[
                        AttemptAnswer(question_id=q1_id, selected_option_index=0, is_correct=True),
                        AttemptAnswer(question_id=q2_id, selected_option_index=3, is_correct=True),
                    ],
                    score=2,
                    total_questions=2,
                    percentage=100.0,
                    passed=True,
                )
            )

            # Separate repository instance simulates server restart
            repo_2 = JsonAssessmentRepository(data_path)
            reloaded = repo_2.get_assessment_by_id(saved.id or 1)
            self.assertIsNotNone(reloaded)
            assert reloaded is not None
            self.assertEqual(reloaded.title, "Persisted Quiz")
            self.assertEqual(len(reloaded.questions), 2)
            attempts = repo_2.list_attempts_by_assessment(saved.id or 1, user_id=1)
            self.assertEqual(len(attempts), 1)
            self.assertEqual(attempts[0].score, 2)

            self._run_repository_contract(
                repo_2, user_a_id=3, user_b_id=4, topic_a_id=30, topic_b_id=40
            )

    def test_sql_assessment_repository_and_alembic_migration(self) -> None:
        # 1. Verify SqlAssessmentRepository CRUD & relational integrity
        engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=engine)
        session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        session: Session = session_factory()
        try:
            user_repo = SqlUserRepository(session)
            journey_repo = SqlJourneyRepository(session)
            section_repo = SqlSectionRepository(session)
            topic_repo = SqlTopicRepository(session)
            assessment_repo = SqlAssessmentRepository(session)

            u1 = user_repo.add(User(email="alice_assess@example.com", hashed_password="h1"))
            u2 = user_repo.add(User(email="bob_assess@example.com", hashed_password="h2"))
            j1 = journey_repo.add(Journey(title="SQL Mastery", user_id=u1.id))
            j2 = journey_repo.add(Journey(title="API Mastery", user_id=u2.id))
            s1 = section_repo.add(Section(journey_id=j1.id or 1, title="S1"))
            s2 = section_repo.add(Section(journey_id=j2.id or 2, title="S2"))
            t1 = topic_repo.add(Topic(section_id=s1.id or 1, title="Transactions"))
            t2 = topic_repo.add(Topic(section_id=s2.id or 2, title="HTTP"))

            self._run_repository_contract(
                assessment_repo,
                user_a_id=u1.id or 1,
                user_b_id=u2.id or 2,
                topic_a_id=t1.id or 1,
                topic_b_id=t2.id or 2,
            )
        finally:
            session.close()
            Base.metadata.drop_all(bind=engine)

        # 2. Verify Alembic upgrade head creates all 4 assessment tables and downgrade 003 drops them
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "alembic_test.db"
            alembic_cfg = Config("alembic.ini")
            alembic_cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_path}")

            command.upgrade(alembic_cfg, "head")
            mig_engine = create_engine(f"sqlite:///{db_path}")
            try:
                tables = set(inspect(mig_engine).get_table_names())
                self.assertTrue(
                    {
                        "assessments",
                        "assessment_questions",
                        "assessment_attempts",
                        "attempt_answers",
                    }.issubset(tables)
                )
                question_cols = {
                    col["name"] for col in inspect(mig_engine).get_columns("assessment_questions")
                }
                self.assertIn("difficulty", question_cols)

                command.downgrade(alembic_cfg, "004")
                question_cols_after_005_downgrade = {
                    col["name"] for col in inspect(mig_engine).get_columns("assessment_questions")
                }
                self.assertNotIn("difficulty", question_cols_after_005_downgrade)

                command.downgrade(alembic_cfg, "003")
                tables_after = set(inspect(mig_engine).get_table_names())
                self.assertFalse(
                    bool(
                        {
                            "assessments",
                            "assessment_questions",
                            "assessment_attempts",
                            "attempt_answers",
                        }
                        & tables_after
                    )
                )
            finally:
                mig_engine.dispose()


if __name__ == "__main__":
    unittest.main()
