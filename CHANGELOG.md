# Changelog

## 0.2.1

- The npm package page now shows the current README, with `npm install @uyghurcommunity/lughet` instead of the earlier deferred-publication note.
- Uyghur UI icons replace arrow and symbol characters on the demo and contribution pages. The dataset is unchanged at version 0.2.0.

## 0.2.0

- Add 467 original CC0 entries in a separate expansion batch, for 500 total. All entries are drafts. New headwords, lookup hints, senses, examples, and Cyrillic spellings need native-speaker review.
- Add optional examples, synonym and antonym links, Cyrillic spellings, topic tags, and reviewer metadata. Tag starter entries without changing their existing fields.
- Add paginated search and tag and part-of-speech filters to the API and SDK. Improve lookup for Arabic spelling variants, omitted hamza, and Latin diacritics.
- Add read-only statistics and random-entry endpoints and SDK methods. Document the corresponding TypeScript and OpenAPI contracts.
- Validate browser-generated proposals against expanded entry IDs and parts of speech. Add a native-speaker review issue form and maintainer promotion steps.
- Add JSON and CSV export commands and a data schema.
