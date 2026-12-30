import unittest

from services.capstone_specialist_evaluators import inspect_capstone_artifact


class CapstoneMultiLanguageInspectionTests(unittest.TestCase):
    def test_r_source_is_inspected_without_execution(self):
        result = inspect_capstone_artifact("analysis.R", "text/plain", b"library(dplyr)\ncalculate_total <- function(values) { sum(values) }")
        self.assertEqual(result["specialist"], "code_language_static_v1")
        self.assertEqual(result["evidence"]["language"], "R")
        self.assertIn("library(dplyr)", result["evidence"]["import_or_dependency_lines"][0])
        self.assertIn("calculate_total", result["evidence"]["function_or_method_names"])
        self.assertIn("not compiled", result["limitations"][0])

    def test_r_markdown_extracts_prose_and_r_code_chunks_without_knitting(self):
        source = "\n".join([
            "# Sales analysis",
            "",
            "The following section explains the revenue trend.",
            "",
            "```{r}",
            "library(dplyr)",
            "summary <- function(x) mean(x)",
            "```",
        ])
        result = inspect_capstone_artifact("analysis.Rmd", "text/markdown", source.encode())
        self.assertEqual(result["specialist"], "code_language_static_v1")
        self.assertEqual(result["evidence"]["language"], "R Markdown")
        self.assertEqual(result["evidence"]["code_chunk_count"], 1)
        self.assertEqual(result["evidence"]["code_chunk_languages"], {"r": 1})
        self.assertIn("revenue trend", result["evidence"]["prose_excerpt"])
        self.assertIn("not knitted", result["limitations"][0])

    def test_java_source_is_inspected_without_execution(self):
        result = inspect_capstone_artifact("Main.java", "text/plain", b"public class Main { public static void main(String[] args) {} }")
        self.assertEqual(result["specialist"], "code_language_static_v1")
        self.assertEqual(result["evidence"]["language"], "Java")
        self.assertIn("Main", result["evidence"]["class_names"])

    def test_css_source_is_inspected_as_a_non_executable_project_file(self):
        result = inspect_capstone_artifact("styles.css", "text/plain", b".card { display: flex; }")
        self.assertEqual(result["specialist"], "code_language_static_v1")
        self.assertEqual(result["evidence"]["language"], "CSS")

    def test_rust_source_is_inspected_without_execution(self):
        result = inspect_capstone_artifact("main.rs", "text/plain", b"use std::io;\npub fn calculate() -> i32 { 42 }")
        self.assertEqual(result["specialist"], "code_language_static_v1")
        self.assertEqual(result["evidence"]["language"], "Rust")
        self.assertIn("use std::io;", result["evidence"]["import_or_dependency_lines"][0])

    def test_zip_project_can_contain_rust_source(self):
        import io
        import zipfile
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("src/main.rs", "pub fn calculate() -> i32 { 42 }")
            archive.writestr("README.md", "# Example")
        result = inspect_capstone_artifact("rust-project.zip", "application/zip", stream.getvalue())
        self.assertEqual(result["specialist"], "mixed_project_static_v1")
        rust = next(
            item for item in result["evidence"]["artifacts"]
            if item["path"] == "src/main.rs"
        )
        self.assertEqual(rust["specialist"], "code_language_static_v1")
        self.assertEqual(rust["evidence"]["language"], "Rust")

    def test_language_neutral_adapter_does_not_claim_compilation(self):
        result = inspect_capstone_artifact("app.go", "text/plain", b"package main\nfunc main() {}")
        self.assertEqual(result["specialist"], "code_language_static_v1")
        self.assertIn("not proof", result["limitations"][1])


if __name__ == "__main__":
    unittest.main()
