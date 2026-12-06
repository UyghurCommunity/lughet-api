# لۇغەت · Lughet

An open-source Uyghur lexicon, HTTP API, and JavaScript SDK by [UyghurCommunity](https://github.com/UyghurCommunity).

**Source version 0.2.1 · 500 original draft entries · no runtime dependencies**

لۇغەت — ئۇيغۇرچە سۆزلەرنى ئىزدەش، تەكلىپ سۆزلەرنى ئېلىش ۋە كۈنلۈك سۆزنى كۆرسىتىش ئۈچۈن ياسالغان ئوچۇق مەنبەلىك قورال. بۇ دەسلەپكى سانلىق مەلۇمات مۇستەقىل تىل تەكشۈرۈشىدىن ئۆتمىگەن؛ تۈزىتىش ۋە تەكشۈرۈپ بېرىشنى قارشى ئالىمىز.

## Public API

Public deployment at **https://uyghurcommunity-lughet-api.vercel.app**

```bash
curl "https://uyghurcommunity-lughet-api.vercel.app/v1/search?q=salam"
```

The public service needs no authentication. Check its `/health` endpoint for the deployed version and entry count. Run this source locally to try the v0.2.1 API and the v0.2.0 dataset.

## What is included

- Search across scripts and English definitions, with tag and part-of-speech filters and pagination.
- Prefix autocomplete, individual entry lookup, a deterministic UTC word of the day, random entries, and dataset statistics.
- Browser/Node local adapter and HTTP fetch client, with TypeScript declarations.
- Read-only Node HTTP server and stateless Vercel adapter.
- Static [playground](https://uyghurcommunity.github.io/lughet-api/) using bundled local data.
- JSON and CSV exports, a JSON Schema for the data, and an [OpenAPI 3.1 document](openapi.json).
- A browser-local [community contribution desk](https://uyghurcommunity.github.io/lughet-api/docs/contribute.html) for preparing sourced word, correction, example, and licensed pronunciation proposals for human review.

**GitHub Pages serves the static demo, not the HTTP API.** The SDK is on npm as [`@uyghurcommunity/lughet`](https://www.npmjs.com/package/@uyghurcommunity/lughet).

## Run locally

Use Node.js 20 or newer. No dependency installation is required.

```bash
npm start
```

Open <http://localhost:8787>. The same process serves the playground and API:

```bash
curl 'http://localhost:8787/v1/search?q=salam'
curl 'http://localhost:8787/v1/search?tag=numbers&partOfSpeech=numeral&limit=5&offset=5'
curl 'http://localhost:8787/v1/suggest?q=sa&limit=5'
curl 'http://localhost:8787/v1/words/salam'
curl 'http://localhost:8787/v1/word-of-the-day'
curl 'http://localhost:8787/v1/stats'
curl 'http://localhost:8787/v1/random'
curl 'http://localhost:8787/health'
```

Set `PORT` to change the port. The default host is `127.0.0.1`; use `HOST=0.0.0.0` when a container host requires it. The service keeps no user records and needs no API key or database.

For a static-only preview, run `python3 -m http.server 4173` and open <http://localhost:4173>. Static hosting supports the local SDK demo and JSON download, but not dynamic `/v1/*` routes.

## JavaScript SDK

Install it with `npm install @uyghurcommunity/lughet`, or use relative imports from a clone.

### Work offline

```js
import { createLocalLughet } from './src/index.js';
import { lexicon } from './src/dataset.js';

const dictionary = createLocalLughet(lexicon);
const result = dictionary.search('سۇ', { limit: 10 });
console.log(result.data[0].word); // سۇ
console.log(result.meta.sources);

const suggestions = dictionary.suggest('sa');
const entry = dictionary.getWord('salam');
const daily = dictionary.wordOfTheDay(new Date('2026-11-06T12:00:00Z'));
const page = dictionary.search('', { tag: 'numbers', partOfSpeech: 'numeral', limit: 10, offset: 10 });
const stats = dictionary.stats();
const random = dictionary.random();
```

After installing the package, use `@uyghurcommunity/lughet` and `@uyghurcommunity/lughet/data` as import paths. The local adapter snapshots its input; returned entries and metadata are defensive copies.

### Connect to a real HTTP API

```js
import { createLughetClient } from './src/index.js';

const client = createLughetClient({ baseUrl: 'http://localhost:8787' });
const result = await client.search('book', { limit: 5 });
console.log(result.data[0].id); // kitab
const stats = await client.stats();
const random = await client.random();
```

`baseUrl` is the deployment root without `/v1`; path prefixes are supported. Pass a custom `fetch` or an `AbortSignal` if needed. `LughetError` exposes `status` and `code` for HTTP and invalid-response errors. Connection errors and aborts propagate from fetch.

## API contract

| Endpoint | Result |
| --- | --- |
| `GET /v1/search?q=...&limit=20&offset=0` | Match a word, Latin hint, Cyrillic spelling, entry ID, or English definition. Accepts `tag` and `partOfSpeech` filters. |
| `GET /v1/suggest?q=...&limit=8` | Arabic, Latin, or Cyrillic prefix matches containing ID, word, and Latin hint. |
| `GET /v1/words/:id` | One full entry. |
| `GET /v1/word-of-the-day` | A stable word for the current UTC date. |
| `GET /v1/stats` | Total entries and counts by review status, tag, and part of speech. |
| `GET /v1/random` | One randomly selected full entry. |
| `GET /health` | Service status, versions, and total entry count. |

Search and suggestions return `{ data: [], meta: {} }`. Individual words, stats, and random entries return `{ data: {}, meta: {} }`. Metadata contains the dataset version, review status, total entry count, and source records. Statistics use `totalEntries`, `byStatus`, `byTag`, and `byPartOfSpeech`. An entry with several tags counts once for each tag.

Queries are limited to 80 UTF-16 code units. `limit` is an integer from 1 to 50 and `offset` is a non-negative safe integer. Search applies both filters, ranks exact and prefix matches first, then returns the requested page. `meta.total` counts matches before pagination. Empty search queries return an empty list unless a tag or part of speech is supplied. Filters accept a single case-insensitive slug such as `food` or `noun`. Unknown IDs return 404, invalid values 400, and unsupported methods 405 with an `Allow` header. Errors use `{ error: { code, message } }`.

GET routes accept HEAD. OPTIONS returns public CORS headers. Successful responses cache for up to five minutes. Daily-word caching stops at the next UTC boundary. Random responses use `Cache-Control: no-store`.

`normalizeLookup()` applies NFKC, lowercasing, selected Arabic-character variant normalization, whitespace cleanup, and Latin folding for `é`/`ë`, `ö`, and `ü`. Search and suggestions also match Arabic spellings with a missing initial or medial hamza. Stored spellings and definitions retain their original characters.

## Dataset and provenance

`data/lexicon.json` holds the starter set. `data/lexicon-draft-v0.2.0.json` holds the expansion as a separate CC0 source batch. The generated SDK and local API expose both sets with their source records and review statuses.

- Definitions are English.
- Latin fields are editorial lookup hints. `cyrillic` is an optional USY spelling.
- `examples` contains optional pairs with an Uyghur sentence (`ug`) and its English translation (`en`). `related.synonyms` and `related.antonyms` contain optional entry IDs.
- `tags` holds optional topic slugs. Entries may include `reviewedBy` for reviewer credit with consent and `reviewedAt` for the UTC review date in YYYY-MM-DD format.
- All 500 entries are `draft` with `audioUrl: null`. Native-speaker review is needed for the new headwords, senses, examples, Latin lookup hints, and USY spellings.
- Original data: [CC0-1.0](LICENSE-DATA). Code: [MIT](LICENSE).

Build the generated SDK data after editing either source file.

```bash
npm run generate:data
npm run check
npm test
```

Generated `src/dataset.js` is committed so the package works without a build. The generator validates field types, unique entry and source IDs, source references, and related-entry references. [JSON Schema](data/lexicon.schema.json)

## Download dataset

- **33 starter entries** with original definitions and topic tags. [Starter JSON](data/lexicon.json)
- **467 expansion entries** in the separate batch, covering numbers 0–100, days, months, greetings, kinship, body, colours, food, home, school, common verbs and adjectives, and other everyday vocabulary. [Draft batch JSON](data/lexicon-draft-v0.2.0.json)
- **500 combined entries** available as JSON or CSV from the clone. JSON includes source metadata. CSV preserves array and object fields as JSON inside cells.

```sh
npm run --silent export:data -- json > lughet-v0.2.0.json
npm run --silent export:data -- csv > lughet-v0.2.0.csv
```

## Deployment

### GitHub Pages

Publish `main` from the repository root. `.nojekyll` is included. The static playground imports the local SDK and downloads JSON; it works without a live API.

### Node host

Run `HOST=0.0.0.0 PORT=8787 npm start` on a host supporting persistent Node HTTP services. Expose the chosen port through the host's HTTPS endpoint.

### Vercel

`api/index.js` exports Web Request/Response handlers. `vercel.json` rewrites `/v1/*` and `/health` to the stateless function. Import this as a framework-free Node project. The function bundles its dataset and writes no runtime files. Verify `/health`, then enter your API base URL in the optional playground connection panel.

The public deployment above uses this adapter. A fork still needs its own deployment; its GitHub Pages demo continues to work offline.

## Validation and release

```bash
npm test
npm run check
npm run check:proposals
npm pack --dry-run --ignore-scripts
```

Tests include the actual Node server on an ephemeral loopback port, which requires permission to bind a local port. Other checks cover Unicode lookup, limits, defensive copies, dates, HTTP/CORS behavior, and the fetch client.

Releases are published to npm by the **Release to npm** workflow when a GitHub release is created (tag `vX.Y.Z` matching `package.json`). `prepack` regenerates data and runs tests. Package contents are explicitly restricted to source, canonical data, documentation, and licenses.

## Contributing

Open an issue or pull request with the entry ID, proposed correction, and reasoning. Follow the review and promotion procedure before changing an entry’s status. [Contributing guide](CONTRIBUTING.md)

## Community proposal workflow

Open `docs/contribute.html` on the local Node or static HTTP server. The root `contribute.html` remains a GitHub Pages alias. [Hosted contribution desk](https://uyghurcommunity.github.io/lughet-api/docs/contribute.html)

The Uyghur RTL page uses the existing ALKATIP Basma font and shows entries from the starter and expansion sets, with their review status and provenance. Search by Uyghur word, Latin hint, English definition, or ID.

An empty search or suggestion result offers a link to prepare a missing-word proposal. The search term is carried to the canonical contribution page as an editable hint: Arabic-script letters populate the word field, and a Latin-script query populates the Latin lookup hint. Definitions, provenance, licenses, and acknowledgments stay empty and require contributor input. Blank or invalid hints do not create a proposal. Unknown entry IDs also offer this path after a genuine not-found response.

Choose **new word**, **correction/example**, or **audio**. A correction/audio button on an entry copies its existing word, Latin hint, part of speech, definition, and ID into the form; it does not assert that these fields are correct or fill in rights acknowledgments on your behalf. Add your own proposed changes, optional Uyghur/English examples, source kind/title/URL, exact license or permission explanation, and public credit. External sources require an HTTP(S) source URL. An audio contribution requires an existing HTTPS recording, explicit recording license, credit, and affirmative recorder/speaker consent; the page does not record, fetch, upload, or play audio.

Structural validation runs entirely in the browser. The text preview uses `textContent`; user input is never interpreted as HTML. Every exported proposal includes `schemaVersion: 1` and `reviewStatus: "pending"`. Unknown fields, oversized values, malformed IDs, unknown correction/audio IDs, unsafe URL protocols, credential-bearing URLs, missing license details, and unchecked acknowledgments are rejected. This is **not a determination of linguistic accuracy, legal permission, or license compatibility**.

After validation you can:

1. Download a JSON proposal and open a pull request adding it under [`proposals/`](proposals/README.md).
2. Open a prefilled GitHub Issue, inspect its contents, and press GitHub's submit button yourself. The application only prepares a URL; it never creates an issue or sends a proposal automatically. Long proposals use the JSON path rather than an oversized issue URL.
3. Use an issue form directly. [New word](.github/ISSUE_TEMPLATE/word-proposal.yml) · [Correction](.github/ISSUE_TEMPLATE/correction.yml) · [Native-speaker review](.github/ISSUE_TEMPLATE/native-speaker-review.yml) · [Licensed audio](.github/ISSUE_TEMPLATE/audio.yml)

Keep public credits intentional and exclude private correspondence, tokens, and personal information. Browsing the contribution desk does not save drafts to local storage or a server. Drafts live only in this page and any form state your browser retains; download JSON before leaving if you need a portable copy. Opening a prepared GitHub Issue transfers its text to GitHub only when you follow that link.

### Maintainer review

Maintainers check the proposed language with a native speaker and establish that the material is eligible for CC0 dedication. Promotion to `reviewed` requires a separate data PR with documented review. [Maintainer workflow](CONTRIBUTING.md)

### Proposal checks

```sh
npm run check
npm run check:proposals
node scripts/check-proposals.mjs proposals/your-entry-id.json
npm test
```

`docs/proposals.js` is a pure validation/serialization module shared by the form and CLI. The CLI validates JSON files inside `proposals/`, checks current entry IDs for corrections/audio, and rejects statuses other than `pending`; it never changes the live dataset. The directory initially contains only its README, so a successful check reports zero proposal files. Tests cover schema/field bounds, source protocols, recording consent/license requirements, safe issue URL encoding/fences, pending status, preview text handling, and CLI success/failure while preserving canonical data. CI runs syntax, proposal validation, the complete existing API/SDK test suite, and the package dry run using official actions pinned to commit SHAs.

## Typography

Uyghur demo text and dynamic word entries use **ALKATIP Basma** Regular and Bold through the shared [Uyghur Fonts](https://uyghurcommunity.github.io/uyghur-fonts/) stylesheets, which use an installed copy or the files at `db.onlinewebfonts.com`. The open-license Noto Naskh Arabic from the same project is the next fallback, before system fonts. English and code keep explicit system and monospace font stacks. The `.alkatip-basma` helper provides RTL direction, bidi embedding, and line-height 2.2. No font binary is bundled; system fallbacks remain available if the external host cannot be reached.

## Website motion controls

The documentation hero contains an original **Word Garden**: a dimensional book, turning paper, drifting Uyghur word cards, and flowing SVG connections. The five visible words come from the starter vocabulary; the connections are illustrative, not linguistic claims. Searches highlight matching sample IDs without changing your query or response text. Select a word card to pin its highlight, or move a mouse over the scene for a small perspective shift.

The visible **Pause motion / Play motion** control stops the hero and entrance effects. Reduced-motion preferences show a still composition from the first paint. CSS animations default to paused until their controller initializes, and stop while the page is hidden or the hero is offscreen. Pointer work uses only event-driven animation frames, with no continuous JavaScript loop. The API and SDK do not depend on these website effects.
