import unittest

from scripts.validate_data import validate_question, validate_question_set


def valid_question() -> dict:
    return {
        "id": "q-1",
        "topic": "Anaphylaxis",
        "slug": "anaphylaxis",
        "system": "Allergy & Immunology",
        "angle": "recognise",
        "stem": "A learner is asked to identify the pattern.",
        "options": ["A", "B", "C", "D", "E"],
        "answerIndex": 1,
        "explanation": "The explanation is present.",
        "difficulty": "easy",
    }


class ValidateQuestionTests(unittest.TestCase):
    def test_accepts_well_formed_question(self) -> None:
        self.assertEqual(validate_question("anaphylaxis", valid_question()), [])

    def test_rejects_answer_index_outside_options(self) -> None:
        question = valid_question()
        question["answerIndex"] = 5
        self.assertTrue(any("answerIndex is out of range" in error
                            for error in validate_question("anaphylaxis", question)))

    def test_rejects_missing_explanation(self) -> None:
        question = valid_question()
        question["explanation"] = "  "
        self.assertTrue(any("missing or empty explanation" in error
                            for error in validate_question("anaphylaxis", question)))

    def test_rejects_duplicate_options(self) -> None:
        question = valid_question()
        question["options"] = ["A", "B", "C", "D", " a "]
        self.assertTrue(any("duplicate options" in error
                            for error in validate_question("anaphylaxis", question)))

    def test_rejects_duplicate_question_ids_across_sets(self) -> None:
        question = valid_question()
        data = {
            "topic": "Anaphylaxis",
            "slug": "anaphylaxis",
            "system": "Allergy & Immunology",
            "model": "test-model",
            "generatedAt": "2026-12-16T00:00:00Z",
            "grounded": False,
            "count": 1,
            "questions": [question],
        }
        manifest_entry = {"topic": "Anaphylaxis", "system": "Allergy & Immunology", "count": 1}
        seen_ids = {"q-1"}
        errors = validate_question_set("anaphylaxis", data, manifest_entry, seen_ids)
        self.assertTrue(any("duplicated across sets" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
