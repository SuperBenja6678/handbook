"""Canonical slug helper — the single definition of a topic slug.

Slugs are used as filenames under `public/data/entries/` and
`public/data/questions/`, and as opaque ids in the app's manifests, so they
must be ASCII-only: no em dashes, apostrophes, ampersands, accents or
parentheses. Non-ASCII filenames work in browsers but break on NFC/NFD
normalisation drift (e.g. macOS checkouts) and on some static hosts.

Every script that creates or reads a slug must import `slugify` from here so a
topic can never end up with two different filenames.
"""

import re
import unicodedata


def slugify(title: str) -> str:
    """Convert a topic title to a lowercase ASCII slug.

    Accents are transliterated (`Guillain-Barré` -> `guillain-barre`), then
    every remaining character that is not a-z, 0-9, whitespace or hyphen is
    replaced with a hyphen, runs of hyphens are collapsed and the result is
    trimmed. Always returns a non-empty string for a non-empty title.
    """
    folded = unicodedata.normalize("NFKD", title)
    folded = folded.encode("ascii", "ignore").decode("ascii")
    slug = folded.lower()
    slug = re.sub(r"['\u2018\u2019`\u00b4]", "", slug)
    slug = re.sub(r"[^a-z0-9\s-]", "-", slug)
    slug = re.sub(r"\s+", "-", slug)
    slug = re.sub(r"-+", "-", slug)
    return slug.strip("-")


SLUG_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def is_canonical(slug: str) -> bool:
    """True when `slug` is ASCII-only, lowercase and hyphen-separated."""
    return bool(SLUG_RE.match(slug))
