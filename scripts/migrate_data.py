"""One-off maintenance pass over public/data (run once, then kept for reference).

1. Rewrites every entry and question filename to a canonical ASCII slug
   (see scripts/slugify.py) and updates the `slug` fields inside the JSON.
2. Sets each entry's inner `slug` field to match its filename, so the id the
   app holds is always the id in the URL.
3. Strips `rawMarkdown`, which duplicated `sections` verbatim and was never
   read by the app — it was ~48% of every entry payload.

Everything here is idempotent: re-running it on already-migrated data is a no-op.

Usage:
  python scripts/migrate_data.py --dry-run
  python scripts/migrate_data.py
"""

import argparse
import json
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from slugify import slugify  # noqa: E402

PROJECT_ROOT = Path(__file__).parent.parent.resolve()
PUB = PROJECT_ROOT / "public" / "data"
ENTRIES = PUB / "entries"
QUESTIONS = PUB / "questions"


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def build_slug_map(slugs):
    """Map each current slug to a unique canonical slug, preserving stability."""
    mapping = {}
    taken = set()
    for slug in sorted(slugs):
        candidate = slugify(slug) or "topic"
        if candidate in taken:
            n = 2
            while f"{candidate}-{n}" in taken:
                n += 1
            candidate = f"{candidate}-{n}"
        taken.add(candidate)
        mapping[slug] = candidate
    return mapping


def migrate_entries(dry_run: bool, renames: dict) -> tuple[int, int]:
    renamed = 0
    stripped = 0
    for path in sorted(ENTRIES.glob("*.json")):
        name = path.name
        if name.startswith("_"):
            continue
        mode = "ward" if ".ward.json" in name else "study" if ".study.json" in name else None
        if mode is None:
            continue
        old_slug = name[: -(len(mode) + 6)]
        new_slug = renames.get(old_slug, old_slug)
        data = read_json(path)

        changed = False
        if data.get("slug") != new_slug:
            data["slug"] = new_slug
            changed = True
        if "rawMarkdown" in data:
            del data["rawMarkdown"]
            stripped += 1
            changed = True

        target = ENTRIES / f"{new_slug}.{mode}.json"
        if changed:
            if not dry_run:
                write_json(target, data)
        if target != path:
            renamed += 1
            if not dry_run and path.exists():
                path.unlink()
    return renamed, stripped


def migrate_questions(dry_run: bool, renames: dict) -> int:
    renamed = 0
    for path in sorted(QUESTIONS.glob("*.json")):
        old_slug = path.stem
        new_slug = renames.get(old_slug, old_slug)
        data = read_json(path)
        changed = False
        if data.get("slug") != new_slug:
            data["slug"] = new_slug
            changed = True
        for q in data.get("questions") or []:
            if q.get("slug") != new_slug:
                q["slug"] = new_slug
                changed = True
        target = QUESTIONS / f"{new_slug}.json"
        if changed:
            if not dry_run:
                write_json(target, data)
        if target != path:
            renamed += 1
            if not dry_run and path.exists():
                path.unlink()
    return renamed


def norm_title(s: str) -> str:
    folded = "".join(c for c in unicodedata.normalize("NFKD", s) if ord(c) < 128)
    return " ".join(folded.lower().replace("'", "").split())


def retitle_slugs(dry_run: bool) -> int:
    """Give any leftover legacy slug a readable, title-derived one.

    A few topics were written by older sanitizers and came out mangled
    (`sj-gren-syndrome`, `vertigo-approach-bppv-labyrinthitis-m-ni-re-s`).
    Re-derive those from the topic title so the slug is stable and readable.
    """
    titles = {}
    for path in ENTRIES.glob("*.ward.json"):
        data = read_json(path)
        titles[path.name[: -len(".ward.json")]] = data.get("title", "")
    taken = set(titles)
    entry_targets = {}
    for slug, title in sorted(titles.items()):
        candidate = slugify(title)
        if not candidate or candidate == slug:
            continue
        if candidate in taken:
            continue
        taken.discard(slug)
        taken.add(candidate)
        entry_targets[slug] = candidate

    by_title = {norm_title(t): s for s, t in titles.items()}
    for old, new in list(entry_targets.items()):
        by_title.pop(norm_title(titles[old]), None)
        by_title[norm_title(titles[old])] = new

    question_targets = {}
    for path in QUESTIONS.glob("*.json"):
        data = read_json(path)
        target = by_title.get(norm_title(data.get("topic", "")))
        if target and target != path.stem:
            question_targets[path.stem] = target

    if entry_targets:
        print(f"title-derived entry slugs: {entry_targets}")
    if question_targets:
        print(f"title-derived question slugs: {question_targets}")

    if dry_run:
        return len(entry_targets) + len(question_targets)

    for old, new in entry_targets.items():
        for mode in ("ward", "study"):
            src = ENTRIES / f"{old}.{mode}.json"
            if not src.exists():
                continue
            data = read_json(src)
            data["slug"] = new
            write_json(ENTRIES / f"{new}.{mode}.json", data)
            src.unlink()
    for old, new in question_targets.items():
        src = QUESTIONS / f"{old}.json"
        if not src.exists():
            continue
        data = read_json(src)
        data["slug"] = new
        for q in data.get("questions") or []:
            q["slug"] = new
        write_json(QUESTIONS / f"{new}.json", data)
        src.unlink()

    return len(entry_targets) + len(question_targets)


def main() -> int:
    ap = argparse.ArgumentParser(description="Canonicalise slugs and trim entry payloads.")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    entry_slugs = {
        p.name[: -len(".ward.json")] for p in ENTRIES.glob("*.ward.json")
    } | {p.name[: -len(".study.json")] for p in ENTRIES.glob("*.study.json")}
    question_slugs = {p.stem for p in QUESTIONS.glob("*.json")}
    all_slugs = entry_slugs | question_slugs

    entry_map = build_slug_map(entry_slugs)
    question_map = build_slug_map(question_slugs)
    unified = {**entry_map, **{k: v for k, v in question_map.items() if k not in entry_map}}

    changed = {k: v for k, v in unified.items() if k != v}
    print(f"slugs to rewrite: {len(changed)} of {len(all_slugs)}")
    by_slug: dict[str, list[str]] = {}
    for old, new in unified.items():
        by_slug.setdefault(new, []).append(old)
    collisions = {new: olds for new, olds in by_slug.items() if len(olds) > 1}
    if collisions:
        print(f"  collision-disambiguated: {collisions}")

    renamed_e, stripped = migrate_entries(args.dry_run, entry_map)
    renamed_q = migrate_questions(args.dry_run, question_map)
    print(f"entry files renamed: {renamed_e}, question files renamed: {renamed_q}")
    print(f"rawMarkdown removed from: {stripped} entries")
    retitled = retitle_slugs(args.dry_run)
    print(f"title-derived renames: {retitled}")
    if args.dry_run:
        print("\n(dry run — nothing written)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
