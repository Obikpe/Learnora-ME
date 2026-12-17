"""Regression tests for global course assessment authoring rules."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException
from routers import internal_assessments


class Query:
    def __init__(self, table, fixtures):
        self.table, self.fixtures = table, fixtures
        self.filters, self.action, self.values, self.limit_value = [], "select", None, None
    def select(self, *_args, **_kwargs): return self
    def eq(self, column, value): self.filters.append(("eq", column, value)); return self
    def in_(self, column, values): self.filters.append(("in", column, set(values))); return self
    def is_(self, column, value): self.filters.append(("is", column, value)); return self
    def limit(self, value): self.limit_value = value; return self
    def order(self, *_args, **_kwargs): return self
    def execute(self):
        rows = list(self.fixtures.get(self.table, []))
        for kind, column, value in self.filters:
            if kind == "eq": rows = [row for row in rows if row.get(column) == value]
            elif kind == "is" and value == "null": rows = [row for row in rows if row.get(column) is None]
            elif kind == "in": rows = [row for row in rows if row.get(column) in value]
        if self.limit_value is not None: rows = rows[:self.limit_value]
        return SimpleNamespace(data=rows)


class FakeSupabase:
    def __init__(self, fixtures): self.fixtures = fixtures
    def table(self, name): return Query(name, self.fixtures)


class InternalAssessmentTests(unittest.TestCase):
    def setUp(self):
        self.fixtures = {
            "learnora_courses": [{"id": "course-1", "ownership": "learnora", "organisation_id": None, "status": "draft"}],
            "course_modules": [{"id": "module-1", "course_id": "course-1", "status": "published"}],
            "learnora_lessons": [{"id": "lesson-1", "module_id": "module-1", "status": "published"}],
            "quizzes": [{"id": "quiz-1", "course_id": "course-1", "module_id": "module-1", "is_published": False}],
            "quiz_questions": [],
        }

    def test_global_course_guard_rejects_tenant_owned_courses(self):
        self.fixtures["learnora_courses"][0]["organisation_id"] = "org-1"
        with patch.object(internal_assessments, "supabase", FakeSupabase(self.fixtures)):
            with self.assertRaises(HTTPException) as raised:
                internal_assessments._course("course-1")
        self.assertEqual(raised.exception.status_code, 404)

    def test_lesson_must_belong_to_selected_course_module(self):
        self.fixtures["course_modules"][0]["course_id"] = "course-2"
        with patch.object(internal_assessments, "supabase", FakeSupabase(self.fixtures)):
            with self.assertRaises(HTTPException) as raised:
                internal_assessments._validate_assessment_location("course-1", None, "lesson-1")
        self.assertEqual(raised.exception.status_code, 422)

    def test_assessment_cannot_be_published_on_a_draft_module(self):
        self.fixtures["course_modules"][0]["status"] = "draft"
        with patch.object(internal_assessments, "supabase", FakeSupabase(self.fixtures)):
            with self.assertRaises(HTTPException) as raised:
                internal_assessments._validate_assessment_location("course-1", "module-1", None, require_published=True)
        self.assertEqual(raised.exception.status_code, 409)

    def test_choice_question_matching_preserves_case_and_whitespace(self):
        from services.assessment_validation import validate_assessment_question

        question = {
            "question": 'Given text = " Python ", what does text.strip() return?',
            "question_type": "multiple_choice",
            "options": ["Python", "python", "PYTHON", " Python "],
            "correct_answer": "Python",
        }
        self.assertIsNone(validate_assessment_question(question))
        for invalid_answer in ("python", "PYTHON", " Python "):
            invalid = dict(question, correct_answer=invalid_answer)
            self.assertIn("exactly one", validate_assessment_question(invalid))

    def test_duplicate_choice_options_are_rejected(self):
        from services.assessment_validation import validate_assessment_question

        issue = validate_assessment_question({
            "question": "Which value is correct?",
            "question_type": "single_choice",
            "options": ["A", "A", "B"],
            "correct_answer": "A",
        })
        self.assertIn("unique", issue)

    def test_single_choice_prompt_cannot_request_multiple_answers(self):
        from services.assessment_validation import validate_assessment_question

        issue = validate_assessment_question({
            "question": "Select all that apply: which options are valid?",
            "question_type": "single_choice",
            "options": ["A", "B"],
            "correct_answer": "A",
        })
        self.assertIn("multiple answers", issue)

    def test_unclosed_markdown_code_fence_is_rejected(self):
        from services.assessment_validation import validate_assessment_question

        issue = validate_assessment_question({
            "question": "What is the output? ```python\nprint('ok')",
            "question_type": "multiple_choice",
            "options": ["ok", "no"],
            "correct_answer": "ok",
        })
        self.assertIn("unclosed code block", issue)

    def test_correct_answer_must_match_a_configured_option(self):
        with self.assertRaises(HTTPException) as raised:
            internal_assessments._validate_question_payload({
                "question_type": "multiple_choice",
                "options": ["A", "B"],
                "correct_answer": "C",
            })
        self.assertEqual(raised.exception.status_code, 422)

    def test_quiz_cannot_be_published_without_questions(self):
        with patch.object(internal_assessments, "supabase", FakeSupabase(self.fixtures)):
            with self.assertRaises(HTTPException) as raised:
                internal_assessments._assert_quiz_publishable("quiz-1")
        self.assertEqual(raised.exception.status_code, 409)

    def test_quiz_publication_requires_a_correct_answer(self):
        self.fixtures["quiz_questions"] = [{
            "id": "question-1", "quiz_id": "quiz-1", "question": "Choose one",
            "question_type": "multiple_choice", "options": ["A", "B"],
            "correct_answer": None, "points": 1,
        }]
        with patch.object(internal_assessments, "supabase", FakeSupabase(self.fixtures)):
            with self.assertRaises(HTTPException) as raised:
                internal_assessments._assert_quiz_publishable("quiz-1")
        self.assertEqual(raised.exception.status_code, 409)

    def test_published_assignment_requires_unpublishing_before_settings_change(self):
        assignment_query = MagicMock()
        assignment_query.select.return_value = assignment_query
        assignment_query.eq.return_value = assignment_query
        assignment_query.limit.return_value = assignment_query
        assignment_query.execute.return_value = SimpleNamespace(data=[{
            "id": "assignment-1", "course_id": "course-1", "is_published": True,
        }])
        course_query = MagicMock()
        course_query.select.return_value = course_query
        course_query.eq.return_value = course_query
        course_query.is_.return_value = course_query
        course_query.limit.return_value = course_query
        course_query.execute.return_value = SimpleNamespace(data=[{
            "id": "course-1", "ownership": "learnora", "organisation_id": None, "status": "published",
        }])
        db = MagicMock()
        db.table.side_effect = lambda name: assignment_query if name == "assignments" else course_query
        with patch.object(internal_assessments, "supabase", db):
            with self.assertRaises(HTTPException) as raised:
                internal_assessments.update_assignment(
                    "assignment-1",
                    internal_assessments.AssignmentWrite(title="Changed title"),
                    staff=SimpleNamespace(),
                )
        self.assertEqual(raised.exception.status_code, 409)

    def test_course_performance_returns_published_lesson_rows_when_no_learners_are_enrolled(self):
        self.fixtures["learnora_courses"][0]["status"] = "published"
        self.fixtures["course_modules"][0].update({"title": "Module One", "order_index": 1})
        self.fixtures["learnora_lessons"][0].update({"title": "Lesson One", "order_index": 1})
        with patch.object(internal_assessments, "supabase", FakeSupabase(self.fixtures)):
            result = internal_assessments.course_performance("course-1", staff=SimpleNamespace())
        self.assertEqual(result["count"], 0)
        self.assertEqual(len(result["lesson_progress"]), 1)
        self.assertEqual(result["lesson_progress"][0]["lesson_title"], "Lesson One")
        self.assertEqual(result["lesson_progress"][0]["eligible_learners"], 0)
        self.assertEqual(result["lesson_progress"][0]["started_learners"], 0)
        self.assertEqual(result["lesson_progress"][0]["completed_learners"], 0)

    def test_valid_quiz_can_pass_publication_readiness(self):
        self.fixtures["quiz_questions"] = [{
            "id": "question-1", "quiz_id": "quiz-1", "question": "Choose one",
            "question_type": "multiple_choice", "options": ["A", "B"],
            "correct_answer": "A", "points": 1,
        }]
        with patch.object(internal_assessments, "supabase", FakeSupabase(self.fixtures)):
            internal_assessments._assert_quiz_publishable("quiz-1")


if __name__ == "__main__":
    unittest.main()
