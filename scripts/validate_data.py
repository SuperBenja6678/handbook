"""Validate the published clinical data structure without judging its medicine.

Run with ``python scripts/validate_data.py``. Missing optional generated
sections are reported as warnings; malformed data and manifest/file drift fail.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
import sys
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DATA = ROOT / "public" / "data"
ENTRIES = PUBLIC_DATA / "entries"
QUESTIONS = PUBLIC_DATA / "questions"
SOURCE_ENTRIES = ROOT / "data" / "entries"
SOURCE_QUESTIONS = ROOT / "data" / "questions"
TYPES_FILE = ROOT / "src" / "lib" / "types.ts"

ACUITIES = {"EMERGENCY", "URGENT", "ROUTINE", "CHRONIC"}
ANGLES = {"recognise", "diagnose", "treat", "next_step", "red_flag"}
DIFFICULTIES = {"easy", "medium", "hard"}
MODES = ("ward", "study")


def is_text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def safe_slug(slug: Any) -> bool:
    """Allow the repository's existing Unicode slugs, but prevent path escape."""
    return (
        isinstance(slug, str)
        and bool(slug.strip())
        and slug not in {".", ".."}
        and "/" not in slug
        and "\\" not in slug
    )


def timestamp_is_valid(value: Any) -> bool:
    if not is_text(value):
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def validate_question(slug: str, question: Any) -> list[str]:
    """Return structural errors for one MCQ; this does not verify its answer."""
    errors: list[str] = []
    if not isinstance(question, dict):
        return [f"{slug}: question must be an object"]

    question_id = question.get("id")
    label = f"{slug} {question_id or '<no id>'}"
    for field in ("id", "topic", "system", "stem", "explanation", "difficulty", "angle"):
        if not is_text(question.get(field)):
            errors.append(f"{label}: missing or empty {field}")
    if question.get("slug") != slug:
        errors.append(f"{label}: question slug does not match filename")
    if question.get("angle") not in ANGLES:
        errors.append(f"{label}: unknown angle {question.get('angle')!r}")
    if question.get("difficulty") not in DIFFICULTIES:
        errors.append(f"{label}: unknown difficulty {question.get('difficulty')!r}")

    options = question.get("options")
    if not isinstance(options, list):
        errors.append(f"{label}: options must be a list")
        options = []
    elif len(options) != 5:
        errors.append(f"{label}: expected 5 options, got {len(options)}")
    if any(not is_text(option) for option in options):
        errors.append(f"{label}: options must be non-empty strings")
    normalized_options = [" ".join(option.casefold().split()) for option in options if is_text(option)]
    if len(set(normalized_options)) != len(normalized_options):
        errors.append(f"{label}: duplicate options")

    answer_index = question.get("answerIndex")
    if (
        not isinstance(answer_index, int)
        or isinstance(answer_index, bool)
        or not 0 <= answer_index < len(options)
    ):
        errors.append(f"{label}: answerIndex is out of range")
    return errors


def validate_question_set(
    slug: str,
    data: Any,
    manifest_entry: dict[str, Any],
    seen_question_ids: set[str] | None = None,
) -> list[str]:
    errors: list[str] = []
    if not isinstance(data, dict):
        return [f"questions/{slug}.json: expected an object"]

    for field in ("topic", "system", "model"):
        if not is_text(data.get(field)):
            errors.append(f"questions/{slug}.json: missing or empty {field}")
    if data.get("slug") != slug:
        errors.append(f"questions/{slug}.json: inner slug does not match filename")
    if not timestamp_is_valid(data.get("generatedAt")):
        errors.append(f"questions/{slug}.json: generatedAt is missing or invalid")
    if not isinstance(data.get("grounded"), bool):
        errors.append(f"questions/{slug}.json: grounded must be a boolean")

    for field in ("topic", "system", "acuity", "subSystem"):
        if field in manifest_entry and data.get(field) != manifest_entry[field]:
            errors.append(f"questions/{slug}.json: {field} differs from questions manifest")

    items = data.get("questions")
    if not isinstance(items, list):
        errors.append(f"questions/{slug}.json: questions must be a list")
        items = []
    count = data.get("count")
    if not isinstance(count, int) or isinstance(count, bool) or count != len(items):
        errors.append(f"questions/{slug}.json: count does not match questions list")
    if isinstance(manifest_entry.get("count"), int) and manifest_entry["count"] != len(items):
        errors.append(f"questions/{slug}.json: question count differs from questions manifest")

    local_ids: set[str] = set()
    for question in items:
        errors.extend(validate_question(slug, question))
        if not isinstance(question, dict):
            continue
        question_id = question.get("id")
        if is_text(question_id):
            if question_id in local_ids:
                errors.append(f"questions/{slug}.json: duplicate question id {question_id}")
            local_ids.add(question_id)
            if seen_question_ids is not None:
                if question_id in seen_question_ids:
                    errors.append(f"questions/{slug}.json: question id {question_id} is duplicated across sets")
                seen_question_ids.add(question_id)
        for field in ("topic", "system"):
            if field in data and question.get(field) != data[field]:
                errors.append(f"questions/{slug}.json {question_id or '<no id>'}: {field} differs from set")
    return errors


def validate_entry(slug: str, mode: str, topic: dict[str, Any], data: Any) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    label = f"entries/{slug}.{mode}.json"
    if not isinstance(data, dict):
        return [f"{label}: expected an object"], warnings

    for field in ("title", "system", "acuity", "oneLiner"):
        if not is_text(data.get(field)):
            if field == "oneLiner":
                warnings.append(f"{label}: oneLiner is empty")
            else:
                errors.append(f"{label}: missing or empty {field}")
    if data.get("slug") != slug:
        errors.append(f"{label}: inner slug does not match filename")
    for field in ("title", "system", "acuity"):
        if field in topic and data.get(field) != topic[field]:
            errors.append(f"{label}: {field} differs from topic manifest")
    if data.get("acuity") not in ACUITIES:
        errors.append(f"{label}: unknown acuity {data.get('acuity')!r}")

    metadata = data.get("metadata")
    if not isinstance(metadata, dict):
        errors.append(f"{label}: metadata must be an object")
    else:
        if not is_text(metadata.get("model")):
            errors.append(f"{label}: metadata.model is missing")
        if not timestamp_is_valid(metadata.get("generatedAt")):
            errors.append(f"{label}: metadata.generatedAt is missing or invalid")

    sections = data.get("sections")
    if not isinstance(sections, dict) or not sections:
        errors.append(f"{label}: sections must be a non-empty object")
    else:
        for name, content in sections.items():
            if not is_text(name):
                errors.append(f"{label}: section name must be non-empty text")
            if not isinstance(content, str):
                errors.append(f"{label}: section {name!r} must contain text")
            elif not content.strip():
                warnings.append(f"{label}: section {name!r} is empty")
    return errors, warnings


def reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON object key {key!r}")
        result[key] = value
    return result


def read_json(path: Path, errors: list[str]) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=reject_duplicate_keys)
    except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
        errors.append(f"{path.relative_to(ROOT)}: cannot read valid JSON ({exc})")
        return None


def load_section_names(errors: list[str]) -> dict[str, list[str]]:
    try:
        source = TYPES_FILE.read_text(encoding="utf-8")
    except OSError as exc:
        errors.append(f"src/lib/types.ts: cannot read section definitions ({exc})")
        return {"ward": [], "study": []}

    parsed: dict[str, list[str]] = {}
    for mode, const_name in (("ward", "WARD_SECTION_META"), ("study", "STUDY_SECTION_META")):
        match = re.search(rf"export const {const_name}\b[^=]*=\s*\[(.*?)\n\];", source, re.S)
        if not match:
            errors.append(f"src/lib/types.ts: could not find {const_name}")
            parsed[mode] = []
            continue
        names = []
        for item in re.finditer(r"name:\s*(?:'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\")", match.group(1)):
            value = item.group(1) if item.group(1) is not None else item.group(2)
            names.append(value.replace("\\'", "'").replace('\\"', '"'))
        if not names:
            errors.append(f"src/lib/types.ts: no names parsed from {const_name}")
        parsed[mode] = names
    return parsed


def normalize_section_name(value: str) -> str:
    return re.sub(r"\s+", " ", value.lower().replace("\u201c", '"').replace("\u201d", '"')
                  .replace("\u2018", '"').replace("\u2019", '"')
                  .replace("\u2013", "-").replace("\u2014", "-")).strip()


def find_section(sections: dict[str, Any], canonical_name: str) -> bool:
    target = normalize_section_name(canonical_name)
    return any(normalize_section_name(name) == target for name in sections if isinstance(name, str))


def validate_source_slugs(errors: list[str]) -> None:
    """Keep generated working files aligned with their on-disk identifiers."""
    for mode in MODES:
        for path in SOURCE_ENTRIES.glob(f"*.{mode}.json"):
            data = read_json(path, errors)
            suffix = f".{mode}.json"
            slug = path.name[: -len(suffix)]
            if isinstance(data, dict) and data.get("slug") != slug:
                errors.append(f"{path.relative_to(ROOT)}: inner slug does not match filename")
    for path in SOURCE_QUESTIONS.glob("*.json"):
        data = read_json(path, errors)
        if isinstance(data, dict) and data.get("slug") != path.stem:
            errors.append(f"{path.relative_to(ROOT)}: inner slug does not match filename")


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    errors: list[str] = []
    warnings: list[str] = []
    section_gaps: dict[str, int] = defaultdict(int)
    section_gap_entries: dict[str, int] = defaultdict(int)
    section_gap_examples: dict[str, list[str]] = defaultdict(list)
    topics = read_json(PUBLIC_DATA / "manifest.json", errors)
    question_manifest = read_json(PUBLIC_DATA / "questions-manifest.json", errors)
    if not isinstance(topics, list):
        errors.append("public/data/manifest.json: expected a list")
        topics = []
    if not isinstance(question_manifest, list):
        errors.append("public/data/questions-manifest.json: expected a list")
        question_manifest = []

    sections_by_mode = load_section_names(errors)
    validate_source_slugs(errors)
    topics_by_slug: dict[str, dict[str, Any]] = {}
    titles: dict[str, str] = {}
    for index, topic in enumerate(topics):
        label = f"manifest entry {index + 1}"
        if not isinstance(topic, dict):
            errors.append(f"{label}: expected an object")
            continue
        slug = topic.get("slug")
        if not safe_slug(slug):
            errors.append(f"{label}: slug is missing or unsafe")
            continue
        if slug in topics_by_slug:
            errors.append(f"{slug}: duplicate slug in topic manifest")
            continue
        topics_by_slug[slug] = topic
        for field in ("title", "system", "acuity"):
            if not is_text(topic.get(field)):
                errors.append(f"{slug}: topic manifest is missing {field}")
        if topic.get("acuity") not in ACUITIES:
            errors.append(f"{slug}: unknown acuity {topic.get('acuity')!r}")
        if not isinstance(topic.get("highYield"), bool):
            errors.append(f"{slug}: highYield must be a boolean")
        else:
            expected_high_yield = topic.get("acuity") in {"EMERGENCY", "URGENT"}
            if topic["highYield"] != expected_high_yield:
                errors.append(f"{slug}: highYield disagrees with acuity")
        if is_text(topic.get("title")):
            title_key = " ".join(topic["title"].casefold().split())
            if title_key in titles:
                errors.append(f"{slug}: duplicate title, also used by {titles[title_key]}")
            titles[title_key] = slug

    for slug, topic in topics_by_slug.items():
        for mode in MODES:
            path = ENTRIES / f"{slug}.{mode}.json"
            if not path.is_file():
                errors.append(f"{path.relative_to(ROOT)}: required {mode} entry file is missing")
                continue
            data = read_json(path, errors)
            item_errors, item_warnings = validate_entry(slug, mode, topic, data)
            errors.extend(item_errors)
            warnings.extend(item_warnings)
            if isinstance(data, dict) and isinstance(data.get("sections"), dict):
                absent = [name for name in sections_by_mode[mode] if not find_section(data["sections"], name)]
                if absent:
                    section_gaps[mode] += len(absent)
                    section_gap_entries[mode] += 1
                    if len(section_gap_examples[mode]) < 3:
                        section_gap_examples[mode].append(slug)

    for mode in MODES:
        if section_gaps[mode]:
            examples = ", ".join(section_gap_examples[mode])
            warnings.append(
                f"{mode}: {section_gaps[mode]} configured sections are absent across "
                f"{section_gap_entries[mode]} entries (examples: {examples})"
            )

    expected_entry_names = {f"{slug}.{mode}.json" for slug in topics_by_slug for mode in MODES}
    actual_entry_names = {
        path.name
        for mode in MODES
        for path in ENTRIES.glob(f"*.{mode}.json")
    }
    for name in sorted(actual_entry_names - expected_entry_names):
        errors.append(f"public/data/entries/{name}: entry file is not listed in topic manifest")

    questions_by_slug: dict[str, dict[str, Any]] = {}
    for index, item in enumerate(question_manifest):
        if not isinstance(item, dict):
            errors.append(f"question manifest entry {index + 1}: expected an object")
            continue
        slug = item.get("slug")
        if not safe_slug(slug):
            errors.append(f"question manifest entry {index + 1}: slug is missing or unsafe")
            continue
        if slug in questions_by_slug:
            errors.append(f"{slug}: duplicate slug in question manifest")
            continue
        questions_by_slug[slug] = item
        if slug not in topics_by_slug:
            errors.append(f"questions/{slug}.json: topic is missing from topic manifest")
        for field in ("topic", "system"):
            if not is_text(item.get(field)):
                errors.append(f"{slug}: question manifest is missing {field}")
        count = item.get("count")
        if not isinstance(count, int) or isinstance(count, bool) or count < 0:
            errors.append(f"{slug}: question manifest count must be a non-negative integer")

    seen_question_ids: set[str] = set()
    total_questions = 0
    for slug, manifest_entry in questions_by_slug.items():
        path = QUESTIONS / f"{slug}.json"
        if not path.is_file():
            errors.append(f"{path.relative_to(ROOT)}: listed question file is missing")
            continue
        data = read_json(path, errors)
        if isinstance(data, dict) and isinstance(data.get("questions"), list):
            total_questions += len(data["questions"])
        errors.extend(validate_question_set(slug, data, manifest_entry, seen_question_ids))

    actual_question_slugs = {path.stem for path in QUESTIONS.glob("*.json")}
    for slug in sorted(actual_question_slugs - set(questions_by_slug)):
        errors.append(f"public/data/questions/{slug}.json: question file is not listed in question manifest")

    print(f"topics: {len(topics_by_slug)} | entry files: {len(topics_by_slug) * len(MODES)} | "
          f"question sets: {len(questions_by_slug)} | questions: {total_questions}")
    priority_warnings = [warning for warning in warnings if "configured sections are absent" in warning]
    priority_warnings.extend(warning for warning in warnings if "oneLiner is empty" in warning)
    priority_warnings.extend(
        warning for warning in warnings
        if "configured sections are absent" not in warning and "oneLiner is empty" not in warning
    )
    for warning in priority_warnings[:25]:
        print(f"WARN  {warning}")
    if len(warnings) > 25:
        print(f"WARN  {len(warnings) - 25} additional warnings omitted")
    for error in errors:
        print(f"ERROR {error}")
    if errors:
        print(f"FAILED: {len(errors)} error(s), {len(warnings)} warning(s)")
        return 1
    print(f"OK: no structural errors ({len(warnings)} warning(s); missing generated sections are warnings)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
