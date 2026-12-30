"""Strict validation for evidence-grounded AI capstone assessments.

The model proposes criterion scores. This module verifies that the response
covers the rubric and cites only text present in the inspected submission
evidence before the deterministic scorer calculates the weighted result.
"""
from __future__ import annotations

import math
from typing import Any

from services.capstone_scoring import RubricValidationError, score_criterion_results


# File parsing currently runs inside the application worker. Keep file-derived
# evidence away from Pheonix until an independently isolated inspection service
# has been deployed, security-reviewed and connected.
ISOLATED_FILE_INSPECTION_READY = False


def can_send_file_evidence_to_ai() -> bool:
    """Fail closed until untrusted file parsing is moved out of the app backend."""
    return ISOLATED_FILE_INSPECTION_READY


EVIDENCE_SCOPE_BY_SPECIALIST: dict[str, dict[str, Any]] = {
    "dataset_csv_v1": {
        "level": "sampled_data_content",
        "can_support": ["observed column names", "sampled cell values", "sampled missing-value and duplicate-row profiles"],
        "cannot_establish": ["full-dataset correctness beyond the inspected sample", "business meaning without context", "correctness of derived calculations"],
        "staff_verification": ["important calculations", "data provenance and business interpretation"],
    },
    "dataset_xlsx_v1": {
        "level": "sampled_workbook_content",
        "can_support": ["inspected worksheet names and visibility", "sampled cell values", "observed formulas and sampled data-quality profiles"],
        "cannot_establish": ["formula results because formulas are not recalculated", "complete workbook behaviour", "chart and dashboard appearance"],
        "staff_verification": ["material formula outputs", "charts, pivots and visual presentation"],
    },
    "python_static_code_v1": {
        "level": "static_source_analysis",
        "can_support": ["source text", "Python syntax parse result", "declared functions, classes and imports"],
        "cannot_establish": ["runtime correctness", "dependency availability", "test outcomes or produced results"],
        "staff_verification": ["execution-dependent requirements and disputed behaviour"],
    },
    "python_notebook_static_v1": {
        "level": "static_notebook_source",
        "can_support": ["inspected Markdown and code cells", "Python syntax analysis and declared imports"],
        "cannot_establish": ["execution outputs", "kernel state", "runtime correctness or reproducibility"],
        "staff_verification": ["notebook results, charts and execution-dependent requirements"],
    },
    "sql_static_query_v1": {
        "level": "static_sql_source",
        "can_support": ["query text", "observed statement keywords, table references and clause structure"],
        "cannot_establish": ["dialect validity", "query results", "data correctness, performance or permissions"],
        "staff_verification": ["required query outputs and database behaviour"],
    },
    "code_static_source_v1": {
        "level": "static_source_analysis",
        "can_support": ["source text", "recognised imports, functions and classes"],
        "cannot_establish": ["compilation, runtime behaviour, dependency availability or test outcomes"],
        "staff_verification": ["execution-dependent requirements and disputed behaviour"],
    },
    "code_language_static_v1": {
        "level": "static_source_analysis",
        "can_support": ["source text", "recognised declarations and dependency statements"],
        "cannot_establish": ["compilation, runtime behaviour, dependency availability or test outcomes"],
        "staff_verification": ["execution-dependent requirements and disputed behaviour"],
    },
    "web_project_static_v1": {
        "level": "static_html_source",
        "can_support": ["HTML source", "observed title, headings, forms, links, images and script tags"],
        "cannot_establish": ["rendered appearance", "JavaScript behaviour", "responsive layout, accessibility or deployment"],
        "staff_verification": ["rendered pages, interactions, responsive behaviour and accessibility"],
    },
    "power_bi_dashboard_static_v1": {
        "level": "workbook_metadata",
        "can_support": ["report package metadata", "page names and recognised visual-type metadata"],
        "cannot_establish": ["DAX correctness", "data refresh, filter behaviour or visual quality"],
        "staff_verification": ["open the PBIX and verify calculations, visuals, filters and refresh"],
    },
    "tableau_workbook_static_v1": {
        "level": "workbook_metadata",
        "can_support": ["worksheet and dashboard names", "data-source labels", "calculated-field formula excerpts and filter counts"],
        "cannot_establish": ["calculation results", "extract freshness, live connections or visual behaviour"],
        "staff_verification": ["open the workbook and verify calculations, extracts, filters and dashboard appearance"],
    },
    "report_document_static_v1": {
        "level": "extracted_document_text",
        "can_support": ["extracted report text", "written reasoning, structure and claims visible in the extracted text"],
        "cannot_establish": ["page layout, visual quality, embedded charts or image content"],
        "staff_verification": ["visual presentation and embedded evidence where material to the rubric"],
    },
    "presentation_document_static_v1": {
        "level": "extracted_presentation_text",
        "can_support": ["extracted slide text and slide sequence"],
        "cannot_establish": ["slide design, readability, visual hierarchy, chart accuracy or presentation quality"],
        "staff_verification": ["open the presentation and assess its visual and communication quality"],
    },
    "written_document_static_v1": {
        "level": "extracted_written_content",
        "can_support": ["extracted written content, headings and text structure"],
        "cannot_establish": ["visual layout or accuracy of external factual claims without supporting sources"],
        "staff_verification": ["visual presentation and material factual claims requiring independent verification"],
    },
    "visual_document_review_v1": {
        "level": "metadata_only",
        "can_support": ["file metadata and basic format identification only"],
        "cannot_establish": ["document content, reasoning, calculations, visual quality or rubric compliance"],
        "staff_verification": ["direct inspection of the original file; do not assign substantive AI marks from metadata"],
    },
    "mixed_project_static_v1": {
        "level": "mixed_nested_evidence",
        "can_support": ["only the specific evidence and claims listed by each nested artefact"],
        "cannot_establish": ["any behaviour or quality excluded by a nested artefact's assessment scope"],
        "staff_verification": ["follow the staff-verification requirements of each nested artefact"],
    },
}


def annotate_artifact_evidence(report: dict[str, Any]) -> dict[str, Any]:
    """Attach explicit limits to each artefact, including nested mixed-project files."""
    if not isinstance(report, dict):
        return report
    specialist = str(report.get("specialist") or "")
    scope = EVIDENCE_SCOPE_BY_SPECIALIST.get(specialist) or {
        "level": "unclassified_static_evidence",
        "can_support": ["only the exact content explicitly present in this inspection record"],
        "cannot_establish": ["execution, correctness, completeness or visual quality unless directly verified"],
        "staff_verification": ["review the original artefact and verify all material claims"],
    }
    report["assessment_scope"] = scope
    evidence = report.get("evidence")
    if isinstance(evidence, dict) and isinstance(evidence.get("artifacts"), list):
        for nested in evidence["artifacts"]:
            if isinstance(nested, dict):
                annotate_artifact_evidence(nested)
    return report


def collect_artifact_review_notes(reports: list[dict[str, Any]]) -> list[str]:
    """Preserve static-inspection limits for staff alongside the preliminary AI score."""
    notes: list[str] = []

    def visit(report: dict[str, Any], inherited_name: str = "") -> None:
        name = str(report.get("file_name") or report.get("path") or inherited_name or "Submitted artefact")[:180]
        limitations = report.get("limitations")
        if isinstance(limitations, list):
            for item in limitations:
                if isinstance(item, str) and item.strip():
                    notes.append(f"{name}: {item.strip()[:800]}")
        scope = report.get("assessment_scope")
        if isinstance(scope, dict):
            cannot = scope.get("cannot_establish") or []
            verify = scope.get("staff_verification") or []
            if cannot or verify:
                notes.append(
                    f"{name}: Evidence level {str(scope.get('level') or 'unclassified')[:80]}. "
                    f"Not established: {'; '.join(str(value) for value in cannot[:5])[:350]}. "
                    f"Staff verification: {'; '.join(str(value) for value in verify[:5])[:350]}."
                )
        evidence = report.get("evidence")
        if isinstance(evidence, dict) and isinstance(evidence.get("artifacts"), list):
            for nested in evidence["artifacts"]:
                if isinstance(nested, dict):
                    visit(nested, name)

    for report in reports:
        if isinstance(report, dict):
            visit(report)
    return list(dict.fromkeys(note[:1000] for note in notes))[:60]


def validate_ai_assessment(
    *,
    assessment: Any,
    rubric_criteria: list[dict[str, Any]],
    evidence_text: str,
    passing_score: Any = 70,
) -> dict[str, Any]:
    """Validate model output and return a deterministic weighted score.

    Invalid or ungrounded output raises RubricValidationError. Callers should
    route that submission to technical/staff review, never mark it failed.
    """
    if not isinstance(assessment, dict):
        raise RubricValidationError("AI assessment must be a JSON object.")
    confidence = assessment.get("confidence")
    if isinstance(confidence, bool) or not isinstance(confidence, (int, float)):
        raise RubricValidationError("AI assessment confidence must be a number.")
    if not math.isfinite(float(confidence)) or not 0 <= float(confidence) <= 1:
        raise RubricValidationError("AI assessment confidence must be between 0 and 1.")

    feedback = assessment.get("feedback")
    if not isinstance(feedback, str) or not feedback.strip() or len(feedback) > 20000:
        raise RubricValidationError("AI assessment feedback is missing or exceeds its limit.")

    limitations = assessment.get("limitations")
    if (
        not isinstance(limitations, list)
        or len(limitations) > 30
        or any(not isinstance(item, str) or not item.strip() or len(item) > 1000 for item in limitations)
    ):
        raise RubricValidationError("AI assessment limitations must be a list of concise strings.")

    criterion_results = assessment.get("criterion_results")
    if not isinstance(criterion_results, list):
        raise RubricValidationError("AI assessment criterion_results must be an array.")

    expected_keys = {str(item.get("criterion_key") or "") for item in rubric_criteria}
    received_keys: list[str] = []
    for index, result in enumerate(criterion_results):
        if not isinstance(result, dict):
            raise RubricValidationError(f"AI criterion result {index + 1} must be an object.")
        key = str(result.get("criterion_key") or "").strip()
        received_keys.append(key)
        quotes = result.get("evidence")
        if not isinstance(quotes, list) or not 1 <= len(quotes) <= 8:
            raise RubricValidationError(f"{key or 'A criterion'} must cite between 1 and 8 evidence quotations.")
        for quote in quotes:
            if (
                not isinstance(quote, str)
                or not quote.strip()
                or len(quote) > 1000
                or quote.strip() not in evidence_text
            ):
                raise RubricValidationError(
                    f"{key or 'A criterion'} contains evidence that cannot be verified in the submission."
                )

    if len(received_keys) != len(set(received_keys)):
        raise RubricValidationError("AI assessment contains duplicate rubric criteria.")
    if set(received_keys) != expected_keys:
        missing = sorted(expected_keys - set(received_keys))
        unknown = sorted(set(received_keys) - expected_keys)
        details = []
        if missing:
            details.append("missing: " + ", ".join(missing))
        if unknown:
            details.append("unknown: " + ", ".join(unknown))
        raise RubricValidationError("AI assessment does not match the rubric (" + "; ".join(details) + ").")

    scored = score_criterion_results(rubric_criteria, criterion_results, passing_score)
    return {
        "confidence": float(confidence),
        "feedback": feedback.strip(),
        "limitations": [item.strip() for item in limitations],
        "scored": scored,
    }
