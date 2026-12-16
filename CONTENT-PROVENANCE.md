# Clinical content provenance and review status

This note describes the current metadata in the main branch. It does not certify the clinical accuracy, copyright status or completeness of any entry.

## What the files record

- Ward and Study JSON entries include generation metadata such as model and timestamp.
- Question-set JSON files include model, generation timestamp and a grounded flag.
- The current question manifest lists 502 sets containing 12,237 questions.

All 502 question sets in the current main branch are marked grounded=false. No question set has a source or reference list, and individual questions do not record human reviewer, review date or review status. Clinical entry files also do not consistently record source references or a review status.

These fields describe how files were generated. They are not evidence that a clinician checked them.

## Current generation provenance

Generation scripts call the DeepSeek API with model identifier deepseek-v4-flash. Entry and question files may retain model and generation-time metadata. The generation prompts prefer UK and Irish practice and refer to sources such as NICE, BNF, SIGN, BTS and HSE; the repository does not link every recommendation to a specific source and version.

The current question sets are not source-grounded according to their own metadata. Do not describe the corpus as fully clinically validated or source-verified.

## Recommended record for future content

New or revised clinical material should carry, at minimum:

- source title and direct URL or DOI;
- jurisdiction;
- publication or update date and access date;
- the specific recommendation supported by the source;
- whether the text was AI-generated or materially adapted;
- review status, reviewer role and review date;
- a short uncertainty note where guidance conflicts.

Use explicit review states such as unreviewed, source-checked and clinically reviewed. A generated entry should start as unreviewed. A structural validator can check that metadata exists and is well-formed, but only a qualified human review can assess clinical correctness.

## Existing quality work

Main has no GitHub Actions workflow or dedicated data-validation command today. This release-preparation branch proposes a structural data validator, validator unit tests and CI checks. The checks verify file shape and consistency; they cannot establish clinical correctness or rights ownership. Open draft pull request #1 contains overlapping work and must be reconciled with the latest main-branch content corrections. Nothing becomes active on `main` until reviewed and merged.
