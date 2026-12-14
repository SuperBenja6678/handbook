# Clinical Handbook

A personal clinical reference for junior doctors: 546 ward topics, each written
twice — a scannable **Ward** view for the moment you are standing at the
bedside, and a deeper **Study** view for the same topic — plus 12,237
pattern-recognition MCQs across 494 topics.

Static Next.js site: no database, no accounts, no server state. Content is
generated offline by the scripts in `scripts/` and served as JSON from
`public/data/`.

This branch additionally ships the same app as an **offline Android app** via
Capacitor (see [Android](#android)). The quiz is not part of this build: the
README below describes the web app, and the quiz-only files are absent here.

## Stack

- Next.js 15 (App Router, static export-friendly) + React 19
- Tailwind CSS v4 (CSS-first config in `src/app/globals.css`)
- `react-markdown` + `remark-gfm` for the entry bodies
- Vitest for the unit tests

## Running it

```bash
npm install
npm run dev          # http://localhost:3000
```

Checks, the same set CI runs:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run validate:data
```

## Data model

`public/data/` is the **single source of truth** and is what the app fetches at
runtime. There is no separate `data/` copy to sync.

```
public/data/
├── manifest.json            # 546 topics: slug, title, system, subSystem, acuity, highYield
├── questions-manifest.json  # 494 topics that have a quiz, with question counts
├── search-index.json        # per-topic token bag for full-text search (~500kB, fetched lazily)
├── entries/
│   ├── <slug>.ward.json     # { title, slug, system, subSystem, acuity, oneLiner, sections, metadata }
│   └── <slug>.study.json
└── questions/
    └── <slug>.json          # { topic, slug, system, count, questions: [...] }
```

Every entry's `sections` is a map of **canonical section name → markdown**. The
canonical names live in `src/lib/types.ts` (`WARD_SECTION_META`,
`STUDY_SECTION_META`); the viewer renders them in that order and shows an
explicit "not written for this entry yet" card when one is missing, so a gap is
visible instead of silently dropped.

Slugs are canonical ASCII (`scripts/slugify.py`) — no em dashes, accents or
apostrophes — because they double as filenames and URLs.

## Data pipeline

Content is generated with DeepSeek and needs `DEEPSEEK_API_KEY` in the
environment (see `.env.example`); nothing in the repo contains a key.

```bash
python scripts/batch_generate.py --priority WEEK_1      # batch: entries for many topics
python scripts/generate_entry.py "Topic" "System" "Sub" "URGENT"
python scripts/generate_questions.py --slug <slug>      # MCQs for one topic
python scripts/rebuild_manifests.py                     # derive manifests from the files
python scripts/build_search_index.py                    # rebuild search-index.json
python scripts/validate_data.py                         # integrity gate (CI)
python scripts/migrate_data.py --dry-run                # canonicalise slugs / trim payloads
```

`rebuild_manifests.py` and `build_search_index.py` take `--check` to fail when
the checked-in derived files are stale, which is how CI catches hand-edited
manifests.

`validate_data.py` re-implements the app's section matcher in Python and fails
on: non-canonical slugs, duplicate titles, missing or orphan entry files,
manifest drift, entry metadata that disagrees with the manifest, and malformed
question sets (answer index, option count, duplicates, empty explanations).

## How the app is organised

```
src/app/page.tsx            # the whole viewer: dashboard, system list, topic reader
src/components/QuizRunner   # shared MCQ UI (keyboard: 1-5 to answer, Enter to continue)
src/components/TopicQuiz    # loads one topic's questions
src/components/SystemQuizView # merges a whole system's questions
src/lib/types.ts            # data types, section metadata, section matching
src/lib/url-state.ts        # ?topic=…&mode=… <-> view state
src/lib/search.ts           # content search over search-index.json
src/lib/storage.ts          # localStorage for notes + bookmarks
```

- **Deep links**: `/?topic=acute-pancreatitis&mode=study` and `/?system=Cardiology`.
  Navigation pushes a history entry; switching Ward/Study/Quiz replaces it.
- **Notes and bookmarks** are stored in `localStorage` per browser
  (`handbook.v1.notes`, `handbook.v1.bookmarks`) — private to the device, and
  they survive a reload.
- **Search** matches titles, systems and sub-systems immediately, then fetches
  `search-index.json` on demand to match words inside the entries; those hits
  are labelled "in text".
- **Installable**: `public/manifest.webmanifest` + icons make it installable to
  an Android/iOS home screen (PWA). It is a website, not a packaged app.

## Android

The web app is wrapped with Capacitor and packaged as an APK by the
`Android Build` workflow (`.github/workflows/android-build.yml`), which runs on
pushes to this branch and on demand:

```
npm run build:android     # next build (static export to out/) + cap sync android
```

Capacitor copies `out/` into `android/app/src/main/assets/public`, so the 546
entries ship inside the APK and the app works with no network at all. Enabling
the GitHub Pages-style deep-link URLs inside the WebView is unnecessary: the
query-string routing works against the bundled files.

Local prerequisites for a real APK build are a JDK 21 and the Android SDK
(`./gradlew assembleDebug` inside `android/`). CI does this and uploads
`clinical-handbook-debug-apk`.

## Safety

Content is AI-generated. The footer of every entry says so, and the app tells
you when a section is missing. Always verify doses and protocols against local
guidelines before acting.
