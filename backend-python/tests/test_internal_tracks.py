"""Tests for the global Programme-led catalogue management API."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException
from routers import internal_tracks


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters, self.ordering = [], None
        self.action, self.values, self.conflict = "select", None, None

    def select(self, *_a, **_k): return self
    def eq(self, key, value): self.filters.append(("eq", key, value)); return self
    def neq(self, key, value): self.filters.append(("neq", key, value)); return self
    def in_(self, key, values): self.filters.append(("in", key, list(values))); return self
    def order(self, key, desc=False): self.ordering = (key, desc); return self
    def limit(self, _value): return self
    def insert(self, values): self.action, self.values = "insert", values; return self
    def upsert(self, values, on_conflict=None): self.action, self.values, self.conflict = "upsert", values, on_conflict; return self
    def update(self, values): self.action, self.values = "update", values; return self
    def delete(self): self.action = "delete"; return self

    def execute(self):
        rows = self.db.setdefault(self.table, [])
        selected = list(rows)
        for kind, key, value in self.filters:
            if kind == "eq": selected = [x for x in selected if str(x.get(key)) == str(value)]
            elif kind == "neq": selected = [x for x in selected if str(x.get(key)) != str(value)]
            elif kind == "in": selected = [x for x in selected if str(x.get(key)) in {str(v) for v in value}]
        if self.ordering:
            key, desc = self.ordering
            selected.sort(key=lambda x: x.get(key) or 0, reverse=desc)
        if self.action in {"insert", "upsert"}:
            values = self.values if isinstance(self.values, list) else [self.values]
            output = []
            for value in values:
                existing = next((x for x in rows if self.conflict and str(x.get(self.conflict)) == str(value.get(self.conflict))), None) if self.action == "upsert" else None
                if existing:
                    existing.update(value); output.append(dict(existing))
                else:
                    rows.append(dict(value)); output.append(dict(value))
            return SimpleNamespace(data=output)
        if self.action == "update":
            for row in selected: row.update(self.values)
            return SimpleNamespace(data=[dict(x) for x in selected])
        if self.action == "delete":
            for row in selected:
                if row in rows: rows.remove(row)
            return SimpleNamespace(data=[dict(x) for x in selected])
        return SimpleNamespace(data=[dict(x) for x in selected])


class FakeSupabase:
    def __init__(self, fixtures): self.rows = fixtures
    def table(self, name): return Query(self.rows, name)


class ProgrammeCatalogueTests(unittest.TestCase):
    TRACK = "11111111-1111-4111-8111-111111111111"
    PROGRAMME = "22222222-2222-4222-8222-222222222222"
    COURSE = "33333333-3333-4333-8333-333333333333"

    def setUp(self):
        self.rows = {
            "learnora_catalogue_tracks": [{"id": self.TRACK, "title": "Data Science", "slug": "data-science", "status": "draft"}],
            "learnora_catalogue_programmes": [{"id": self.PROGRAMME, "title": "Data Science Foundations", "slug": "data-science-foundations", "status": "draft"}],
            "learnora_catalogue_track_programmes": [{"id": "44444444-4444-4444-8444-444444444444", "track_id": self.TRACK, "programme_id": self.PROGRAMME, "order_index": 0}],
            "learnora_catalogue_programme_courses": [],
            "learnora_courses": [{"id": self.COURSE, "title": "Introduction to Data Science", "ownership": "learnora", "organisation_id": None}],
        }
        self.db = FakeSupabase(self.rows)

    def test_global_track_lookup_uses_catalogue_track_table(self):
        with patch.object(internal_tracks, "supabase", self.db):
            self.assertEqual(internal_tracks._track(self.TRACK)["slug"], "data-science")
            with self.assertRaises(HTTPException):
                internal_tracks._track("not-a-uuid")

    def test_track_cannot_publish_without_a_published_programme(self):
        staff = SimpleNamespace(user_id="staff-1")
        payload = internal_tracks.TrackWrite(status="published")
        with patch.object(internal_tracks, "supabase", self.db):
            with self.assertRaises(HTTPException) as raised:
                internal_tracks.update_track(self.TRACK, payload, staff)
        self.assertEqual(raised.exception.status_code, 409)

    def test_track_can_publish_when_a_linked_programme_is_published(self):
        self.rows["learnora_catalogue_programmes"][0]["status"] = "published"
        staff = SimpleNamespace(user_id="staff-1")
        with patch.object(internal_tracks, "supabase", self.db):
            result = internal_tracks.update_track(self.TRACK, internal_tracks.TrackWrite(status="published"), staff)
        self.assertEqual(result["track"]["status"], "published")

    def test_removing_track_programme_preserves_programme_and_course(self):
        staff = SimpleNamespace(user_id="staff-1")
        with patch.object(internal_tracks, "supabase", self.db):
            result = internal_tracks.remove_track_programme(self.TRACK, self.PROGRAMME, staff)
        self.assertTrue(result["success"])
        self.assertEqual(len(self.rows["learnora_catalogue_track_programmes"]), 0)
        self.assertEqual(len(self.rows["learnora_catalogue_programmes"]), 1)
        self.assertEqual(len(self.rows["learnora_courses"]), 1)

    def test_global_programme_accepts_only_global_learnora_or_creator_courses(self):
        staff = SimpleNamespace(user_id="staff-1")
        with patch.object(internal_tracks, "supabase", self.db):
            result = internal_tracks.add_programme_course(
                self.PROGRAMME,
                internal_tracks.CourseLinkIn(course_id=self.COURSE),
                staff,
            )
            self.assertTrue(result["success"])
            self.rows["learnora_courses"][0]["organisation_id"] = "org-1"
            with self.assertRaises(HTTPException) as raised:
                internal_tracks.add_programme_course(
                    self.PROGRAMME,
                    internal_tracks.CourseLinkIn(course_id=self.COURSE),
                    staff,
                )
        self.assertEqual(raised.exception.status_code, 400)

    def test_track_programme_reorder_requires_every_link_once(self):
        staff = SimpleNamespace(user_id="staff-1")
        with patch.object(internal_tracks, "supabase", self.db):
            with self.assertRaises(HTTPException) as raised:
                internal_tracks.reorder_track_programmes(self.TRACK, [], staff)
        self.assertEqual(raised.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
