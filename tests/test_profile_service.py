"""Unit tests for ProfileService."""

import unittest

from masar.application.services.ai_service import AIService
from masar.application.services.document_service import DocumentService
from masar.application.services.profile_service import ProfileService
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.exceptions.profile import (
    DuplicateProfileItemError,
    ProfileAccessDeniedError,
    ProfileItemNotFoundError,
)
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.repositories.in_memory.document_repository import (
    InMemoryDocumentRepository,
)
from masar.infrastructure.repositories.in_memory.profile_repository import (
    InMemoryProfileRepository,
)


class TestProfileService(unittest.TestCase):
    """Test suite for ProfileService application workflows."""

    def setUp(self) -> None:
        self.profile_repo = InMemoryProfileRepository()
        self.doc_repo = InMemoryDocumentRepository()
        self.mock_ai = MockAIProvider(
            default_response='{"items": [{"name": "FastAPI", "category": "technology", "level": "intermediate"}, {"name": "Python", "category": "language", "level": "advanced"}, {"name": "Microservices", "category": "goal", "level": "beginner"}]}',
            default_model="mock-profile-extractor",
        )
        self.ai_service = AIService(ai_provider=self.mock_ai)
        self.doc_service = DocumentService(
            document_repository=self.doc_repo,
            ai_service=self.ai_service,
        )
        self.service = ProfileService(
            profile_repository=self.profile_repo,
            ai_service=self.ai_service,
            document_repository=self.doc_repo,
        )

    def test_get_empty_profile(self) -> None:
        profile = self.service.get_profile(user_id=1)
        self.assertEqual(profile.user_id, 1)
        self.assertEqual(profile.bio, "")
        self.assertEqual(len(profile.items), 0)
        self.assertEqual(profile.total_items, 0)

    def test_add_manual_item(self) -> None:
        item = self.service.add_item(
            user_id=1,
            name="Python",
            category="language",
            level="advanced",
            is_confirmed=True,
        )
        self.assertIsNotNone(item.id)
        self.assertEqual(item.name, "Python")
        self.assertEqual(item.category, "language")
        self.assertEqual(item.level, "advanced")
        self.assertTrue(item.is_confirmed)
        self.assertEqual(item.source_type, "manual")

        profile = self.service.get_profile(user_id=1)
        self.assertEqual(len(profile.confirmed_items), 1)
        self.assertEqual(len(profile.inferred_items), 0)
        self.assertEqual(profile.total_items, 1)

    def test_confirm_item(self) -> None:
        item = self.service.add_item(
            user_id=1,
            name="Docker",
            category="technology",
            level="intermediate",
            is_confirmed=False,
            source_type="conversation",
        )
        self.assertFalse(item.is_confirmed)

        confirmed = self.service.confirm_item(user_id=1, item_id=item.id or 1)
        self.assertTrue(confirmed.is_confirmed)

    def test_confirm_item_access_denied(self) -> None:
        item = self.service.add_item(
            user_id=1,
            name="Rust",
            category="language",
            is_confirmed=False,
        )
        with self.assertRaises(ProfileAccessDeniedError):
            self.service.confirm_item(user_id=2, item_id=item.id or 1)

    def test_confirm_item_not_found(self) -> None:
        with self.assertRaises(ProfileItemNotFoundError):
            self.service.confirm_item(user_id=1, item_id=999)

    def test_update_item_success(self) -> None:
        item = self.service.add_item(
            user_id=1,
            name="PostgreSQL",
            category="technology",
            level="beginner",
        )
        updated = self.service.update_item(
            user_id=1,
            item_id=item.id or 1,
            level="advanced",
        )
        self.assertEqual(updated.level, "advanced")

    def test_update_item_forbidden(self) -> None:
        item = self.service.add_item(
            user_id=1,
            name="Go",
            category="language",
        )
        with self.assertRaises(ProfileAccessDeniedError):
            self.service.update_item(
                user_id=2,
                item_id=item.id or 1,
                name="Golang",
            )

    def test_delete_item_success(self) -> None:
        item = self.service.add_item(
            user_id=1,
            name="React",
            category="technology",
        )
        res = self.service.delete_item(user_id=1, item_id=item.id or 1)
        self.assertTrue(res)

        profile = self.service.get_profile(user_id=1)
        self.assertEqual(len(profile.items), 0)

    def test_delete_item_forbidden(self) -> None:
        item = self.service.add_item(
            user_id=1,
            name="Kubernetes",
            category="technology",
        )
        with self.assertRaises(ProfileAccessDeniedError):
            self.service.delete_item(user_id=2, item_id=item.id or 1)

    def test_update_bio(self) -> None:
        self.service.update_bio(user_id=1, bio="Staff Backend Engineer specializing in Distributed Systems.")
        profile = self.service.get_profile(user_id=1)
        self.assertEqual(profile.bio, "Staff Backend Engineer specializing in Distributed Systems.")

    def test_extract_from_document(self) -> None:
        doc = self.doc_service.upload_document(
            user_id=1,
            filename="resume.md",
            content_bytes=b"# Resume\nSkilled in Python, FastAPI, and Microservices.",
        )
        extracted = self.service.extract_from_document(user_id=1, document_id=doc.id or 1)
        self.assertEqual(len(extracted), 3)

        for item in extracted:
            self.assertFalse(item.is_confirmed)  # Must be unconfirmed until user confirms
            self.assertEqual(item.source_type, "document")
            self.assertEqual(item.source_id, doc.id)

        profile = self.service.get_profile(user_id=1)
        self.assertEqual(len(profile.inferred_items), 3)
        self.assertEqual(len(profile.confirmed_items), 0)

    def test_extract_from_document_forbidden(self) -> None:
        doc = self.doc_service.upload_document(
            user_id=1,
            filename="resume.md",
            content_bytes=b"Confidential resume",
        )
        with self.assertRaises(ProfileAccessDeniedError):
            self.service.extract_from_document(user_id=2, document_id=doc.id or 1)

    def test_add_and_update_structured_project_item(self) -> None:
        project = self.service.add_item(
            user_id=1,
            name="Masar Learning Tracker",
            category="project",
            level="advanced",
            description="Full-stack AI learning tracker platform.",
            duration="4 weeks",
            tools_used=["Python", "FastAPI", "python", "Next.js"],
            is_confirmed=True,
        )
        self.assertEqual(project.description, "Full-stack AI learning tracker platform.")
        self.assertEqual(project.duration, "4 weeks")
        # Deduplicated case-insensitively while preserving order
        self.assertEqual(project.tools_used, ["Python", "FastAPI", "Next.js"])

        updated = self.service.update_item(
            user_id=1,
            item_id=project.id or 1,
            duration="6 weeks",
            tools_used=["Python", "FastAPI", "PostgreSQL"],
        )
        self.assertEqual(updated.duration, "6 weeks")
        self.assertEqual(updated.tools_used, ["Python", "FastAPI", "PostgreSQL"])

    def test_extract_filters_noise_and_keeps_project_details(self) -> None:
        self.mock_ai.enqueue_response(
            '{"items": ['
            '{"name": "Resume", "category": "skill", "level": null},'
            '{"name": "Email", "category": "skill", "level": null},'
            '{"name": "Docker", "category": "technology", "level": "intermediate"},'
            '{"name": "API Gateway", "category": "project", "description": "Built reverse proxy", "duration": "2 weeks", "tools_used": ["Go", "Redis"]}'
            ']}'
        )
        doc = self.doc_service.upload_document(
            user_id=1,
            filename="cv.md",
            content_bytes=b"Built API Gateway using Go and Redis in 2 weeks. Docker experience.",
        )
        extracted = self.service.extract_from_document(user_id=1, document_id=doc.id or 1)
        self.assertEqual(len(extracted), 2)
        names = [i.name for i in extracted]
        self.assertEqual(names, ["Docker", "API Gateway"])
        project = extracted[1]
        self.assertEqual(project.description, "Built reverse proxy")
        self.assertEqual(project.duration, "2 weeks")
        self.assertEqual(project.tools_used, ["Go", "Redis"])

    def test_duplicate_skill_raises_error(self) -> None:
        self.service.add_item(
            user_id=1,
            name="Next.js",
            category="technology",
            is_confirmed=True,
        )
        with self.assertRaises(DuplicateProfileItemError):
            self.service.add_item(
                user_id=1,
                name="NextJS",
                category="technology",
                is_confirmed=True,
            )

        self.service.add_item(
            user_id=1,
            name="C#",
            category="language",
            is_confirmed=True,
        )
        with self.assertRaises(DuplicateProfileItemError):
            self.service.add_item(
                user_id=1,
                name="CSharp",
                category="language",
                is_confirmed=True,
            )

    def test_extract_skips_duplicates_and_reports_unknown_skills(self) -> None:
        self.service.add_item(
            user_id=1,
            name="Python",
            category="language",
            is_confirmed=True,
        )
        self.mock_ai.enqueue_response(
            '{"items": ['
            '{"name": "python", "category": "language", "level": "advanced"},'
            '{"name": "Docker", "category": "technology", "level": "intermediate"},'
            '{"name": "Bcdfghjkl", "category": "skill", "level": "beginner"},'
            '{"name": "FakeTech99", "category": "skill", "level": "beginner"}'
            '], "ignored_unknown": ["QwertyTech"]}'
        )
        doc = self.doc_service.upload_document(
            user_id=1,
            filename="resume.md",
            content_bytes=b"Experience with Python, Docker, Bcdfghjkl, FakeTech99, and QwertyTech.",
        )

        report = self.service.extract_from_document_with_report(
            user_id=1,
            document_id=doc.id or 1,
        )
        self.assertEqual([item.name for item in report.extracted_items], ["Docker"])
        self.assertEqual(report.skipped_duplicates, ["python"])
        self.assertIn("Bcdfghjkl", report.ignored_unknown)
        self.assertIn("FakeTech99", report.ignored_unknown)
        self.assertIn("QwertyTech", report.ignored_unknown)

    def test_structured_experience_education_and_goal_fields_and_json_compat(self) -> None:
        exp = self.service.add_item(
            user_id=1,
            name="Backend Engineer",
            category="experience",
            organization="Acme Cloud",
            role="Senior Backend Engineer",
            start_date="2024-02",
            is_current=True,
            highlights=["Cut p99 API latency by 45%", "Led database migration to PostgreSQL"],
            tools_used=["Python", "FastAPI", "PostgreSQL"],
            is_confirmed=True,
        )
        self.assertEqual(exp.organization, "Acme Cloud")
        self.assertEqual(exp.role, "Senior Backend Engineer")
        self.assertTrue(exp.is_current)
        self.assertEqual(len(exp.highlights), 2)

        edu = self.service.add_item(
            user_id=1,
            name="B.Sc. Computer Science",
            category="education",
            organization="University of Jordan",
            role="Bachelor of Science",
            start_date="2021-09",
            end_date="2025-06",
            highlights=["Distributed Systems Track"],
            status="completed",
            is_confirmed=True,
        )
        self.assertEqual(edu.category, "education")
        self.assertEqual(edu.status, "completed")

        goal = self.service.add_item(
            user_id=1,
            name="Pass AWS Solutions Architect",
            category="goal",
            status="in_progress",
            end_date="Q3 2026",
            is_confirmed=True,
        )
        self.assertEqual(goal.status, "in_progress")
        self.assertEqual(goal.end_date, "Q3 2026")

        # Clearing optional fields with empty string resets them to None cleanly
        updated_exp = self.service.update_item(
            user_id=1,
            item_id=exp.id or 1,
            end_date="2026-12",
            is_current=False,
            organization="",
        )
        self.assertFalse(updated_exp.is_current)
        self.assertIsNone(updated_exp.organization)
        self.assertEqual(updated_exp.end_date, "2026-12")

    def test_document_extraction_status_conflicts_and_retry(self) -> None:
        self.service.add_item(
            user_id=1,
            name="Python",
            category="language",
            level="beginner",
            is_confirmed=True,
        )

        # Simulate scanned PDF placeholder -> fails gracefully and persists failed status
        scanned_doc = self.doc_service.upload_document(
            user_id=1,
            filename="scanned.txt",
            content_bytes=b"[Note: This PDF appears to be scanned or contains only images without embedded text layer.]",
        )
        from masar.domain.exceptions.document import DocumentExtractionError

        with self.assertRaises(DocumentExtractionError):
            self.service.extract_from_document_with_report(
                user_id=1,
                document_id=scanned_doc.id or 1,
            )
        reloaded_scanned = self.doc_service.get_document(scanned_doc.id or 1, user_id=1)
        self.assertEqual(reloaded_scanned.extraction_status, "failed")
        self.assertIn("No readable text", reloaded_scanned.extraction_error or "")

        # Upload real CV, simulate malformed response -> failure -> retry succeeds cleanly
        cv_doc = self.doc_service.upload_document(
            user_id=1,
            filename="cv_2026.md",
            content_bytes=b"Senior Backend Engineer using expert Python, Go, and Cloud Infra.",
        )
        self.mock_ai.enqueue_response("not valid json response")
        with self.assertRaises(DocumentExtractionError):
            self.service.extract_from_document_with_report(
                user_id=1,
                document_id=cv_doc.id or 1,
            )
        failed_cv = self.doc_service.get_document(cv_doc.id or 1, user_id=1)
        self.assertEqual(failed_cv.extraction_status, "failed")

        self.mock_ai.enqueue_response(
            '{"items": ['
            '{"name": "Python", "category": "language", "level": "expert", "description": "6 years backend"},'
            '{"name": "Go", "category": "language", "level": "intermediate", "description": "Microservices"}'
            ']}'
        )
        report = self.service.extract_from_document_with_report(
            user_id=1,
            document_id=cv_doc.id or 1,
        )
        succeeded_cv = self.doc_service.get_document(cv_doc.id or 1, user_id=1)
        self.assertEqual(succeeded_cv.extraction_status, "extracted")
        self.assertIsNone(succeeded_cv.extraction_error)
        self.assertEqual(succeeded_cv.extracted_item_count, 1)
        self.assertEqual([i.name for i in report.extracted_items], ["Go"])
        self.assertEqual(len(report.potential_conflicts), 1)
        self.assertEqual(report.potential_conflicts[0].name, "Python")
        # Confirmed item must NEVER be silently overwritten
        confirmed_python = self.service.get_profile(1).confirmed_items[0]
        self.assertEqual(confirmed_python.level, "beginner")

    def test_profile_intelligence_completeness_quality_and_activity_tracking(self) -> None:
        self.service.update_bio(1, "Backend software engineer specializing in resilient APIs.")
        # Adding redundant skills must not artificially inflate section-based completeness
        for idx, tech in enumerate(["FastAPI", "Flask", "Django"]):
            self.service.add_item(
                user_id=1,
                name=tech,
                category="technology",
                level="advanced",
                is_confirmed=True,
            )
        # Historical completed experience (not flagged outdated) + current role + past-due goal + unconfirmed conflicting draft
        self.service.add_item(
            user_id=1,
            name="Intern Developer",
            category="experience",
            organization="OldCorp",
            start_date="2020-06",
            end_date="2020-09",
            is_current=False,
            description="Built internal CLI tools.",
            status="completed",
            is_confirmed=True,
        )
        self.service.add_item(
            user_id=1,
            name="Staff Engineer",
            category="experience",
            organization="Acme",
            start_date="2025-01",
            is_current=True,
            description="Lead core APIs.",
            is_confirmed=True,
        )
        self.service.add_item(
            user_id=1,
            name="Pass CKA Exam",
            category="goal",
            status="active",
            end_date="2024-12",
            is_confirmed=True,
        )
        # Unconfirmed item using alias ('Postgres' vs confirmed 'PostgreSQL') with differing level
        self.service.add_item(
            user_id=1,
            name="PostgreSQL",
            category="technology",
            level="advanced",
            is_confirmed=True,
        )
        self.service.add_item(
            user_id=1,
            name="Postgres",
            category="skill",
            level="beginner",
            is_confirmed=False,
            source_type="document",
            source_id=1,
        )

        intel = self.service.get_intelligence(user_id=1)
        # Summary, Skills, Experience, Goals covered (Projects & Education missing -> 4/6 = 67%)
        self.assertEqual(intel.completeness.total_sections, 6)
        self.assertEqual(intel.completeness.strong_sections, 4)
        self.assertEqual(intel.completeness.missing_sections, 2)
        self.assertEqual(intel.completeness.score, 67)

        # Past historical experience vs current roles tracked separately
        self.assertGreaterEqual(intel.timeline.historical_count, 1)
        self.assertGreaterEqual(intel.timeline.current_count, 1)

        kinds = {s.kind for s in intel.suggestions}
        self.assertIn("conflict", kinds)
        self.assertIn("needs_update", kinds)
        # Ensure historical completed internship itself is NOT flagged as needs_update
        update_titles = [s.title for s in intel.suggestions if s.kind == "needs_update"]
        self.assertFalse(any("Intern Developer" in t for t in update_titles))
        self.assertTrue(any("Pass CKA Exam" in t for t in update_titles))

        # Meaningful user-facing activities logged cleanly
        event_types = {a.event_type for a in intel.activities}
        self.assertIn("bio_updated", event_types)
        self.assertIn("item_added", event_types)

    def test_ai_mentor_context_separates_current_historical_confirmed_and_goals(self) -> None:
        from masar.container import build_conversation_service

        self.service.add_item(1, "Python", "language", level="expert", is_confirmed=True)
        self.service.add_item(
            1,
            "Current Role",
            "experience",
            organization="NowCo",
            is_current=True,
            is_confirmed=True,
        )
        self.service.add_item(
            1,
            "Past Internship",
            "experience",
            organization="ThenCo",
            start_date="2021-01",
            end_date="2021-06",
            is_current=False,
            status="completed",
            is_confirmed=True,
        )
        self.service.add_item(1, "Learn Rust", "goal", status="active", is_confirmed=True)
        self.service.add_item(
            1,
            "Terraform",
            "technology",
            level="beginner",
            is_confirmed=False,
            source_type="document",
            source_id=1,
        )

        conv_service = build_conversation_service(
            storage_type="in_memory",
            ai_service=self.ai_service,
            document_repository=self.doc_repo,
            profile_repository=self.profile_repo,
        )
        ctx = conv_service._build_user_context(user_id=1)
        self.assertIn("Current Roles, Active Projects & Ongoing Education (Confirmed):", ctx)
        self.assertIn("Previous Experience & Completed Projects / Education (Confirmed Historical Background):", ctx)
        self.assertIn("Saved Profile Career Goals", ctx)
        self.assertIn("awaiting user confirmation (excluded from verified background", ctx)
        self.assertNotIn("Terraform", ctx)


if __name__ == "__main__":
    unittest.main()
