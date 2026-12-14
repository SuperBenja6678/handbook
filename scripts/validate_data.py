"""Validate the runtime data in public/data/ — the CI gate for content integrity.

The app renders a topic by looking up each canonical section name (declared in
`src/lib/types.ts`) inside the entry's `sections` map. When that lookup fails
the section is silently dropped, so a content/punctuation drift can hide, say,
an Escalation Criteria card without anyone noticing. This script re-implements
the app's matcher in Python and fails the build when the two disagree.

Checks (errors, exit 1):
  * slug is canonical ASCII (scripts/slugify.py)
  * every manifest entry has both a ward and a study file, and the manifest
    metadata matches the file
  * no duplicate slugs or titles; no orphan files
  * entry `slug` field matches its filename
  * manifest.json / questions-manifest.json are up to date
  * question sets are structurally sound (answer index, option count/dupes,
    explanation, slug/topic consistency)

Checks (warnings, exit 0):
  * canonical sections that are genuinely absent from the generated content

Usage:
  python scripts/validate_data.py
"""

import json
import re
import sys
import unicodedata
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent.resolve()
PUB = PROJECT_ROOT / "public" / "data"
ENTRIES = PUB / "entries"
QUESTIONS = PUB / "questions"
TYPES_TS = PROJECT_ROOT / "src" / "lib" / "types.ts"

sys.path.insert(0, str(Path(__file__).parent))
from slugify import is_canonical  # noqa: E402
import rebuild_manifests  # noqa: E402

DASHES = "\u2010\u2011\u2012\u2013\u2014\u2015\u2212"
QUOTES = "\u2018\u2019\u201a\u201b\u2032\u00b4`'\"\u201c\u201d\u201e\u2033"
ACUITIES = {"EMERGENCY", "URGENT", "ROUTINE", "CHRONIC"}


def normalize_section_name(name: str) -> str:
    """Must stay in sync with normalizeSectionName() in src/lib/types.ts."""
    out = unicodedata.normalize("NFC", name).lower()
    out = "".join("'" if c in "'\u2018\u2019\u201a\u201b\u2032\u00b4`" else c for c in out)
    out = "".join('"' if c in '"\u201c\u201d\u201e\u2033' else c for c in out)
    out = "".join("-" if c in DASHES else c for c in out)
    out = out.replace("\u00a0", " ").replace("\u200b", "")
    return re.sub(r"\s+", " ", out).strip()


def compact_section_name(name: str) -> str:
    """Last-resort key: letters and digits only, numbering prefix removed."""
    out = re.sub(r"^\d+\.\s*", "", normalize_section_name(name))
    return re.sub(r"[^a-z0-9]", "", out)


def read_section_meta() -> dict[str, list[str]]:
    """Read canonical section names straight out of src/lib/types.ts.

    Parsing the TypeScript keeps the single source of truth in the app: if a
    meta name changes there, this validator checks the data against the new
    name immediately.
    """
    source = TYPES_TS.read_text(encoding="utf-8")

    def names_for(const_name: str) -> list[str]:
        block = re.search(
            rf"export const {const_name}[^=]*=\s*\[(.*?)\n\];", source, re.S
        )
        if not block:
            raise SystemExit(f"ERROR: could not find {const_name} in {TYPES_TS}")
        names = []
        for match in re.finditer(
            r"name:\s*(?:\"((?:[^\"\\]|\\.)*)\"|'((?:[^'\\]|\\.)*)')", block.group(1)
        ):
            body = match.group(1) if match.group(1) is not None else match.group(2)
            names.append(body.replace("\\\"", '"').replace("\\'", "'"))
        if not names:
            raise SystemExit(f"ERROR: no section names parsed from {const_name}")
        return names

    return {
        "ward": names_for("WARD_SECTION_META"),
        "study": names_for("STUDY_SECTION_META"),
    }


def find_section(sections: dict, meta_name: str):
    """Port of findSectionContent(): exact -> normalized -> compact match."""
    if meta_name in sections:
        return meta_name
    target = normalize_section_name(meta_name)
    for key in sections:
        if normalize_section_name(key) == target:
            return key
    target = compact_section_name(meta_name)
    for key in sections:
        if compact_section_name(key) == target:
            return key
    return None


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    meta = read_section_meta()
    manifest_path = PUB / "manifest.json"
    if not manifest_path.exists():
        print("ERROR: public/data/manifest.json not found")
        return 1
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    # ---- manifests are derived, never hand-edited -------------------------
    topic_expect = rebuild_manifests.build_topic_manifest()
    quiz_expect = rebuild_manifests.build_quiz_manifest()
    if manifest != topic_expect:
        errors.append("manifest.json is stale or hand-edited — run scripts/rebuild_manifests.py")
    if QUESTIONS.is_dir():
        quiz_manifest_path = PUB / "questions-manifest.json"
        current_quiz = (
            json.loads(quiz_manifest_path.read_text(encoding="utf-8"))
            if quiz_manifest_path.exists()
            else None
        )
        if current_quiz != quiz_expect:
            errors.append("questions-manifest.json is stale — run scripts/rebuild_manifests.py")

    # ---- slugs and duplicate titles --------------------------------------
    seen_slugs: set[str] = set()
    seen_titles: dict[str, str] = {}
    for topic in manifest:
        slug = topic["slug"]
        if not is_canonical(slug):
            errors.append(f"{slug}: slug is not canonical ASCII (see scripts/slugify.py)")
        if slug in seen_slugs:
            errors.append(f"{slug}: duplicate slug in manifest")
        seen_slugs.add(slug)
        title_key = " ".join(topic["title"].lower().split())
        if title_key in seen_titles:
            errors.append(f"{slug}: duplicate title, also used by {seen_titles[title_key]}")
        seen_titles[title_key] = slug
        if topic["acuity"] not in ACUITIES:
            errors.append(f"{slug}: unknown acuity {topic['acuity']!r}")
        if topic["highYield"] != (topic["acuity"] in {"EMERGENCY", "URGENT"}):
            errors.append(f"{slug}: highYield disagrees with acuity")

    # ---- entries: files, metadata, sections ------------------------------
    missing_sections: dict[str, dict[str, int]] = {"ward": {}, "study": {}}
    on_disk = {p.name[: -len(".ward.json")] for p in ENTRIES.glob("*.ward.json")}
    orphan = on_disk - seen_slugs
    for slug in sorted(orphan):
        errors.append(f"{slug}: entry file exists but is not in the manifest")

    for topic in manifest:
        slug = topic["slug"]
        for mode in ("ward", "study"):
            path = ENTRIES / f"{slug}.{mode}.json"
            if not path.exists():
                errors.append(f"{slug}: missing {mode} entry file")
                continue
            data = json.loads(path.read_text(encoding="utf-8"))
            if data.get("slug") != slug:
                errors.append(f"{slug}.{mode}: inner slug {data.get('slug')!r} != filename")
            for field in ("title", "system", "acuity"):
                if not data.get(field):
                    errors.append(f"{slug}.{mode}: missing {field}")
            if data.get("acuity") != topic["acuity"]:
                errors.append(f"{slug}.{mode}: acuity differs from manifest")
            if not data.get("oneLiner"):
                warnings.append(f"{slug}.{mode}: no oneLiner (renders blank)")
            sections = data.get("sections") or {}
            if not sections:
                errors.append(f"{slug}.{mode}: no sections")
                continue
            for canonical in meta[mode]:
                if find_section(sections, canonical) is None:
                    missing_sections[mode][canonical] = (
                        missing_sections[mode].get(canonical, 0) + 1
                    )

    # ---- questions -------------------------------------------------------
    for path in sorted(QUESTIONS.glob("*.json")):
        slug = path.stem
        if not is_canonical(slug):
            errors.append(f"questions/{path.name}: slug is not canonical ASCII")
        if slug not in seen_slugs:
            errors.append(f"questions/{path.name}: no matching entry in the manifest")
        data = json.loads(path.read_text(encoding="utf-8"))
        questions = data.get("questions") or []
        if not questions:
            warnings.append(f"questions/{path.name}: empty set (quiz hidden for this topic)")
            continue
        if data.get("slug") != slug:
            errors.append(f"questions/{path.name}: inner slug {data.get('slug')!r} != filename")
        if data.get("count") != len(questions):
            errors.append(f"questions/{path.name}: count field disagrees with questions")
        for q in questions:
            qid = q.get("id", "<no id>")
            options = q.get("options") or []
            answer = q.get("answerIndex")
            if not isinstance(answer, int) or not 0 <= answer < len(options):
                errors.append(f"questions/{path.name} {qid}: answerIndex out of range")
            if len(options) != 5:
                errors.append(f"questions/{path.name} {qid}: expected 5 options, got {len(options)}")
            if len(set(options)) != len(options):
                errors.append(f"questions/{path.name} {qid}: duplicate options")
            if not q.get("explanation"):
                errors.append(f"questions/{path.name} {qid}: empty explanation")
            if q.get("slug") != slug:
                errors.append(f"questions/{path.name} {qid}: question slug mismatch")

    # ---- report ----------------------------------------------------------
    for mode, counts in missing_sections.items():
        if not counts:
            continue
        total = sum(counts.values())
        warnings.append(f"{mode} mode: {total} canonical sections absent from generated content")
        for name, count in sorted(counts.items(), key=lambda kv: -kv[1]):
            warnings.append(f"    {count:>3}x {name}")

    print(f"topics: {len(manifest)}  question sets: {len(quiz_expect)}")
    for warning in warnings:
        print(f"WARN  {warning}")
    for error in errors:
        print(f"ERROR {error}")
    print()
    if errors:
        print(f"FAILED: {len(errors)} error(s), {len(warnings)} warning(s)")
        return 1
    print(f"OK: no errors ({len(warnings)} warning(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())
