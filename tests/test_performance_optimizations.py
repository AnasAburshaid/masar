"""Performance, query-count, concurrency, and isolation regression tests (Issue #149)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
import tempfile
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import event

from masar.config.settings import Settings
from masar.container import (
    build_assessment_repository,
    build_container,
    build_learning_objective_service,
    build_notification_repository,
    build_profile_service,
    build_project_requirement_service,
    build_revision_repository,
    build_user_service,
)
from masar.domain.models import (
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    AttemptAnswer,
    Flashcard,
    RevisionSchedule,
)
from masar.infrastructure.database.session import Base, get_engine
from masar.infrastructure.storage.json_storage import JsonStorage
from masar.presentation.api.app import create_app


def _seed_sqlite_dataset(db_path: Path) -> tuple[Settings, dict[str, int]]:
    db_url = f"sqlite:///{db_path.as_posix()}"
    settings = Settings(
        storage_type="database",
        database_url=db_url,
        data_file=db_path.with_suffix(".unused.json"),
        environment="testing",
        ai_provider="mock",
        enable_background_revision_worker=False,
    )
    engine = get_engine(db_url)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    user_service = build_user_service(settings=settings)
    u1 = user_service.register_user("perf.one@masar.local", "Password123!")
    u2 = user_service.register_user("perf.two@masar.local", "Password123!")
    assert u1.id and u2.id

    assessment_repo = build_assessment_repository(settings=settings)
    revision_repo = build_revision_repository(settings=settings)
    services_tuple = build_container(
        settings=settings,
        revision_repository=revision_repo,
        assessment_repository=assessment_repo,
    )
    journey_svc, section_svc, topic_svc, note_svc, _ = services_tuple
    obj_svc = build_learning_objective_service(settings=settings, services_tuple=services_tuple)
    req_svc = build_project_requirement_service(settings=settings, services_tuple=services_tuple)
    profile_svc = build_profile_service(settings=settings)

    profile_svc.add_item(user_id=u1.id, category="goal", name="Rust Systems", is_confirmed=True)

    journey_ids: list[int] = []
    section_ids: list[int] = []
    topic_ids: list[int] = []

    for j_idx in range(3):
        j = journey_svc.create_journey(
            title=f"Perf Journey {j_idx + 1}",
            description="Benchmark track",
            user_id=u1.id,
        )
        assert j.id
        journey_ids.append(j.id)
        for s_idx in range(3):
            s = section_svc.create_section(
                journey_id=j.id,
                title=f"Phase {s_idx + 1}",
                user_id=u1.id,
                order=s_idx + 1,
            )
            assert s.id
            section_ids.append(s.id)
            for t_idx in range(4):
                is_proj = t_idx == 3
                t = topic_svc.create_topic(
                    section_id=s.id,
                    title=f"Topic {j_idx+1}.{s_idx+1}.{t_idx+1}",
                    user_id=u1.id,
                    order=t_idx + 1,
                    item_type="project" if is_proj else "module",
                )
                assert t.id
                topic_ids.append(t.id)
                if is_proj:
                    for r_idx in range(3):
                        req = req_svc.create_requirement(
                            topic_id=t.id,
                            description=f"Req {r_idx + 1}",
                            user_id=u1.id,
                            order=r_idx + 1,
                        )
                        if r_idx == 0 and req.id:
                            req_svc.toggle_completion(req.id, user_id=u1.id)
                else:
                    for o_idx in range(3):
                        obj = obj_svc.create_objective(
                            topic_id=t.id,
                            description=f"Obj {o_idx + 1}",
                            user_id=u1.id,
                            order=o_idx + 1,
                        )
                        if s_idx == 0 and o_idx == 0 and obj.id:
                            obj_svc.toggle_completion(obj.id, user_id=u1.id)
                note_svc.create_note(
                    topic_id=t.id,
                    content="Revisit difficult query batching step",
                    user_id=u1.id,
                )

    # Secondary user data for isolation checks
    u2_j = journey_svc.create_journey(title="Private User2 Track", description="Hidden", user_id=u2.id)
    assert u2_j.id
    u2_s = section_svc.create_section(journey_id=u2_j.id, title="Hidden Phase", user_id=u2.id)
    assert u2_s.id
    topic_svc.create_topic(section_id=u2_s.id, title="Hidden Topic", user_id=u2.id)

    # Assessments & due revision schedules
    now = datetime.now(timezone.utc)
    for idx in range(6):
        t_id = topic_ids[idx]
        assess = assessment_repo.add_assessment(
            Assessment(
                topic_id=t_id,
                user_id=u1.id,
                title=f"Check {idx + 1}",
                questions=[
                    AssessmentQuestion(
                        prompt=f"Q{q + 1}",
                        options=["A", "B", "C", "D"],
                        correct_option_index=0,
                        explanation="Because A",
                        tested_concept=f"Concept {q + 1}",
                        order_index=q,
                    )
                    for q in range(2)
                ],
            )
        )
        assert assess.id
        assessment_repo.add_attempt(
            AssessmentAttempt(
                assessment_id=assess.id,
                user_id=u1.id,
                score=2,
                total_questions=2,
                percentage=100.0,
                passed=True,
                status="completed",
                answers=[
                    AttemptAnswer(
                        question_id=q.id or 1,
                        selected_option_index=0,
                        is_correct=True,
                    )
                    for q in assess.questions
                ],
            )
        )
        sched = revision_repo.add_schedule(
            RevisionSchedule(
                user_id=u1.id,
                journey_id=journey_ids[0],
                target_type="topic",
                target_id=t_id,
                next_review_at=now - timedelta(hours=idx + 1),
                state="review",
                interval_days=2,
            )
        )
        assert sched.id
        revision_repo.replace_flashcards(
            sched.id,
            u1.id,
            [
                Flashcard(
                    schedule_id=sched.id,
                    user_id=u1.id,
                    topic_id=t_id,
                    front="Front",
                    back="Back",
                )
            ],
        )

    for svc_or_repo in (
        user_service,
        assessment_repo,
        revision_repo,
        profile_svc,
        journey_svc,
        section_svc,
        topic_svc,
        note_svc,
        obj_svc,
        req_svc,
    ):
        sess = getattr(svc_or_repo, "_session", None)
        if sess is not None:
            sess.close()
        for val in getattr(svc_or_repo, "__dict__", {}).values():
            s2 = getattr(val, "_session", None)
            if s2 is not None:
                s2.close()

    return settings, {
        "journey_id": journey_ids[0],
        "section_id": section_ids[0],
        "journey_count": len(journey_ids),
    }


class TestPerformanceOptimizations(unittest.TestCase):
    """Verify query budgets, batch progress accuracy, thread-safety, and JSON read isolation."""

    def test_sql_query_budgets_and_bulk_progress_isolation(self) -> None:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmpdir:
            db_path = Path(tmpdir) / "perf_test.db"
            settings, meta = _seed_sqlite_dataset(db_path)
            app = create_app(settings=settings)
            engine = get_engine(settings.database_url)

            queries: list[str] = []

            def _count_query(conn, cursor, stmt, params, ctx, executemany):  # type: ignore[no-untyped-def]
                queries.append(stmt)

            event.listen(engine, "before_cursor_execute", _count_query)
            try:
                with TestClient(app) as client:
                    login_res = client.post(
                        "/auth/login",
                        json={"email": "perf.one@masar.local", "password": "Password123!"},
                    )
                    self.assertEqual(login_res.status_code, 200)
                    token1 = login_res.json()["access_token"]
                    h1 = {"Authorization": f"Bearer {token1}"}

                    login2 = client.post(
                        "/auth/login",
                        json={"email": "perf.two@masar.local", "password": "Password123!"},
                    )
                    self.assertEqual(login2.status_code, 200)
                    h2 = {"Authorization": f"Bearer {login2.json()['access_token']}"}

                    # 1. Bulk /journeys/progress accuracy + isolation + query budget
                    queries.clear()
                    bulk_res = client.get("/journeys/progress", headers=h1)
                    self.assertEqual(bulk_res.status_code, 200)
                    bulk_data = bulk_res.json()
                    self.assertLessEqual(len(queries), 8, f"Bulk progress ran {len(queries)} queries")
                    self.assertEqual(len(bulk_data), meta["journey_count"])

                    # Compare against individual progress endpoint and ensure user2 doesn't see user1
                    single_res = client.get(f"/journeys/{meta['journey_id']}/progress", headers=h1)
                    self.assertEqual(single_res.status_code, 200)
                    bulk_first = next(p for p in bulk_data if p["journey_id"] == meta["journey_id"])
                    self.assertEqual(bulk_first["completed_topics"], single_res.json()["completed_topics"])
                    self.assertEqual(bulk_first["total_topics"], single_res.json()["total_topics"])
                    self.assertEqual(bulk_first["detailed_percentage"], single_res.json()["detailed_percentage"])

                    u2_bulk = client.get("/journeys/progress", headers=h2)
                    self.assertEqual(u2_bulk.status_code, 200)
                    self.assertEqual(len(u2_bulk.json()), 1)
                    self.assertEqual(u2_bulk.json()[0]["title"], "Private User2 Track")

                    # 2. Full journey query budget (eliminated N+1)
                    queries.clear()
                    full_j = client.get(f"/journeys/{meta['journey_id']}/full", headers=h1)
                    self.assertEqual(full_j.status_code, 200)
                    self.assertLessEqual(len(queries), 10, f"Full journey ran {len(queries)} queries")
                    self.assertEqual(len(full_j.json()["sections"]), 3)

                    # 3. Full section query budget
                    queries.clear()
                    full_s = client.get(f"/sections/{meta['section_id']}/full", headers=h1)
                    self.assertEqual(full_s.status_code, 200)
                    self.assertLessEqual(len(queries), 10, f"Full section ran {len(queries)} queries")

                    # 4. Recommendations query budget
                    queries.clear()
                    recs = client.get("/recommendations", headers=h1)
                    self.assertEqual(recs.status_code, 200)
                    self.assertLessEqual(len(queries), 12, f"Recommendations ran {len(queries)} queries")

                    # 5. Assessment library query budget
                    queries.clear()
                    lib = client.get("/assessments/library", headers=h1)
                    self.assertEqual(lib.status_code, 200)
                    self.assertLessEqual(len(queries), 10, f"Assessment library ran {len(queries)} queries")
                    self.assertEqual(len(lib.json()["assessments"]), 6)

                    # 6. Revision due query budget
                    queries.clear()
                    due = client.get("/revision/due", headers=h1)
                    self.assertEqual(due.status_code, 200)
                    self.assertLessEqual(len(queries), 10, f"Revision due ran {len(queries)} queries")
                    self.assertEqual(len(due.json()), 6)

                    # 7. Background notification worker scan query budget
                    queries.clear()
                    created = app.state.notification_service.scan_due_revisions_and_notify()
                    self.assertEqual(len(created), 6)
                    self.assertLessEqual(len(queries), 10, f"Worker scan ran {len(queries)} queries")
            finally:
                event.remove(engine, "before_cursor_execute", _count_query)
                engine.dispose()

    def test_concurrent_database_requests_are_thread_safe(self) -> None:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmpdir:
            db_path = Path(tmpdir) / "concurrent_test.db"
            settings, meta = _seed_sqlite_dataset(db_path)
            app = create_app(settings=settings)
            engine = get_engine(settings.database_url)
            try:
                with TestClient(app) as client:
                    login_res = client.post(
                        "/auth/login",
                        json={"email": "perf.one@masar.local", "password": "Password123!"},
                    )
                    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}
                    paths = [
                        f"/journeys/{meta['journey_id']}/progress",
                        f"/journeys/{meta['journey_id']}/full",
                        "/journeys/progress",
                        "/recommendations",
                        "/assessments/library",
                        "/revision/due",
                        "/notifications/unread-count",
                    ] * 3

                    def _call(path: str) -> int:
                        return client.get(path, headers=headers).status_code

                    with ThreadPoolExecutor(max_workers=8) as pool:
                        statuses = list(pool.map(_call, paths))
                    self.assertTrue(all(code == 200 for code in statuses), f"Statuses: {statuses}")
            finally:
                engine.dispose()

    def test_json_storage_read_collection_cache_integrity(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            json_path = Path(tmpdir) / "storage.json"
            JsonStorage.clear_cache(json_path)
            storage = JsonStorage(json_path)
            storage.save(
                {
                    "users": [{"id": 1, "email": "a@masar.local", "hashed_password": "x"}],
                    "journeys": [
                        {
                            "id": 1,
                            "title": "J1",
                            "description": "D1",
                            "user_id": 1,
                            "goals": ["g1"],
                            "expected_outcomes": [],
                            "estimated_duration": "",
                            "weekly_study_schedule": "",
                            "target_skills": [],
                            "created_at": "2026-01-01T00:00:00+00:00",
                            "updated_at": "2026-01-01T00:00:00+00:00",
                        }
                    ],
                }
            )
            rows = storage.read_collection("journeys")
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["title"], "J1")
            # Ensure subsequent full load returns isolated mutable copy unaffected by external tweaks
            full = storage.load()
            full["journeys"][0]["title"] = "Mutated"
            rows_after = storage.read_collection("journeys")
            self.assertEqual(rows_after[0]["title"], "J1")
