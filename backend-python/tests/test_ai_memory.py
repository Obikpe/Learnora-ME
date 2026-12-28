"""Regression tests for Pheonix learner-memory parsing and normalisation."""

import os
import unittest

os.environ["APP_ENV"] = "development"
os.environ["SUPABASE_URL"] = "https://example.supabase.co"
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = "unit-test-service-key"

from services.ai_memory import SENSITIVE_MEMORY_PATTERN, _fingerprint, _parse_payload, _tokens


class PheonixMemoryParsingTests(unittest.TestCase):
    def test_parses_plain_json_payload(self):
        parsed = _parse_payload('{"summary":"Learner wants to learn SQL","memories":[]}')
        self.assertEqual(parsed["summary"], "Learner wants to learn SQL")
        self.assertEqual(parsed["memories"], [])

    def test_parses_json_fenced_payload(self):
        parsed = _parse_payload(' ```json\n{"summary":"Useful context","memories":[]}\n``` ')
        self.assertEqual(parsed["summary"], "Useful context")

    def test_rejects_invalid_or_non_object_payload(self):
        self.assertIsNone(_parse_payload("not JSON"))
        self.assertIsNone(_parse_payload('["not", "an", "object"]'))

    def test_fingerprint_normalises_case_and_whitespace(self):
        self.assertEqual(
            _fingerprint("  Wants   to learn SQL "),
            _fingerprint("wants to LEARN sql"),
        )

    def test_sensitive_disclosures_are_not_promoted_to_memory(self):
        self.assertIsNotNone(SENSITIVE_MEMORY_PATTERN.search("Learner has a medical condition"))
        self.assertIsNotNone(SENSITIVE_MEMORY_PATTERN.search("Learner shared an API key"))
        self.assertIsNone(SENSITIVE_MEMORY_PATTERN.search("Learner prefers practical Python examples"))


    def test_sensitive_summary_sentences_are_removed_without_losing_safe_context(self):
        from services.ai_memory import _strip_sensitive_summary
        summary = "Learner shared a medical condition. Learner is building a SQL analytics project. Learner mentioned a password reset."
        safe = _strip_sensitive_summary(summary)
        self.assertNotIn("medical condition", safe)
        self.assertNotIn("password reset", safe)
        self.assertIn("SQL analytics project", safe)
    def test_tokeniser_removes_common_words(self):
        tokens = _tokens("I want to learn Python with practical examples")
        self.assertIn("python", tokens)
        self.assertIn("practical", tokens)
        self.assertNotIn("want", tokens)
        self.assertNotIn("with", tokens)



class _FakeResult:
    def __init__(self, data):
        self.data = data

class _FakeQuery:
    def __init__(self, table, data):
        self.table = table
        self.data = data
        self.filters = []
        self.limit_value = None
    def select(self, *_args): return self
    def eq(self, key, value):
        self.filters.append((key, value, "eq"))
        return self
    def neq(self, key, value):
        self.filters.append((key, value, "neq"))
        return self
    def is_(self, key, value):
        self.filters.append((key, value, "is"))
        return self
    def in_(self, key, values):
        self.filters.append((key, values, "in"))
        return self
    def order(self, *_args, **_kwargs): return self
    def limit(self, value):
        self.limit_value = value
        return self
    def execute(self):
        rows = list(self.data.get(self.table, []))
        for key, value, operator in self.filters:
            if operator == "eq": rows = [row for row in rows if str(row.get(key)) == str(value)]
            elif operator == "neq": rows = [row for row in rows if str(row.get(key)) != str(value)]
            elif operator == "is" and value == "null": rows = [row for row in rows if row.get(key) is None]
            elif operator == "in": rows = [row for row in rows if row.get(key) in value]
            elif operator == "is": rows = [row for row in rows if row.get(key) == value]
        return _FakeResult(rows[:self.limit_value] if self.limit_value is not None else rows)

class _FakeSupabase:
    def __init__(self, data): self.data = data
    def table(self, name): return _FakeQuery(name, self.data)

class PheonixMemoryRetrievalTests(unittest.TestCase):
    def test_specific_request_excludes_unrelated_prior_summaries_and_memories(self):
        from unittest.mock import patch
        import services.ai_memory as memory_service
        fake = _FakeSupabase({
            "learnora_ai_conversation_summaries": [
                {"conversation_id": "old-sql", "user_id": "learner-1", "summary_text": "Learner shared a medical condition. Learner is building a SQL analytics project", "updated_at": "2026-12-20"},
                {"conversation_id": "old-python", "user_id": "learner-1", "summary_text": "Learner prefers practical Python examples", "updated_at": "2026-12-21"},
                {"conversation_id": "other-user", "user_id": "learner-2", "summary_text": "SQL analytics project for another learner", "updated_at": "2026-12-22"},
            ],
            "learnora_ai_user_memories": [
                {"user_id": "learner-1", "status": "active", "category": "project", "content": "Working on a SQL analytics project", "provenance": "explicit", "confidence": 1.0, "updated_at": "2026-12-22"},
                {"user_id": "learner-1", "status": "active", "category": "other", "content": "Learner has a medical condition", "provenance": "explicit", "confidence": 1.0, "updated_at": "2026-12-25"},
                {"user_id": "learner-1", "status": "active", "category": "preference", "content": "Prefers Python examples", "provenance": "explicit", "confidence": 1.0, "updated_at": "2026-12-23"},
                {"user_id": "learner-2", "status": "active", "category": "project", "content": "SQL analytics project", "provenance": "explicit", "confidence": 1.0, "updated_at": "2026-12-24"},
            ],
        })
        with patch.object(memory_service, "supabase", fake), patch.object(memory_service, "is_individual_learner", return_value=True):
            context = memory_service.load_memory_context("learner-1", "tutor", "SQL analytics project", "current-chat", None, "learner", "individual")
        self.assertIn("Learner is building a SQL analytics project", context)
        self.assertIn("Working on a SQL analytics project", context)
        self.assertNotIn("medical condition", context)
        self.assertNotIn("Prefers practical Python examples", context)
        self.assertNotIn("other-user", context)
        self.assertNotIn("another learner", context)

    def test_previous_discussion_request_retrieves_recent_private_chat_excerpts(self):
        from unittest.mock import patch
        import services.ai_memory as memory_service
        fake = _FakeSupabase({
            "learnora_ai_conversation_summaries": [],
            "learnora_ai_user_memories": [],
            "learnora_ai_conversations": [
                {"id": "prior-chat", "user_id": "learner-1", "organisation_id": None, "updated_at": "2026-12-27"},
                {"id": "org-chat", "user_id": "learner-1", "organisation_id": "org-1", "updated_at": "2026-12-28"},
                {"id": "other-user-chat", "user_id": "learner-2", "organisation_id": None, "updated_at": "2026-12-28"},
            ],
            "learnora_ai_messages": [
                {
                    "conversation_id": "prior-chat",
                    "role": "user",
                    "content": "Answer the learner’s actual question directly. Do not introduce course history.\\n\\nLearner's message: I am learning Python and want practice exercises.",
                    "created_at": "2026-12-27T10:00:00Z",
                },
                {
                    "conversation_id": "prior-chat",
                    "role": "assistant",
                    "content": "We discussed Python fundamentals and how to practise with small coding exercises.",
                    "created_at": "2026-12-27T10:01:00Z",
                },
                {
                    "conversation_id": "org-chat",
                    "role": "user",
                    "content": "Confidential organisation discussion",
                    "created_at": "2026-12-28T10:00:00Z",
                },
                {
                    "conversation_id": "other-user-chat",
                    "role": "user",
                    "content": "Another learner's private conversation",
                    "created_at": "2026-12-28T10:00:00Z",
                },
            ],
        })
        with patch.object(memory_service, "supabase", fake), patch.object(memory_service, "is_individual_learner", return_value=True):
            context = memory_service.load_memory_context(
                "learner-1", "tutor", "What did we discuss before?", "current-chat", None, "learner", "individual"
            )
        self.assertIn("I am learning Python and want practice exercises", context)
        self.assertIn("Python fundamentals", context)
        self.assertNotIn("Answer the learner’s actual question directly", context)
        self.assertNotIn("Confidential organisation discussion", context)
        self.assertNotIn("Another learner's private conversation", context)

    def test_what_did_we_discuss_before_is_a_broad_memory_request(self):
        from services.ai_memory import _is_broad_memory_request
        self.assertTrue(_is_broad_memory_request("What did we discuss before?"))
        self.assertTrue(_is_broad_memory_request("What did we talk about last time?"))

    def test_broad_planning_request_can_retrieve_goals_without_keyword_overlap(self):
        from unittest.mock import patch
        import services.ai_memory as memory_service
        fake = _FakeSupabase({
            "learnora_ai_conversation_summaries": [],
            "learnora_ai_user_memories": [
                {"user_id": "learner-1", "status": "active", "category": "goal", "content": "Wants to become a data analyst", "provenance": "explicit", "confidence": 1.0, "updated_at": "2026-12-23"},
                {"user_id": "learner-1", "status": "active", "category": "project", "content": "Building a recipe website", "provenance": "explicit", "confidence": 1.0, "updated_at": "2026-12-24"},
            ],
        })
        with patch.object(memory_service, "supabase", fake), patch.object(memory_service, "is_individual_learner", return_value=True):
            context = memory_service.load_memory_context("learner-1", "tutor", "What should I do next?", None, None, "learner", "individual")
        self.assertIn("Wants to become a data analyst", context)
        self.assertNotIn("Building a recipe website", context)


if __name__ == "__main__":
    unittest.main()
