"""Learner-facing quiz security, grading, retake and progression contracts."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from uuid import UUID

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException
from routers import progress


class FakeQuery:
    def __init__(self, table, fixtures):
        self.table_name = table
        self.fixtures = fixtures

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, *_args, **_kwargs):
        return self

    def order(self, *_args, **_kwargs):
        return self

    def limit(self, *_args, **_kwargs):
        return self

    def upsert(self, *_args, **_kwargs):
        return self

    def update(self, *_args, **_kwargs):
        return self

    def delete(self, *_args, **_kwargs):
        return self

    def is_(self, *_args, **_kwargs):
        return self

    def execute(self):
        if self.table_name == "quiz_active_sessions":
            return SimpleNamespace(data=[{"id": "session-1"}])
        return SimpleNamespace(data=self.fixtures.get(self.table_name, []))


class FakeSupabase:
    def __init__(self, fixtures):
        self.fixtures = fixtures

    def table(self, name):
        return FakeQuery(name, self.fixtures)


class QuizGradingContractTests(unittest.IsolatedAsyncioTestCase):
    async def test_quiz_loading_never_returns_answer_keys_or_explanations(self):
        fixtures = {
            "quizzes": [{
                "id": "quiz-1", "course_id": "course-1", "module_id": "module-1",
                "lesson_id": "lesson-1", "title": "Knowledge check",
                "description": None, "passing_score": 70,
                "max_attempts": None, "is_published": True,
            }],
            "quiz_questions": [{
                "id": "question-1", "question": "What is data?",
                "question_type": "mcq", "options": ["A", "B"],
                "correct_answer": "A", "explanation": "The explanation is private until submission.",
                "points": 1, "order_index": 0,
            }],
        }
        user = SimpleNamespace(id="learner-1")
        with patch.object(progress, "supabase", FakeSupabase(fixtures)), \
             patch.object(progress, "_enrolment", return_value={"id": "enrolment-1"}), \
             patch.object(progress, "_module_for_quiz", return_value="module-1"), \
             patch.object(progress, "_assert_module_unlocked"):
            result = await progress.get_quiz(
                "quiz-1",
                client_session_id=UUID("00000000-0000-4000-8000-000000000001"),
                user=user,
            )
        question = result["questions"][0]
        self.assertNotIn("correct_answer", question)
        self.assertNotIn("explanation", question)
        self.assertEqual(question["options"], ["A", "B"])

    async def test_passed_quiz_returns_score_without_opening_another_session(self):
        fixtures = {
            "quizzes": [{
                "id": "quiz-1", "course_id": "course-1", "module_id": None,
                "lesson_id": None, "title": "Knowledge check",
                "description": None, "passing_score": 70,
                "max_attempts": None, "is_published": True,
            }],
            "quiz_questions": [{
                "id": "question-1", "question": "What is data?",
                "question_type": "mcq", "options": ["A", "B"],
                "correct_answer": "A", "explanation": "A.",
                "points": 1, "order_index": 0,
            }],
            "quiz_attempts": [{
                "id": "attempt-1", "score": 80, "passed": True,
                "submitted_at": "2026-12-16T10:00:00Z",
                "questions_snapshot": [], "answers": {},
            }],
        }
        user = SimpleNamespace(id="learner-1")
        with patch.object(progress, "supabase", FakeSupabase(fixtures)), \
             patch.object(progress, "_enrolment", return_value={"id": "enrolment-1"}), \
             patch.object(progress, "_module_for_quiz", return_value=None):
            result = await progress.get_quiz(
                "quiz-1",
                client_session_id=UUID("00000000-0000-4000-8000-000000000001"),
                user=user,
            )
        self.assertTrue(result["passed"])
        self.assertEqual(result["last_score"], 80)
        self.assertIsNone(result["session_id"])
        self.assertEqual(result["questions"], [])

    async def test_retake_variant_is_validated_and_keeps_assessment_format(self):
        generated = {
            "questions": [{
                "question": "Which measure describes the centre of a dataset?",
                "question_type": "mcq",
                "options": [
                    {"value": "mean", "label": "Mean"},
                    {"value": "range", "label": "Range"},
                    {"value": "mode", "label": "Mode"},
                    {"value": "variance", "label": "Variance"},
                ],
                "correct_answer": "mean",
                "explanation": "The mean is the arithmetic average.",
                "points": 1,
            }]
        }
        fixtures = {
            "learnora_lessons": [{
                "title": "Measures of central tendency",
                "description": "Mean, median and mode.",
                "content": "The mean is the sum of values divided by the number of values.",
                "order_index": 1,
            }]
        }
        blueprint = [{
            "id": "master-question",
            "question": "Original question",
            "question_type": "mcq",
            "options": ["A", "B", "C", "D"],
            "correct_answer": "A",
            "explanation": "Original explanation",
            "points": 1,
            "order_index": 0,
        }]
        with patch.object(progress, "supabase", FakeSupabase(fixtures)), \
             patch("services.ai_profiles.generate", new=AsyncMock(return_value={
                 "status": "success", "content": __import__("json").dumps(generated)
             })):
            result = await progress._build_retake_questions(
                "learner-1",
                {"title": "Statistics assessment"},
                "module-1",
                blueprint,
                None,
            )
        self.assertEqual(len(result), 1)
        self.assertNotEqual(result[0]["id"], "master-question")
        self.assertEqual(result[0]["question_type"], "mcq")
        self.assertEqual(len(result[0]["options"]), 4)
        self.assertEqual(result[0]["correct_answer"], "mean")

    def test_server_scoring_returns_percentage_and_review_after_submission(self):
        questions = [
            {"id": "q1", "correct_answer": "A", "explanation": "A is correct.", "points": 2},
            {"id": "q2", "correct_answer": "B", "explanation": "B is correct.", "points": 2},
        ]
        score, review = progress._grade_quiz_answers(questions, {"q1": "A", "q2": "wrong"})
        self.assertEqual(score, 50)
        self.assertEqual([row["correct"] for row in review], [True, False])
        self.assertEqual(review[0]["explanation"], "A is correct.")

    def test_single_choice_grading_preserves_case_and_whitespace(self):
        question = {
            "id": "q1",
            "question": 'Given text = " Python ", what does text.strip() return?',
            "question_type": "multiple_choice",
            "options": ["Python", "python", "PYTHON", " Python "],
            "correct_answer": "Python",
            "points": 1,
        }

        for answer, expected_correct in [
            ("Python", True),
            ("python", False),
            ("PYTHON", False),
            (" Python ", False),
        ]:
            score, review = progress._grade_quiz_answers([question], {"q1": answer})
            self.assertEqual(review[0]["correct"], expected_correct, answer)
            self.assertEqual(score, 100 if expected_correct else 0, answer)

    def test_python_int_function_syntax_is_accepted_as_int(self):
        questions = [{
            "id": "q1",
            "question": "In Python, which built-in function converts a value to an integer?",
            "question_type": "typed_response",
            "correct_answer": "int",
            "points": 1,
        }]
        score, review = progress._grade_quiz_answers(questions, {"q1": "int() function"})
        self.assertEqual(score, 100)
        self.assertTrue(review[0]["correct"])

    def test_python_string_alias_is_accepted_as_str(self):
        questions = [{
            "id": "q1",
            "question": "In Python, what is the built-in data type for text?",
            "question_type": "short_answer",
            "correct_answer": "str",
            "points": 1,
        }]
        score, review = progress._grade_quiz_answers(questions, {"q1": "string"})
        self.assertEqual(score, 100)
        self.assertTrue(review[0]["correct"])

    def test_python_string_alias_review_shows_the_accepted_learner_answer(self):
        questions = [{
            "id": "q1",
            "question": "In Python, what is the built-in data type for text?",
            "question_type": "short_answer",
            "correct_answer": "str",
            "points": 1,
        }]
        score, review = progress._grade_quiz_answers(questions, {"q1": "string"})
        self.assertEqual(score, 100)
        self.assertTrue(review[0]["correct"])
        self.assertEqual(review[0]["correct_answer"], "string")

    def test_python_int_function_alias_review_shows_accepted_syntax(self):
        questions = [{
            "id": "q1",
            "question": "In Python, which built-in function converts a value to an integer?",
            "question_type": "typed_response",
            "correct_answer": "int",
            "points": 1,
        }]
        score, review = progress._grade_quiz_answers(questions, {"q1": "int() function"})
        self.assertEqual(score, 100)
        self.assertTrue(review[0]["correct"])
        self.assertEqual(review[0]["correct_answer"], "int() function")

    def test_python_aliases_are_not_applied_to_unrelated_typed_questions(self):
        questions = [{
            "id": "q1",
            "question": "What exact word appears in the sentence?",
            "question_type": "short_answer",
            "correct_answer": "str",
            "points": 1,
        }]
        score, review = progress._grade_quiz_answers(questions, {"q1": "string"})
        self.assertEqual(score, 0)
        self.assertFalse(review[0]["correct"])

    def test_unlimited_quiz_allows_retake(self):
        progress._assert_attempt_available([{"id": "attempt-1"}], None)

    def test_finite_attempt_limit_blocks_extra_retake(self):
        with self.assertRaises(HTTPException) as raised:
            progress._assert_attempt_available([{"id": "attempt-1"}], 1)
        self.assertEqual(raised.exception.status_code, 409)

    def test_failed_previous_module_assessment_locks_next_module(self):
        modules = [
            {"id": "module-1", "order_index": 1},
            {"id": "module-2", "order_index": 2},
        ]
        quizzes = [{"id": "quiz-1", "module_id": "module-1", "passing_score": 70}]
        locked, blocked = progress._module_unlock_states(
            "learner-1", modules, [], quiz_rows=quizzes, attempt_rows=[]
        )
        self.assertFalse(locked["module-1"])
        self.assertTrue(locked["module-2"])
        self.assertEqual(blocked["module-2"]["reason"], "failed_quiz")

    def test_passing_previous_module_assessment_unlocks_next_module(self):
        modules = [
            {"id": "module-1", "order_index": 1},
            {"id": "module-2", "order_index": 2},
        ]
        quizzes = [{"id": "quiz-1", "module_id": "module-1", "passing_score": 70}]
        attempts = [{"quiz_id": "quiz-1", "score": 80, "passed": True}]
        locked, _blocked = progress._module_unlock_states(
            "learner-1", modules, [], quiz_rows=quizzes, attempt_rows=attempts
        )
        self.assertFalse(locked["module-1"])
        self.assertFalse(locked["module-2"])


if __name__ == "__main__":
    unittest.main()
