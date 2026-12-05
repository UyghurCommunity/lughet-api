# Contributing to Lughet

Use a branch and open a pull request against `main`. Document the entry ID, what changed, and why.

## Propose a word or correction

1. Open the contribution desk at `docs/contribute.html` from a local server, or use a GitHub issue form. Include the headword, an English definition, and the part of speech. Include the existing entry ID for a correction. Provide both the Uyghur sentence and English translation for an example you want included in the lexicon. [Contribution desk](https://uyghurcommunity.github.io/lughet-api/docs/contribute.html) · [New word](.github/ISSUE_TEMPLATE/word-proposal.yml) · [Correction](.github/ISSUE_TEMPLATE/correction.yml)
2. Write definitions and examples yourself. Record who created the material and confirm eligibility for CC0 dedication. Exclude text from copyrighted dictionaries, books, websites, and CC BY-SA sources such as Uyghur Wikipedia. Keep audio at `null` unless you can document the recording's licence, public credit, and consent from the recorder and speaker.
3. Validate and download the pending JSON from the contribution desk. Add it under `proposals/` in a PR, or paste it into a GitHub issue. Run `npm run check:proposals` after adding a file. The browser and CLI share a proposal validator.

## Review and promote

1. Ask a native Uyghur speaker to review spelling, meaning, part of speech, examples and translations, Latin and Cyrillic spellings, related entries, and any dialect or usage claims. Ask them to record what they reviewed and what needs correcting. [Native-speaker review form](.github/ISSUE_TEMPLATE/native-speaker-review.yml)
2. Verify the source and the rights for each piece of material, and link the review and source in the data PR. Keep unresolved entries as `draft`.
3. For a reviewed entry from the expansion batch, move the entry to `data/lexicon.json` and remove its batch copy in the same PR. Preserve its ID and source IDs, and keep the expansion source available in the combined dataset. Set `reviewStatus` to `reviewed`, `reviewedAt` to the UTC date of review, and `reviewedBy` to the reviewer’s approved public credit if they consent. For a starter entry, update it in place. Leave the original intake proposal pending as a record and link the promotion PR from the issue or proposal discussion.
4. Bump `DATASET_VERSION` in `scripts/lexicon.mjs` when the data changes. It is separate from the package version, so a code-only release keeps the dataset version. Regenerate and test the dataset.

```sh
npm run generate:data
npm run check
npm run check:proposals
npm test
```

The separately sourced v0.2.0 expansion batch contains 467 drafts. All new headwords, Latin lookup hints, definitions, parts of speech, examples, and Cyrillic spellings need native-speaker review, including the Uyghur lookup strings in new tests. A maintainer makes the release decision after review.
