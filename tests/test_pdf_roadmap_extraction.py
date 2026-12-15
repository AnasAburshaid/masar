"""Tests for Issue #101: Improved multi-page PDF, table, checkbox, and structured roadmap extraction."""

import io
import unittest
import zlib

from fastapi.testclient import TestClient

from masar.application.services.document_extractor import (
    extract_pages_from_bytes,
    extract_text_from_bytes,
    normalize_extracted_line,
)
from masar.application.services.document_structure_extractor import (
    extract_structured_document_from_bytes,
    parse_structured_roadmap,
)
from masar.config.settings import Settings
from masar.presentation.api.app import create_app


def _escape_pdf_literal(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_multipage_pdf(pages_ops: list[list[tuple[int, int, str]]]) -> bytes:
    """Build a valid multi-page PDF where each line can specify (x, y, text) coordinates."""
    # Objects:
    # 1: Catalog
    # 2: Pages
    # 3: Font Helvetica
    # Then for each page i (0..N-1): page_obj = 4 + 2*i, content_obj = 5 + 2*i
    objects: list[bytes] = []
    num_pages = len(pages_ops)
    page_ids = [4 + 2 * i for i in range(num_pages)]

    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {num_pages} >>\nendobj\n".encode("ascii"))
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")

    for i, lines in enumerate(pages_ops):
        p_id = 4 + 2 * i
        c_id = 5 + 2 * i
        stream_cmds = ["BT", "/F1 11 Tf"]
        for x, y, line_text in lines:
            escaped = _escape_pdf_literal(line_text)
            stream_cmds.append(f"1 0 0 1 {x} {y} Tm ({escaped}) Tj")
        stream_cmds.append("ET")
        raw_stream = "\n".join(stream_cmds).encode("latin-1", errors="replace")
        compressed = zlib.compress(raw_stream)

        objects.append(
            f"{p_id} 0 obj\n"
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Contents {c_id} 0 R /Resources << /Font << /F1 3 0 R >> >> >>\n"
            f"endobj\n".encode("ascii")
        )
        objects.append(
            f"{c_id} 0 obj\n<< /Length {len(compressed)} /Filter /FlateDecode >>\nstream\n".encode("ascii")
            + compressed
            + b"\nendstream\nendobj\n"
        )

    buf = io.BytesIO()
    buf.write(b"%PDF-1.4\n")
    offsets: list[int] = [0]
    for obj in objects:
        offsets.append(buf.tell())
        buf.write(obj)

    xref_pos = buf.tell()
    total_objs = len(objects) + 1
    buf.write(f"xref\n0 {total_objs}\n".encode("ascii"))
    buf.write(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        buf.write(f"{offset:010d} 00000 n \n".encode("ascii"))
    buf.write(f"trailer\n<< /Size {total_objs} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF".encode("ascii"))
    return buf.getvalue()


class TestPdfRoadmapExtraction(unittest.TestCase):
    """Verify multi-page layout PDF parsing, tables, checkboxes, explanations, and warnings."""

    def test_line_normalization_preserves_checkboxes_and_columns(self) -> None:
        self.assertEqual(normalize_extracted_line("☐ Learn async IO"), "[ ] Learn async IO")
        self.assertEqual(normalize_extracted_line("☑ Completed setup"), "[x] Completed setup")
        self.assertEqual(
            normalize_extracted_line("Week 1          FastAPI Foundations          8 hrs"),
            "Week 1 | FastAPI Foundations | 8 hrs",
        )

    def test_multipage_roadmap_pdf_extraction_preserves_hierarchy_and_details(self) -> None:
        page1: list[tuple[int, int, str]] = [
            (72, 750, "Backend Engineering Career Roadmap"),
            (72, 730, "A practical program covering clean architecture, databases, and cloud APIs."),
            (72, 710, "Estimated Duration: 8 weeks"),
            (72, 690, "Goals:"),
            (84, 675, "- Build production-ready Python REST services"),
            (84, 660, "- Master PostgreSQL schema migrations and testing"),
            (72, 640, "Expected Outcomes:"),
            (84, 625, "- Deploy 2 portfolio backend projects"),
            (72, 600, "Weekly Study Schedule:"),
            (72, 585, "Week 1-2"),
            (220, 585, "Clean Architecture & SQLAlchemy"),
            (450, 585, "10 hrs/week"),
            (72, 565, "Phase 1: Core Architecture & Persistence (Weeks 1-3)"),
            (72, 545, "Why it matters: Decoupled layers let APIs evolve safely without rewrites."),
            (72, 525, "Learning Objectives:"),
            (84, 510, "- Design pure domain models without ORM coupling"),
            (72, 490, "Priorities: Domain modeling before endpoint routing"),
            (72, 470, "Module 1: Layered Architecture & Repositories"),
            (72, 455, "Separates domain rules from SQLAlchemy models and HTTP controllers."),
            (84, 440, "[ ] Implement repository interfaces with strict typing"),
            (84, 425, "[x] Isolate domain exceptions from FastAPI handlers"),
        ]
        page2: list[tuple[int, int, str]] = [
            (72, 740, "Phase 2: APIs, Auth & Deployment (Weeks 4-8)"),
            (72, 720, "Why it matters: Production services require secure auth and containerized runs."),
            (72, 700, "Project 1: Developer Task Tracker API"),
            (72, 685, "Build a multi-user API backed by PostgreSQL and Docker."),
            (72, 665, "Requirements:"),
            (84, 650, "[ ] JWT authentication with password hashing"),
            (84, 635, "[ ] Role/ownership enforcement on all endpoints"),
            (72, 615, "Deliverables:"),
            (84, 600, "- Dockerfile and Alembic migrations"),
            (72, 580, "Technologies: Python, FastAPI, PostgreSQL, Docker, Alembic"),
            (72, 555, "Milestones:"),
            (84, 540, "- Zero mypy strict errors across backend codebase"),
            (72, 520, "Job Readiness Criteria:"),
            (84, 505, "- Explain N+1 queries and transaction isolation confidently"),
            (72, 485, "Recommendations: Write unit and integration tests for every endpoint."),
        ]

        pdf_bytes = build_multipage_pdf([page1, page2])
        file_type, pages = extract_pages_from_bytes(pdf_bytes, "backend_roadmap.pdf")
        self.assertEqual(file_type, "pdf")
        self.assertEqual(len(pages), 2)

        structured = extract_structured_document_from_bytes(pdf_bytes, "backend_roadmap.pdf")
        self.assertEqual(structured.page_count, 2)
        self.assertEqual(structured.title, "Backend Engineering Career Roadmap")
        self.assertIn("clean architecture", structured.description.lower())
        self.assertEqual(structured.estimated_duration, "8 weeks")
        self.assertEqual(len(structured.goals), 2)
        self.assertEqual(structured.expected_outcomes, ["Deploy 2 portfolio backend projects"])
        self.assertEqual(len(structured.schedule_entries), 1)
        self.assertEqual(structured.schedule_entries[0].period, "Week 1-2")
        self.assertEqual(structured.schedule_entries[0].hours, "10 hrs/week")

        # Phases preserved in exact order
        self.assertEqual(len(structured.phases), 2)
        p1, p2 = structured.phases
        self.assertEqual(p1.order, 1)
        self.assertIn("Core Architecture", p1.title)
        self.assertEqual(p1.duration, "Weeks 1-3")
        self.assertIn("Decoupled layers", p1.explanation)
        self.assertIn("Design pure domain models without ORM coupling", p1.learning_objectives)
        self.assertIn("Domain modeling before endpoint routing", p1.priorities)

        # Module, explanation, and checklists
        self.assertEqual(len(p1.topics), 1)
        m1 = p1.topics[0]
        self.assertEqual(m1.title, "Layered Architecture & Repositories")
        self.assertIn("Separates domain rules", m1.description)
        self.assertEqual(len(m1.checklist), 2)
        self.assertFalse(m1.checklist[0].checked)
        self.assertTrue(m1.checklist[1].checked)

        # Phase 2 practical project & requirements/deliverables/technologies
        self.assertEqual(p2.order, 2)
        self.assertEqual(len(p2.projects), 1)
        proj = p2.projects[0]
        self.assertEqual(proj.title, "Developer Task Tracker API")
        self.assertIn("PostgreSQL and Docker", proj.description)
        self.assertEqual(len(proj.requirements), 2)
        self.assertIn("Dockerfile and Alembic migrations", proj.deliverables)
        self.assertIn("FastAPI", structured.technologies)
        self.assertIn("Docker", structured.technologies)
        self.assertIn("Zero mypy strict errors across backend codebase", structured.milestones)
        self.assertTrue(structured.job_readiness_criteria)
        self.assertTrue(structured.recommendations)

    def test_ambiguous_or_unformatted_document_preserves_content_with_warning(self) -> None:
        raw_text = (
            "Software Craftsmanship Essay\n\n"
            "Writing maintainable systems requires clear boundaries and pragmatic testing.\n"
            "Keep domain logic decoupled from delivery transport."
        )
        structured = parse_structured_roadmap(raw_text, filename="essay.md")
        self.assertEqual(structured.title, "Software Craftsmanship Essay")
        self.assertEqual(structured.phases, [])
        self.assertTrue(structured.warnings)
        self.assertIn("clear boundaries", structured.description)
        self.assertTrue(structured.raw_sections)

    def test_scanned_image_pdf_handled_safely(self) -> None:
        scanned_pdf = build_multipage_pdf([[]])  # Valid PDF with 1 empty/non-text page
        file_type, text = extract_text_from_bytes(scanned_pdf, "scanned.pdf")
        self.assertEqual(file_type, "pdf")
        self.assertIn("scanned", text.lower())
        structured = parse_structured_roadmap(text, filename="scanned.pdf")
        self.assertEqual(structured.title, "Scanned")
        self.assertTrue(structured.warnings)

    def test_api_document_structure_endpoint_does_not_create_journeys(self) -> None:
        app = create_app(Settings(storage_type="in_memory", environment="testing"))
        client = TestClient(app)

        md_bytes = (
            b"# Cloud DevOps Track\n"
            b"Estimated Duration: 6 weeks\n\n"
            b"## Phase 1: Containers (Weeks 1-2)\n"
            b"Why it matters: Consistent runtime environments.\n"
            b"### Module 1: Docker Basics\n"
            b"Learn multi-stage Docker builds.\n"
            b"- [ ] Write slim Dockerfile\n"
            b"Project 1: Containerized Worker\n"
            b"Requirements:\n"
            b"- [ ] Healthcheck endpoint\n"
        )
        upload_resp = client.post(
            "/documents/upload",
            files={"file": ("devops_roadmap.md", md_bytes, "text/markdown")},
        )
        self.assertEqual(upload_resp.status_code, 201)
        doc_id = upload_resp.json()["id"]

        struct_resp = client.get(f"/documents/{doc_id}/structure")
        self.assertEqual(struct_resp.status_code, 200)
        data = struct_resp.json()
        self.assertEqual(data["title"], "Cloud DevOps Track")
        self.assertEqual(len(data["phases"]), 1)
        self.assertEqual(data["phases"][0]["topics"][0]["title"], "Docker Basics")
        self.assertEqual(data["phases"][0]["projects"][0]["title"], "Containerized Worker")

        # Verify Issue #101 did not create any learning journeys in DB
        journeys_resp = client.get("/journeys")
        self.assertEqual(journeys_resp.status_code, 200)
        self.assertEqual(journeys_resp.json(), [])
