# Clinical Handbook

Clinical Handbook is an educational reference for medical students and junior doctors. It organizes common clinical topics into a quick Ward view and a more detailed Study view, with pattern-recognition questions for practice.

The project is intended to make structured clinical learning easier to navigate. It is not a clinical decision-support system.

**Live preview:** [handbook-ra8k.vercel.app](https://handbook-ra8k.vercel.app/)

## What is in the repository

The current data manifests list **546 clinical topics across 34 systems**. The question manifest covers **502 topics and 12,237 MCQs**. Each topic has Ward and Study entries.

Counts are calculated from public/data/manifest.json and public/data/questions-manifest.json. They describe the files in the current main branch and may change as the datasets are maintained.

## Features

- **Ward view** presents a concise, scan-friendly clinical summary.
- **Study view** adds explanatory sections on pattern recognition, pathophysiology, investigations, management, differentials and escalation.
- **Quiz mode** offers single-best-answer questions across recognition, diagnosis, treatment, next steps and red flags.
- **Topic navigation and search** organize topics by system and match topic titles and metadata.
- **Notes and bookmarks** help mark topics during the current page session. They are held in page state and do not persist after a reload.
- **Responsive layout** adapts the topic browser and reader to smaller screens.

Offline access and installable PWA behavior are not currently provided on main; there is no service worker or offline cache in this branch.

## Clinical and provenance limits

The clinical entries and MCQs are AI-generated, primarily with DeepSeek V4 Flash through the DeepSeek API. The current files record model and generation metadata. All 502 question sets are marked grounded=false, and the repository does not consistently record source citations or item-level human review status.

The material may contain errors or outdated recommendations. A recent main-branch commit records a correction pass across 520 topics, but that does not establish that the full dataset is clinically validated. Structural checks and editorial review cannot replace current clinical sources or local protocols.

**Educational use only.** This project is not medical advice and is not a substitute for clinical judgement, local protocols or senior medical advice. Independently verify recommendations, contraindications, thresholds and medication doses with current authoritative sources before use.

Read [CONTENT-PROVENANCE.md](CONTENT-PROVENANCE.md) for what the data records today and what a future content review should capture.

## Technology

- Next.js 15 with the App Router
- React 19 and TypeScript
- Tailwind CSS 4
- Python scripts for topic, entry and question generation
- Static JSON files for topic and question data
- DeepSeek V4 Flash API for generation scripts
- Vercel deployment; the app itself does not need an API key

The browser app reads its clinical data from public/data. Generation scripts use the topic list and write or synchronize JSON data for publication. The app has no user accounts or runtime database; notes and bookmarks remain in page memory.

## Run locally

Requirements: Node.js 20 or newer, npm, and Python 3.10 or newer for the data tools and validator.

    git clone https://github.com/SuperBenja6678/handbook.git
    cd handbook
    npm ci
    npm run dev

Open http://localhost:3000.

Available checks on this branch:

    npm run lint
    npm run typecheck
    npm test
    npm run validate:data
    npm run build

For a production server:

    npm run build
    npm run start

The running app does not require credentials. Only the content-generation scripts need a DeepSeek API key. Copy .env.example to .env and set DEEPSEEK_API_KEY locally before running a generator. Never commit the populated file.

Example generation commands:

    python scripts/batch_generate.py --priority WEEK_1
    python scripts/generate_entry.py "Topic Name" "System" "Sub-system" "URGENT"
    python scripts/generate_questions.py --slug topic-slug
    python scripts/sync_new_topics.py

Generation may overwrite or add clinical material. Review the generated output against current sources before publishing it.

## Data layout

- data/master-topics.json contains the generation topic list.
- data/entries contains working Ward and Study entries.
- public/data/manifest.json lists topics and their metadata.
- public/data/entries contains the published Ward and Study JSON entries.
- public/data/questions-manifest.json lists topics with question sets and item counts.
- public/data/questions contains the MCQs and explanations.

The question manifest is the source for the topic and item counts shown above. Generated metadata is provenance, not evidence of clinical review.

## Screenshots

No screenshots are included here. The repository has older MVP captures, but they do not represent a verified current production screen.

## Quality status

This branch adds a structural data validator, unit tests for its MCQ checks, and a GitHub Actions workflow for lint, type-checking, tests, data validation and build. The validator checks JSON structure, manifest/file agreement, required metadata, section gaps and MCQ structure. Missing generated sections are warnings because topic coverage varies. These checks cannot judge whether a clinical statement or selected answer is medically correct.

The current `main` branch does not yet include these checks. The open [audit pull request #1](https://github.com/SuperBenja6678/handbook/pull/1) contains overlapping validation and CI work and must be reconciled with the latest content corrections before either set of changes is merged.

## Contributing

Bug reports, interface improvements and carefully sourced content corrections are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening an issue or pull request. Clinical changes require reputable, dated sources, jurisdiction details and human review.

## Licensing

Original application code is offered under the MIT License. CC BY 4.0 is reserved for clearly identified original human-authored educational material whose rights are established. The AI-generated clinical dataset and third-party assets are excluded pending a source and rights audit. See [LICENSING.md](LICENSING.md), [LICENSE](LICENSE) and [LICENSE-CONTENT](LICENSE-CONTENT).
