# Contributing

Thank you for helping improve Clinical Handbook. Contributions should make the project easier to use, safer to learn from and easier to maintain.

## Ways to contribute

- Report a reproducible bug or accessibility problem.
- Suggest a topic and explain its intended audience and system.
- Correct a clinical statement with current, reputable sources.
- Improve the interface, responsive behavior or documentation.
- Add or improve code checks.
- Improve the data-generation and validation scripts.

For a bug, include the page or topic, steps to reproduce, expected behavior and actual behavior. Do not include patient details or identifiable screenshots.

For a topic request, explain the learning need and whether the topic belongs in Ward, Study or both. Do not generate content solely to increase topic counts.

## Clinical content requirements

Clinical corrections and additions must include:

1. A direct citation to a reputable source, preferably an official guideline, regulator, professional body or peer-reviewed review.
2. The source publication or last-updated date, plus the date you accessed it.
3. The country or jurisdiction the recommendation applies to.
4. A short explanation of what the source supports and what text changed.
5. A note about uncertainty or conflicting recommendations.

Check medication name, formulation, dose, route, frequency, duration, contraindications and relevant patient groups. Verify clinical thresholds and escalation criteria against the cited source. Identify local variation instead of presenting one jurisdiction's practice as universal.

Do not copy proprietary guideline, textbook or website wording, tables or figures. Summarize in your own words and link to the source. Do not imply that a generated answer is validated because it sounds plausible. AI-generated clinical corrections must be reviewed by a human before they are proposed for publication.

The repository currently does not record source citations and human review status consistently. See CONTENT-PROVENANCE.md and include provenance when proposing new clinical material.

## Privacy, security and rights

Never submit:

- Patient-identifiable information, hospital or record numbers, dates or combinations that could identify a patient.
- Clinical screenshots, scans or photographs that identify a person, institution or care setting.
- API keys, access tokens, passwords, private configuration or other secrets.
- Text, images, datasets or other material you are not authorized to redistribute.

Keep local credentials in .env or environment variables. Do not include values in logs, examples, commits, issues or pull requests. The repository ignores environment files; .env.example must contain placeholders only.

## Pull request process

1. Open an issue for significant interface or architecture changes so the scope can be discussed.
2. Keep each pull request focused and explain the user or maintenance problem it addresses.
3. For clinical changes, include citations, jurisdiction, source dates, uncertainty and review status.
4. For code changes, include a concise description, screenshots only when safe and useful, and the checks you ran.
5. Update data manifests or generation scripts when a change requires them; do not hand-edit derived files without explaining why.
6. Request review and respond to feedback before merging.

The maintainer makes the final merge decision. No response-time or release schedule is promised.

## Local checks

From the repository root, install dependencies and run the checks proposed on this branch:

    npm ci
    npm run lint
    npm run typecheck
    npm test
    npm run validate:data
    npm run build

`npm test` runs the Python unit tests for the structural data validator and therefore needs Python 3.10 or newer. `npm run validate:data` checks published JSON structure and manifest consistency; it cannot establish clinical accuracy or source rights. Missing configured sections and blank generated sections are reported as warnings for maintainer review.

These commands and the GitHub Actions workflow are proposed on this branch. They are not active on `main` until the pull request is reviewed and merged. The separate draft audit pull request #1 contains overlapping work and needs reconciliation with the latest main-branch data. Report honestly which commands you actually ran.
