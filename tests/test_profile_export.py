"""Unit and API integration tests for Knowledge Profile PDF export, ordering, grouping, and layout."""

from datetime import datetime, timezone
import io
import unittest

from fastapi.testclient import TestClient
import pypdf

from masar.application.services.ai_service import AIService
from masar.application.services.profile_export_rules import (
    canonical_display_key,
    clean_stale_education_highlight,
    deduplicate_and_group_skills,
    derive_record_status,
    format_skill_display_name,
    timeline_sort_key,
)
from masar.application.services.profile_export_service import (
    ProfileExportService,
    build_export_filename,
    extract_links_from_text,
    format_timeframe,
)
from masar.application.services.profile_service import ProfileService
from masar.config.settings import Settings
from masar.domain.models.document import Document
from masar.domain.models.profile import ProfileItem
from masar.domain.models.user import User
from masar.infrastructure.ai import MockAIProvider
from masar.infrastructure.pdf import FpdfProfilePdfRenderer
from masar.infrastructure.repositories.in_memory.document_repository import (
    InMemoryDocumentRepository,
)
from masar.infrastructure.repositories.in_memory.profile_repository import (
    InMemoryProfileRepository,
)
from masar.presentation.api.app import create_app


def _extract_pdf_text_and_uris(pdf_bytes: bytes) -> tuple[list[str], set[str]]:
    """Parse generated PDF bytes with pypdf and return per-page text and clickable URIs."""
    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    pages_text: list[str] = []
    uris: set[str] = set()
    for page in reader.pages:
        pages_text.append(page.extract_text() or "")
        annots = page.get("/Annots") or []
        for annot in annots:
            annot_obj = annot.get_object()
            action = annot_obj.get("/A")
            if action and "/URI" in action:
                uris.add(str(action["/URI"]))
    return pages_text, uris


class TestProfileExportRules(unittest.TestCase):
    """Pure unit tests for skill deduplication, domain grouping, ordering, and status derivation."""

    def test_deduplication_and_domain_grouping_merges_variants_and_sorts_by_level(self) -> None:
        self.assertEqual(canonical_display_key("Microsoft SQL Server"), canonical_display_key("SQL Server"))
        self.assertEqual(canonical_display_key("Oracle SQL"), canonical_display_key("Oracle"))
        self.assertEqual(
            canonical_display_key("C# - Object-Oriented Programming"),
            canonical_display_key("Object-Oriented Programming"),
        )
        self.assertEqual(canonical_display_key("LLM Integration"), canonical_display_key("LLM API Integration"))

        items = [
            ProfileItem(user_id=1, category="skill", name="SQL", level="beginner", is_confirmed=True),
            ProfileItem(user_id=1, category="language", name="SQL", level="advanced", is_confirmed=True),
            ProfileItem(user_id=1, category="language", name="Arabic", level="expert", is_confirmed=True),
            ProfileItem(user_id=1, category="language", name="Python", level="intermediate", is_confirmed=True),
            ProfileItem(user_id=1, category="technology", name="SQL Server", level="intermediate", is_confirmed=True),
            ProfileItem(
                user_id=1,
                category="technology",
                name="Microsoft SQL Server",
                level="advanced",
                description="Enterprise RDBMS and indexing.",
                is_confirmed=True,
            ),
            ProfileItem(user_id=1, category="technology", name="Oracle", level="beginner", is_confirmed=True),
            ProfileItem(user_id=1, category="technology", name="Oracle SQL", level="intermediate", is_confirmed=True),
            ProfileItem(user_id=1, category="skill", name="Object-Oriented Programming", level="intermediate", is_confirmed=True),
            ProfileItem(
                user_id=1,
                category="skill",
                name="C# - Object-Oriented Programming",
                level="advanced",
                description="Core OOP paradigm.",
                is_confirmed=True,
            ),
            ProfileItem(user_id=1, category="skill", name="LLM Integration", level="intermediate", is_confirmed=True),
            ProfileItem(user_id=1, category="technology", name="LLM API Integration", level="beginner", is_confirmed=True),
            ProfileItem(user_id=1, category="technology", name="Docker", level="intermediate", is_confirmed=True),
            ProfileItem(user_id=1, category="technology", name="Visual Studio", level="advanced", is_confirmed=True),
            ProfileItem(user_id=1, category="technology", name="React", level="intermediate", is_confirmed=True),
        ]

        grouped = deduplicate_and_group_skills(items)

        # Spoken and Programming languages must be cleanly separated; SQL deduplicated globally
        self.assertEqual([i.name for i in grouped["Spoken Languages"]], ["Arabic"])
        self.assertEqual([i.name for i in grouped["Programming Languages"]], ["SQL", "Python"])
        self.assertEqual(grouped["Programming Languages"][0].level, "advanced")

        # SQL Server/Microsoft SQL Server and Oracle/Oracle SQL merged under Databases & Data
        db_names = [i.name for i in grouped["Databases & Data"]]
        self.assertEqual(db_names, ["Microsoft SQL Server", "Oracle SQL"])
        self.assertEqual(grouped["Databases & Data"][0].level, "advanced")

        # OOP variants merged cleanly under Backend & Architecture
        self.assertEqual([i.name for i in grouped["Backend & Architecture"]], ["Object-Oriented Programming"])
        self.assertEqual(grouped["Backend & Architecture"][0].level, "advanced")

        # LLM Integration / LLM API Integration merged under AI / LLM Engineering
        self.assertEqual([i.name for i in grouped["AI / LLM Engineering"]], ["LLM Integration"])
        self.assertEqual(grouped["AI / LLM Engineering"][0].level, "intermediate")

        # DevOps, Cloud & Tools sorted strictly Advanced -> Intermediate
        self.assertEqual([i.name for i in grouped["DevOps, Cloud & Tools"]], ["Visual Studio", "Docker"])
        self.assertEqual([i.name for i in grouped["Frontend & Web"]], ["React"])

    def test_projects_sort_in_progress_first_then_reverse_chronological(self) -> None:
        ref = datetime(2026, 12, 20, tzinfo=timezone.utc).date()
        dvld = ProfileItem(
            user_id=1,
            category="project",
            name="DVLD Project",
            duration="April 2026 - June 2026",
            status="completed",
            is_confirmed=True,
        )
        stockly = ProfileItem(
            user_id=1,
            category="project",
            name="Stockly",
            duration="June 2026 - September 2026",
            status="completed",
            is_confirmed=True,
        )
        masar = ProfileItem(
            user_id=1,
            category="project",
            name="Masar",
            duration="October 2026 - Present",
            status="in_progress",
            is_confirmed=True,
        )
        univ = ProfileItem(
            user_id=1,
            category="project",
            name="Smart Integrated University System",
            duration="October 2025 - January 2026 (4 months)",
            is_confirmed=True,
        )
        bank = ProfileItem(
            user_id=1,
            category="project",
            name="Bank Management System",
            duration="September 2025 - October 2025 (2 months)",
            is_confirmed=True,
        )

        ordered = sorted(
            [bank, dvld, univ, stockly, masar],
            key=lambda i: timeline_sort_key(i, reference_date=ref),
        )
        self.assertEqual(
            [i.name for i in ordered],
            [
                "Masar",
                "Stockly",
                "DVLD Project",
                "Smart Integrated University System",
                "Bank Management System",
            ],
        )

    def test_status_derivation_handles_past_and_future_education_dates(self) -> None:
        dec_2026 = datetime(2026, 12, 20, tzinfo=timezone.utc).date()
        mar_2026 = datetime(2026, 3, 15, tzinfo=timezone.utc).date()

        bsc = ProfileItem(
            user_id=1,
            category="education",
            name="B.Sc. in Software Engineering",
            duration="October 2022 - June 2026",
            status="in_progress",
            highlights=["Graduation expected June 2026"],
            is_confirmed=True,
        )
        self.assertEqual(derive_record_status(bsc, reference_date=dec_2026), "Graduated")
        self.assertEqual(
            clean_stale_education_highlight(
                "Graduation expected June 2026",
                item=bsc,
                reference_date=dec_2026,
            ),
            "Graduated June 2026",
        )
        self.assertEqual(derive_record_status(bsc, reference_date=mar_2026), "In Progress")


class TestProfileExportServiceAndRenderer(unittest.TestCase):
    """Tests for link extraction, section hiding, and multi-page PDF rendering."""

    def setUp(self) -> None:
        self.profile_repo = InMemoryProfileRepository()
        self.doc_repo = InMemoryDocumentRepository()
        self.ai_service = AIService(MockAIProvider())
        self.profile_service = ProfileService(
            profile_repository=self.profile_repo,
            ai_service=self.ai_service,
            document_repository=self.doc_repo,
        )
        self.renderer = FpdfProfilePdfRenderer()
        self.export_service = ProfileExportService(
            profile_service=self.profile_service,
            document_repository=self.doc_repo,
            pdf_renderer=self.renderer,
        )
        self.user = User(
            id=1,
            email="amjad.dev@example.com",
            hashed_password="hashed-password",
        )
        self.fixed_now = datetime(2026, 12, 20, 12, 0, tzinfo=timezone.utc)

    def test_extract_links_handles_markdown_bare_domains_and_ignores_xml_noise(self) -> None:
        text = (
            "Follow [My Site](https://amjad.dev/work), GitHub: github.com/amjaddev, "
            "LinkedIn (https://www.linkedin.com/in/amjad-dev/), "
            "and ignore http://www.w3.org/2000/svg."
        )
        links = extract_links_from_text(text, default_label="Website")
        urls = [link.url for link in links]
        labels = {link.url: link.label for link in links}

        self.assertIn("https://amjad.dev/work", urls)
        self.assertIn("https://github.com/amjaddev", urls)
        self.assertIn("https://www.linkedin.com/in/amjad-dev/", urls)
        self.assertNotIn("http://www.w3.org/2000/svg", urls)
        self.assertEqual(labels["https://amjad.dev/work"], "My Site")
        self.assertEqual(labels["https://github.com/amjaddev"], "GitHub")
        self.assertEqual(labels["https://www.linkedin.com/in/amjad-dev/"], "LinkedIn")
        self.assertEqual(build_export_filename("amjad.dev@example.com"), "amjad-dev-knowledge-profile.pdf")

    def test_empty_profile_produces_single_page_pdf_without_empty_sections(self) -> None:
        pdf_bytes, filename = self.export_service.export_pdf(user=self.user, generated_at=self.fixed_now)
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
        self.assertEqual(filename, "amjad-dev-knowledge-profile.pdf")

        pages_text, uris = _extract_pdf_text_and_uris(pdf_bytes)
        self.assertEqual(len(pages_text), 1)
        self.assertIn("Amjad Dev", pages_text[0])
        self.assertIn("Generated by Masar", pages_text[0])
        self.assertIn("Page 1 of 1", pages_text[0])
        self.assertIn("No confirmed Knowledge Profile entries", pages_text[0])
        self.assertNotIn("Professional Experience", pages_text[0])
        self.assertNotIn("Projects", pages_text[0])
        self.assertNotIn("Education & Certifications", pages_text[0])
        self.assertIn("mailto:amjad.dev@example.com", uris)

    def test_partial_profile_hides_missing_sections_and_unconfirmed_items(self) -> None:
        self.profile_service.update_bio(
            user_id=1,
            bio="Systems developer focused on Python backends across distributed services and async queues.",
        )
        self.profile_service.add_item(
            user_id=1,
            category="skill",
            name="Clean Architecture",
            level="advanced",
            is_confirmed=True,
        )
        self.profile_service.add_item(
            user_id=1,
            category="project",
            name="Secret Unconfirmed Project",
            is_confirmed=False,
        )

        pdf_bytes, _ = self.export_service.export_pdf(user=self.user, generated_at=self.fixed_now)
        pages_text, _ = _extract_pdf_text_and_uris(pdf_bytes)
        full_text = "\n".join(pages_text)

        self.assertIn("Systems developer focused on Python backends", full_text)
        self.assertIn("Skills at a Glance", full_text)
        self.assertIn("Detailed Skills", full_text)
        self.assertIn("Clean Architecture", full_text)
        self.assertNotIn("Professional Experience", full_text)
        self.assertNotIn("Projects", full_text)
        self.assertNotIn("Secret Unconfirmed Project", full_text)
        self.assertNotIn("Education & Certifications", full_text)

    def test_multipage_profile_export_preserves_order_links_and_page_numbers(self) -> None:
        self.profile_service.update_bio(
            user_id=1,
            bio=(
                "Backend & AI Platform Engineer building resilient distributed APIs, "
                "developer tooling, and telemetry systems. GitHub: https://github.com/amjaddev "
                "— Portfolio: https://amjad.dev"
            ),
        )
        self.doc_repo.add(
            Document(
                user_id=1,
                filename="resume.pdf",
                file_type="pdf",
                file_size_bytes=2048,
                extracted_text="LinkedIn: https://www.linkedin.com/in/amjad-dev",
            )
        )

        for name, level in [
            ("Clean Architecture", "expert"),
            ("API Security", "advanced"),
            ("Observability", "advanced"),
        ]:
            self.profile_service.add_item(
                user_id=1, category="skill", name=name, level=level, is_confirmed=True
            )
        for name, level in [
            ("FastAPI", "expert"),
            ("PostgreSQL", "advanced"),
            ("Redis", "intermediate"),
            ("Docker", "advanced"),
        ]:
            self.profile_service.add_item(
                user_id=1, category="technology", name=name, level=level, is_confirmed=True
            )
        for name, level in [("Python", "expert"), ("TypeScript", "advanced"), ("Arabic", "expert")]:
            self.profile_service.add_item(
                user_id=1, category="language", name=name, level=level, is_confirmed=True
            )

        for idx in range(1, 5):
            self.profile_service.add_item(
                user_id=1,
                category="experience",
                name=f"Senior Backend Engineer {idx}",
                organization=f"CloudScale Systems {idx}",
                role="Platform Architecture",
                start_date=f"Jan 202{idx}",
                end_date="" if idx == 4 else f"Dec 202{idx}",
                is_current=(idx == 4),
                description=f"Designed and operated multi-region API services for team {idx}.",
                highlights=[
                    f"Reduced database lock contention by 65% across service cluster {idx}.",
                    f"Eliminated N+1 query bottlenecks across reporting pipelines in milestone {idx}.",
                ],
                tools_used=["Python", "FastAPI", "PostgreSQL", "OpenTelemetry"],
                is_confirmed=True,
            )

        for idx in range(1, 6):
            self.profile_service.add_item(
                user_id=1,
                category="project",
                name=f"Masar Engine Module {idx}",
                organization="Open Source",
                role="Lead Maintainer",
                start_date=f"Jan 202{min(idx, 6)}",
                end_date="" if idx == 5 else f"Jun 202{min(idx, 6)}",
                is_current=(idx == 5),
                description=(
                    f"Telemetry and workflow automation engine {idx}. "
                    f"Repository: https://github.com/amjaddev/masar-module-{idx} "
                    f"and docs: https://docs.amjad.dev/module-{idx}"
                ),
                highlights=[
                    f"Implemented asynchronous execution queue for module {idx}.",
                    f"Built full integration test suite for module {idx}.",
                ],
                tools_used=["Python", "TypeScript", "Next.js", "SQLAlchemy"],
                is_confirmed=True,
            )

        self.profile_service.add_item(
            user_id=1,
            category="education",
            name="B.Sc. in Software Engineering",
            organization="Jordan University of Science & Technology",
            role="Distributed Systems Specialization",
            start_date="2018",
            end_date="2022",
            status="in_progress",
            description="Graduated with honors; thesis on fault-tolerant message brokers.",
            is_confirmed=True,
        )

        pdf_bytes, filename = self.export_service.export_pdf(user=self.user, generated_at=self.fixed_now)
        self.assertEqual(filename, "amjad-dev-knowledge-profile.pdf")

        pages_text, uris = _extract_pdf_text_and_uris(pdf_bytes)
        total_pages = len(pages_text)
        self.assertGreaterEqual(total_pages, 2)

        for page_num, page_text in enumerate(pages_text, start=1):
            self.assertIn("Generated by Masar", page_text)
            self.assertIn(f"Page {page_num} of {total_pages}", page_text)

        # Skills at a Glance and Projects start cleanly on Page 1
        self.assertIn("Skills at a Glance", pages_text[0])
        self.assertIn("Projects", pages_text[0])

        combined = "\n".join(pages_text)
        for expected_heading in (
            "Summary",
            "Skills at a Glance",
            "Projects",
            "Professional Experience",
            "Education & Certifications",
            "Detailed Skills",
            "Programming Languages",
            "Spoken Languages",
        ):
            self.assertIn(expected_heading, combined)

        # Stale 'in_progress' on 2022 education is corrected to Graduated
        self.assertIn("Graduated", combined)
        self.assertIn("https://github.com/amjaddev", uris)
        self.assertIn("https://www.linkedin.com/in/amjad-dev", uris)
        self.assertIn("https://amjad.dev", uris)
        self.assertIn("https://github.com/amjaddev/masar-module-1", uris)
        self.assertIn("https://docs.amjad.dev/module-5", uris)

    def test_display_deduplication_dates_and_capitalization(self) -> None:
        self.assertEqual(format_skill_display_name("CRUD operations"), "CRUD Operations")
        self.assertEqual(
            format_skill_display_name("role-based access control"),
            "Role-Based Access Control",
        )
        self.assertEqual(format_skill_display_name("Next.js"), "Next.js")
        self.assertEqual(format_skill_display_name("ASP.NET Core"), "ASP.NET Core")

        exp_with_dup_dates = ProfileItem(
            user_id=1,
            category="experience",
            name="Software Intern",
            start_date="March 2026",
            end_date="June 2026",
            duration="March 2026 - June 2026 (3 months)",
            is_confirmed=True,
        )
        self.assertEqual(
            format_timeframe(exp_with_dup_dates),
            "March 2026 - June 2026 (3 months)",
        )

        self.profile_repo.add_item(
            ProfileItem(
                user_id=1,
                category="technology",
                name="Next.js",
                level="advanced",
                description="App Router and Server Components.",
                is_confirmed=True,
            )
        )
        self.profile_repo.add_item(
            ProfileItem(
                user_id=1,
                category="technology",
                name="NextJS",
                level="intermediate",
                is_confirmed=True,
            )
        )
        self.profile_repo.add_item(
            ProfileItem(
                user_id=1,
                category="project",
                name="Masar Web",
                tools_used=["Next.js", "NextJS", "React", "React.js"],
                is_confirmed=True,
            )
        )

        doc = self.export_service.build_export_document(user=self.user, generated_at=self.fixed_now)
        tech_names = [e.name for g in doc.detailed_skill_groups for e in g.items]
        self.assertEqual(tech_names.count("Next.js"), 1)
        self.assertNotIn("NextJS", tech_names)
        self.assertEqual(doc.projects[0].tools_used, ["Next.js", "React"])


class TestProfileExportAPI(unittest.TestCase):
    """Integration tests for GET /profile/export/pdf endpoint."""

    def setUp(self) -> None:
        self.settings = Settings(
            storage_type="in_memory",
            ai_provider="mock",
            strict_auth=True,
            jwt_secret_key="b" * 32,
        )
        self.app = create_app(self.settings)
        self.client = TestClient(self.app)

        self.client.post(
            "/auth/register",
            json={"email": "alice@example.com", "password": "Password123!"},
        )
        self.headers_a = {
            "Authorization": f"Bearer {self.client.post('/auth/login', json={'email': 'alice@example.com', 'password': 'Password123!'}).json()['access_token']}"
        }

        self.client.post(
            "/auth/register",
            json={"email": "bob@example.com", "password": "Password123!"},
        )
        self.headers_b = {
            "Authorization": f"Bearer {self.client.post('/auth/login', json={'email': 'bob@example.com', 'password': 'Password123!'}).json()['access_token']}"
        }

    def test_export_pdf_requires_authentication(self) -> None:
        res = self.client.get("/profile/export/pdf")
        self.assertEqual(res.status_code, 401)

    def test_export_pdf_endpoint_returns_valid_pdf_and_isolates_users(self) -> None:
        self.client.put(
            "/profile/bio",
            json={"bio": "Alice profile bio with https://github.com/alice-secret across distributed systems."},
            headers=self.headers_a,
        )
        self.client.post(
            "/profile/items",
            json={
                "name": "Alice Exclusive Project",
                "category": "project",
                "description": "Repo at https://github.com/alice-secret/core",
                "is_confirmed": True,
            },
            headers=self.headers_a,
        )
        self.client.put(
            "/profile/bio",
            json={"bio": "Bob backend profile"},
            headers=self.headers_b,
        )

        res_a = self.client.get("/profile/export/pdf", headers=self.headers_a)
        self.assertEqual(res_a.status_code, 200)
        self.assertEqual(res_a.headers["content-type"], "application/pdf")
        self.assertIn(
            'filename="alice-knowledge-profile.pdf"',
            res_a.headers["content-disposition"],
        )
        pages_a, uris_a = _extract_pdf_text_and_uris(res_a.content)
        text_a = "\n".join(pages_a)
        self.assertIn("Alice Exclusive Project", text_a)
        self.assertNotIn("Bob backend profile", text_a)
        self.assertIn("https://github.com/alice-secret/core", uris_a)

        res_b = self.client.get("/profile/export/pdf", headers=self.headers_b)
        self.assertEqual(res_b.status_code, 200)
        pages_b, uris_b = _extract_pdf_text_and_uris(res_b.content)
        text_b = "\n".join(pages_b)
        self.assertIn("Bob backend profile", text_b)
        self.assertNotIn("Alice Exclusive Project", text_b)
        self.assertNotIn("https://github.com/alice-secret", uris_b)
