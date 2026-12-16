# Licensing and third-party materials

Clinical Handbook uses separate terms for original application code and educational content. The licence files do not grant rights in third-party material, trademarks, model weights, external services or material whose provenance has not been established.

## Application code

Original application code, components, utilities and repository scripts are offered under the MIT License in LICENSE. Third-party packages and their bundled materials remain under their own upstream licences.

The provisional copyright notice uses SuperBenja6678 as requested. The maintainer should confirm whether a legal name or another rights-holder name should replace it before making a final public release.

## Educational content

LICENSE-CONTENT contains the complete CC BY 4.0 legal text. The intended scope is original human-authored educational content that the maintainer has the right to license and that is clearly identified as such.

The current AI-generated clinical entries, MCQs, explanations and generated topic data in data/entries, data/master-topics.json and public/data are excluded from a blanket CC BY grant pending a per-file source and rights review. This exclusion is deliberate: the repository does not contain consistent source citations, provenance records or human-review status for that corpus, so it is not possible to separate verified original material from possible third-party material reliably.

The CC BY file alone does not place the excluded corpus under CC BY. Once specific material has documented provenance, a human review, and a confirmed rights holder, the maintainer can identify that material and apply CC BY 4.0 to it.

## DeepSeek generation and terms reviewed

The checked-in generators identify the hosted API model as deepseek-v4-flash and call https://api.deepseek.com/chat/completions. This is use of the hosted API; it is not the same as redistributing or relying on an open-weight model licence.

The official [DeepSeek Open Platform Terms of Service](https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html) effective 29 April 2026 say that, subject to applicable law and the terms, DeepSeek assigns the user whatever rights, title and interests it has in API outputs. The terms also place responsibility for inputs and outputs on the developer, disclaim accuracy and non-infringement warranties, and require AI disclosure and human review for outputs used in educational or other materially consequential contexts.

That assignment is relevant, but it does not establish that every output is copyrightable, original, non-infringing or free of third-party text. It also does not grant rights in source material that may appear in an output. The current repository does not retain per-item citations that would let maintainers clear every recommendation against its source.

The repository's factual metadata records deepseek-v4-flash for the generated question sets, and all 502 current question sets are marked grounded=false. That is not evidence that the MCQs have source-based provenance.

## Third-party materials and exclusions

- Any copied or adapted guideline, textbook, website, table, dataset or image remains subject to its own rights and is excluded unless a separate licence or permission is recorded.
- public/logo.svg has no source or licence record in the repository and is excluded until its provenance is confirmed.
- Older MVP screenshots under scripts/ are not used in the README and are excluded until their authorship and currency are confirmed.
- The interface uses third-party package icons and fonts. They are not relicensed by this repository; retain their upstream notices and follow their respective package and font licences.
- DeepSeek names and model identifiers are used only to describe the generation process. No DeepSeek trademark, endorsement or model weights are included or licensed here.
- Any dependency source, generated bundle or external service output not authored by the project maintainer keeps its applicable terms.

No third-party attribution or licence notice should be removed. Add a specific attribution and licence record when material is cleared for inclusion.

## Important distinction

Structural validation, a generation timestamp, an AI disclosure, or an accuracy-correction pass does not establish clinical accuracy or rights ownership. This file records the current licensing boundary and unresolved provenance; it is not a claim that the full medical corpus is cleared for commercial reuse.
