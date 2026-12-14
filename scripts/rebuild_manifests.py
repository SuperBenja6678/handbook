"""Rebuild the runtime manifests from the files actually on disk.

`public/data/` is the single source of truth: the app fetches
`public/data/manifest.json`, `public/data/entries/<slug>.{ward,study}.json`
and `public/data/questions/<slug>.json` at runtime. Hand-maintained manifests
drift from the files (missing topics, stale entries), so they are derived here
instead of being appended to by hand.

Usage:
  python scripts/rebuild_manifests.py          # rewrite both manifests
  python scripts/rebuild_manifests.py --check  # exit 1 if either is stale
"""

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent.resolve()
PUB = PROJECT_ROOT / "public" / "data"
ENTRIES = PUB / "entries"
QUESTIONS = PUB / "questions"
MANIFEST = PUB / "manifest.json"
Q_MANIFEST = PUB / "questions-manifest.json"

HIGH_YIELD = {"EMERGENCY", "URGENT"}


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def entry_pairs():
    ward = {p.name[: -len(".ward.json")] for p in ENTRIES.glob("*.ward.json")}
    study = {p.name[: -len(".study.json")] for p in ENTRIES.glob("*.study.json")}
    return ward, study


def build_topic_manifest():
    ward, study = entry_pairs()
    topics = []
    for slug in sorted(ward & study):
        data = read_json(ENTRIES / f"{slug}.ward.json")
        acuity = data.get("acuity", "ROUTINE")
        topics.append(
            {
                "slug": slug,
                "title": data.get("title", slug),
                "system": data.get("system", "Uncategorised"),
                "subSystem": data.get("subSystem", ""),
                "acuity": acuity,
                "highYield": acuity in HIGH_YIELD,
            }
        )
    topics.sort(key=lambda t: (t["system"], t["title"].lower()))
    return topics


def build_quiz_manifest():
    topics = []
    for path in sorted(QUESTIONS.glob("*.json")):
        data = read_json(path)
        questions = data.get("questions") or []
        if not questions:
            continue
        topics.append(
            {
                "slug": path.name[: -len(".json")],
                "topic": data.get("topic", path.stem),
                "system": data.get("system", "Uncategorised"),
                "subSystem": data.get("subSystem", ""),
                "acuity": data.get("acuity"),
                "count": len(questions),
            }
        )
    topics.sort(key=lambda t: (t["system"], t["topic"].lower()))
    return topics


def write_if_changed(path: Path, payload, check_only: bool) -> bool:
    text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    current = path.read_text(encoding="utf-8") if path.exists() else None
    if current == text:
        print(f"up to date: {path.relative_to(PROJECT_ROOT)}")
        return False
    if check_only:
        print(f"STALE: {path.relative_to(PROJECT_ROOT)}")
        return True
    path.write_text(text, encoding="utf-8")
    print(f"wrote: {path.relative_to(PROJECT_ROOT)} ({len(payload)} entries)")
    return True


def main() -> int:
    ap = argparse.ArgumentParser(description="Rebuild public/data manifests from disk.")
    ap.add_argument("--check", action="store_true", help="Verify manifests are current.")
    args = ap.parse_args()

    if not ENTRIES.is_dir():
        print(f"ERROR: entries dir not found: {ENTRIES}")
        return 1

    stale = False
    stale |= write_if_changed(MANIFEST, build_topic_manifest(), args.check)
    if QUESTIONS.is_dir():
        stale |= write_if_changed(Q_MANIFEST, build_quiz_manifest(), args.check)
    if args.check and stale:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
