"""Build public/data/search-index.json — a compact full-text index for the app.

Searching titles and systems is not enough once the sidebar is the only entry
point ("amylase" should find pancreatitis). Loading all 33MB of entries to
search them is not an option, so each topic gets a small bag of distinctive
tokens taken from its own content. The app fetches this file lazily, the first
time a query is typed, and matches against it.

Usage:
  python scripts/build_search_index.py          # write the index
  python scripts/build_search_index.py --check  # exit 1 if stale (CI)
"""

import argparse
import json
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent.resolve()
PUB = PROJECT_ROOT / "public" / "data"
ENTRIES = PUB / "entries"
INDEX = PUB / "search-index.json"
MANIFEST = PUB / "manifest.json"

TOKENS_PER_TOPIC = 110
MIN_TOKEN_LEN = 4

STOPWORDS = set(
    """
    with that this from have been were their there they them than then when which
    while what will your you should could would about above after again against
    also because before being below between both each else more most much must
    need only other over same some such take than through under until very what
    when where which while whom why within without would says said consider
    patient patients history exam examination findings finding check always never
    often usually review repeat assess assessment include includes including
    like likely less least first second third next also note notes seen signs
    sign symptom symptoms cause causes caused treat treated treatment treatments
    management manage mg dose doses daily hours hour days day week weeks
    """.split()
)


def tokens_from(text: str) -> list[str]:
    text = re.sub(r"[`*#>|_-]", " ", text.lower())
    found = re.findall(r"[a-z][a-z0-9]{3,}", text)
    return [t for t in found if t not in STOPWORDS]


def build_index() -> list[dict]:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    index = []
    for topic in manifest:
        counts: dict[str, int] = {}
        for mode in ("ward", "study"):
            path = ENTRIES / f"{topic['slug']}.{mode}.json"
            if not path.exists():
                continue
            data = json.loads(path.read_text(encoding="utf-8"))
            text = " ".join(
                [data.get("oneLiner", ""), data.get("title", "")]
                + list((data.get("sections") or {}).values())
            )
            for token in tokens_from(text):
                counts[token] = counts.get(token, 0) + 1
        ranked = sorted(counts, key=lambda t: (-counts[t], t))[:TOKENS_PER_TOPIC]
        index.append({"slug": topic["slug"], "terms": " ".join(ranked)})
    return index


def main() -> int:
    ap = argparse.ArgumentParser(description="Build the runtime search index.")
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()

    payload = build_index()
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"
    current = INDEX.read_text(encoding="utf-8") if INDEX.exists() else None
    if current == text:
        print(f"up to date: {INDEX.relative_to(PROJECT_ROOT)}")
        return 0
    if args.check:
        print("STALE: public/data/search-index.json — run scripts/build_search_index.py")
        return 1
    INDEX.write_text(text, encoding="utf-8")
    print(
        f"wrote: {INDEX.relative_to(PROJECT_ROOT)} "
        f"({len(payload)} topics, {len(text) / 1024:.0f}kB)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
