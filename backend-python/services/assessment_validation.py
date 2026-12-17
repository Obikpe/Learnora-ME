"""Deterministic quality gates for auto-graded assessment questions."""
from typing import Any
import re


CHOICE_TYPES = {"multiple_choice", "single_choice", "mcq"}
TRUE_FALSE_TYPES = {"true_false", "boolean"}
TYPED_TYPES = {"short_answer", "typed_response", "fill_in_the_blank"}
SUPPORTED_TYPES = CHOICE_TYPES | TRUE_FALSE_TYPES | TYPED_TYPES

# Wording that contradicts a single-answer assessment contract.
MULTI_ANSWER_CUES = (
    "select all that apply",
    "choose all that apply",
    "select every correct",
    "choose every correct",
    "which statements are correct",
    "which of these are correct",
    "which options are correct",
)


def _option_value(option: Any) -> str:
    if isinstance(option, dict):
        value = option.get("value")
        if value is None:
            value = option.get("label", option.get("text", ""))
        return str(value)
    return str(option)


def validate_assessment_question(question: dict) -> str | None:
    """Return a learner-safe validation error, or None when the question is structurally sound."""
    question_type = str(question.get("question_type") or "").strip().lower()
    if question_type not in SUPPORTED_TYPES:
        return "This question type is not supported by automatic grading."

    prompt = question.get("question")
    if not isinstance(prompt, str) or len(prompt.strip()) < 3:
        return "Every question needs a clear, non-empty question prompt."

    # Reject broken Markdown fences rather than publishing code that renders as prose.
    if prompt.count("```") % 2:
        return "The question contains an unclosed code block. Check the Markdown fences and line breaks."

    answer = question.get("correct_answer")
    if answer is None or (isinstance(answer, str) and not answer.strip()):
        return "Provide a correct answer for every auto-graded question."

    if question_type in TYPED_TYPES:
        if not isinstance(answer, str) or not answer.strip():
            return "Typed-answer questions need a concise expected answer."
        if question.get("options") not in (None, []):
            return "Typed-answer questions must not include answer options."
        return None

    if question_type in TRUE_FALSE_TYPES:
        value = answer.get("value", answer.get("answer")) if isinstance(answer, dict) else answer
        if value not in ("True", "False", True, False):
            return "True/false questions must use the exact answer True or False."
        options = question.get("options")
        if options not in (None, [], ["True", "False"], ["False", "True"]):
            return "True/false questions may only use the True and False options."
        return None

    options = question.get("options")
    if isinstance(options, dict):
        option_values = [str(key) for key in options.keys()]
        if any(not str(label).strip() for label in options.values()):
            return "Every answer option must have visible, non-empty text."
    elif isinstance(options, list):
        option_values = [_option_value(option) for option in options]
        if any(isinstance(option, dict) and not str(option.get("label", option.get("text", option.get("value", "")))).strip() for option in options):
            return "Every answer option must have visible, non-empty text."
    else:
        return "Choice questions need a list of answer options."

    if len(option_values) < 2:
        return "Choice questions must contain at least two answer options."
    if any(not value.strip() for value in option_values):
        return "Answer options cannot be empty."
    if len(option_values) != len(set(option_values)):
        return "Answer options must be unique. Remove exact duplicate options."

    # Do not case-fold or trim option values: Python and other technical questions
    # may intentionally distinguish case and whitespace.
    if isinstance(answer, dict):
        answer = answer.get("value", answer.get("answer", answer.get("label", "")))
    if isinstance(answer, list):
        return "This assessment supports one correct answer per choice question. Rewrite it as a single-answer question."
    if not isinstance(answer, (str, int, float, bool)):
        return "The correct answer must match exactly one configured option."
    if option_values.count(str(answer)) != 1:
        return "The correct answer must match exactly one configured option, including case and whitespace."

    lowered_prompt = re.sub(r"\s+", " ", prompt.casefold())
    if any(cue in lowered_prompt for cue in MULTI_ANSWER_CUES):
        return "This question asks for multiple answers but is configured as single-choice. Rewrite the prompt or assessment."

    return None
