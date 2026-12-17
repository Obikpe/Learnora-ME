"""Shared publication checks for course certification readiness."""
from fastapi import HTTPException


def assert_course_certification_ready(db, course_id: str, module_ids: list[str], require_published: bool = True):
    """Require module assessments, one course final exam and mapped skill evidence."""
    if not module_ids:
        raise HTTPException(409, "A course must contain published modules before certification can be configured.")

    module_query = (
        db.table("quizzes")
        .select("id,module_id,is_published")
        .eq("course_id", course_id)
        .in_("module_id", module_ids)
        .is_("lesson_id", "null")
    )
    if require_published:
        module_query = module_query.eq("is_published", True)
    module_quizzes = module_query.execute().data or []
    module_quiz_by_id = {
        str(row["module_id"]): str(row["id"])
        for row in module_quizzes
        if row.get("module_id") and row.get("id")
    }
    if len(module_quizzes) != len(module_ids) or any(module_id not in module_quiz_by_id for module_id in module_ids):
        raise HTTPException(409, "Every course module must have exactly one published module assessment before course publication.")

    module_quiz_ids = list(module_quiz_by_id.values())
    module_questions = (
        db.table("quiz_questions")
        .select("quiz_id,question_type,options,correct_answer")
        .in_("quiz_id", module_quiz_ids)
        .execute()
    ).data or []
    module_question_counts = {}
    for row in module_questions:
        quiz_id = str(row.get("quiz_id") or "")
        module_question_counts[quiz_id] = module_question_counts.get(quiz_id, 0) + 1
    if any(module_question_counts.get(quiz_id, 0) < 5 for quiz_id in module_quiz_ids):
        raise HTTPException(409, "Every module assessment must contain at least five questions.")
    if any(
        row.get("question_type") not in {"multiple_choice", "short_answer"}
        or (
            row.get("question_type") == "multiple_choice"
            and (
                not isinstance(row.get("options"), list)
                or len(row.get("options") or []) < 2
                or row.get("correct_answer") not in (row.get("options") or [])
            )
        )
        or (
            row.get("question_type") == "short_answer"
            and (
                row.get("options") not in (None, [])
                or not isinstance(row.get("correct_answer"), str)
                or not row.get("correct_answer", "").strip()
            )
        )
        for row in module_questions
    ):
        raise HTTPException(409, "Every module assessment question must use a supported, automatically graded format.")

    final_query = (
        db.table("quizzes")
        .select("id,is_published")
        .eq("course_id", course_id)
        .is_("module_id", "null")
        .is_("lesson_id", "null")
    )
    if require_published:
        final_query = final_query.eq("is_published", True)
    final_exams = final_query.execute().data or []
    if len(final_exams) != 1:
        raise HTTPException(409, "A course must have exactly one course final examination before publication.")
    final_exam_id = str(final_exams[0]["id"])

    final_questions = (
        db.table("quiz_questions")
        .select("id,skill_ids,question_type,options,correct_answer")
        .eq("quiz_id", final_exam_id)
        .execute()
    ).data or []
    if len(final_questions) < 10:
        raise HTTPException(409, "The course final examination must contain at least ten questions.")
    if any(
        row.get("question_type") not in {"multiple_choice", "short_answer"}
        or (
            row.get("question_type") == "multiple_choice"
            and (
                not isinstance(row.get("options"), list)
                or len(row.get("options") or []) < 2
                or row.get("correct_answer") not in (row.get("options") or [])
            )
        )
        or (
            row.get("question_type") == "short_answer"
            and (
                row.get("options") not in (None, [])
                or not isinstance(row.get("correct_answer"), str)
                or not row.get("correct_answer", "").strip()
            )
        )
        for row in final_questions
    ):
        raise HTTPException(409, "Every final examination question must use a supported, automatically graded format.")

    mappings = (
        db.table("course_skill_mappings")
        .select("skill_id")
        .eq("course_id", course_id)
        .execute()
    ).data or []
    mapped_skill_ids = {
        str(row["skill_id"]) for row in mappings if row.get("skill_id")
    }
    if len(mapped_skill_ids) < 3:
        raise HTTPException(409, "Map at least three skills to the course final examination.")

    question_coverage = {skill_id: 0 for skill_id in mapped_skill_ids}
    for question in final_questions:
        for skill_id in question.get("skill_ids") or []:
            key = str(skill_id)
            if key in question_coverage:
                question_coverage[key] += 1
    if any(count < 3 for count in question_coverage.values()):
        raise HTTPException(409, "Every mapped course skill must be assessed by at least three final-examination questions.")

    return True
