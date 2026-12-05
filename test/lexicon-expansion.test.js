import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { handleRequest } from '../src/api.js';
import { lexicon } from '../src/dataset.js';
import { createLocalLughet, createLughetClient } from '../src/index.js';

const dictionary = createLocalLughet(lexicon);
const api = (path, method = 'GET') => handleRequest(new Request('https://lughet.example' + path, { method }));

// Uyghur lookup strings in these fixtures need native-speaker review.
test('search accepts Arabic letter variants and missing hamza and preserves stored spellings', () => {
  for (const [query, id, spelling] of [['ۆی', 'oy', 'ئۆي'], ['کۆل', 'kol', 'كۆل'], ['رەھمەت', 'rehmet', 'رەھمەت'], ['رەھمەت'.replace('ھ', 'ه'), 'rehmet', 'رەھمەت'], ['انا', 'ana', 'ئانا']]) {
    const first = dictionary.search(query).data[0];
    assert.equal(first.id, id);
    assert.equal(first.word, spelling);
  }
  assert.equal(dictionary.suggest('ۆی').data[0].id, 'oy');
  assert.deepEqual(dictionary.search('ء').data, []);
  const medial = dictionary.getWord('saet').data;
  assert.ok(medial.word.slice(1).includes('ئ'));
  assert.ok(dictionary.search(medial.word.replaceAll('ئ', '')).data.some((entry) => entry.id === medial.id));
});

test('Latin lookup accepts composed, decomposed, or omitted diacritics', () => {
  for (const [variants, id] of [[['öy', 'o\u0308y', 'oy'], 'oy'], [['kün', 'ku\u0308n', 'kun'], 'kun'], [['éte', 'e\u0301te', 'ete'], 'ete']]) {
    for (const query of variants) assert.equal(dictionary.search(query).data[0].id, id);
  }
});

test('search combines filters before counting and slicing stable results', async () => {
  const options = { tag: 'NUMBERS', partOfSpeech: 'numeral', limit: 3 };
  const first = dictionary.search('', options);
  const second = dictionary.search('', { ...options, offset: 3 });
  const total = lexicon.entries.filter((entry) => entry.tags?.includes('numbers') && entry.partOfSpeech === 'numeral').length;
  assert.equal(first.meta.total, total);
  assert.equal(first.meta.offset, 0);
  assert.equal(second.meta.offset, 3);
  assert.equal(second.meta.total, total);
  assert.equal(new Set([...first.data, ...second.data].map((entry) => entry.id)).size, 6);
  assert.deepEqual(dictionary.search('', { ...options, offset: total }).data, []);
  assert.deepEqual(dictionary.search('', { tag: 'numbers', partOfSpeech: 'verb' }).data, []);
  assert.ok(dictionary.search('', { partOfSpeech: 'verb' }).data.every((entry) => entry.partOfSpeech === 'verb'));
  assert.equal(dictionary.search('book', { tag: 'school', partOfSpeech: 'noun' }).data[0].id, 'kitab');
  const path = '/v1/search?tag=numbers&partOfSpeech=numeral&limit=3&offset=3';
  assert.deepEqual(await api(path).json(), second);
  const client = createLughetClient({ baseUrl: 'https://lughet.example', fetch: (url) => handleRequest(new Request(url)) });
  assert.deepEqual(await client.search('', { ...options, offset: 3 }), second);
  for (const [name, value, code] of [['offset', '-1', 'INVALID_OFFSET'], ['offset', '1.2', 'INVALID_OFFSET'], ['offset', '', 'INVALID_OFFSET'], ['offset', '9007199254740992', 'INVALID_OFFSET'], ['tag', 'bad tag', 'INVALID_TAG'], ['partOfSpeech', '', 'INVALID_PART_OF_SPEECH']]) {
    const response = api('/v1/search?' + new URLSearchParams({ [name]: value }));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, code);
  }
});

test('stats are defensively copied and random returns a real entry without cache', async () => {
  const expected = dictionary.stats();
  assert.deepEqual(expected.data.byStatus, {
    draft: lexicon.entries.filter((entry) => entry.reviewStatus === 'draft').length,
    reviewed: lexicon.entries.filter((entry) => entry.reviewStatus === 'reviewed').length,
  });
  assert.equal(expected.data.byTag.numbers, lexicon.entries.filter((entry) => entry.tags?.includes('numbers')).length);
  assert.equal(expected.data.byPartOfSpeech.numeral, lexicon.entries.filter((entry) => entry.partOfSpeech === 'numeral').length);
  const modified = dictionary.stats();
  modified.data.byStatus.draft = 0;
  assert.deepEqual(dictionary.stats(), expected);
  assert.deepEqual(await api('/v1/stats').json(), expected);
  const response = api('/v1/random');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const random = await response.json();
  assert.deepEqual(random, dictionary.getWord(random.data.id));
  const head = api('/v1/random', 'HEAD');
  assert.equal(head.headers.get('cache-control'), 'no-store');
  assert.equal(await head.text(), '');
  assert.equal(api('/v1/random', 'POST').status, 405);
  const client = createLughetClient({ baseUrl: 'https://lughet.example', fetch: (url) => handleRequest(new Request(url)) });
  assert.deepEqual(await client.stats(), expected);
  const pick = await client.random();
  assert.deepEqual(pick, dictionary.getWord(pick.data.id));
});

test('optional entry fields are validated while older entry shapes remain valid', async () => {
  const input = structuredClone(lexicon);
  const entry = input.entries.find((item) => item.examples?.length);
  assert.ok(entry);
  const adapter = createLocalLughet(input);
  const result = adapter.getWord(entry.id).data;
  assert.deepEqual(result, entry);
  result.examples[0].en = 'modified';
  assert.deepEqual(adapter.getWord(entry.id).data, entry);
  const legacy = input.entries[0];
  delete legacy.tags;
  assert.deepEqual(createLocalLughet(input).getWord(legacy.id).data, legacy);
  for (const field of ['examples', 'related', 'cyrillic', 'tags', 'reviewedBy', 'reviewedAt']) {
    const altered = { ...entry, [field]: 4 };
    assert.throws(() => createLocalLughet({ ...input, entries: [altered] }), TypeError);
    const client = createLughetClient({ baseUrl: 'https://lughet.example', fetch: async () => Response.json({ data: altered, meta: dictionary.getWord(entry.id).meta }) });
    await assert.rejects(client.getWord(entry.id), { code: 'INVALID_RESPONSE' });
  }
  assert.throws(() => createLocalLughet({ ...input, entries: [{ ...entry, reviewedAt: '2026-02-30' }] }), TypeError);
});

test('JSON and CSV export include the draft vocabulary and schema describes the API entry fields', async () => {
  const cli = new URL('../scripts/export-data.mjs', import.meta.url);
  const run = (format) => spawnSync(process.execPath, [cli.pathname, format], { encoding: 'utf8' });
  const json = run('json');
  assert.equal(json.status, 0, json.stderr);
  assert.deepEqual(JSON.parse(json.stdout), lexicon);
  const csv = run('csv');
  assert.equal(csv.status, 0, csv.stderr);
  const lines = csv.stdout.trimEnd().split('\r\n');
  assert.equal(lines.length, lexicon.entries.length + 1);
  assert.match(lines[0], /^id,word,latin,cyrillic,partOfSpeech,definition/);
  assert.match(lines.find((line) => line.startsWith('qizil,')), /""ug""/);
  assert.equal(run('unknown').status, 1);
  const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
  const schema = await readJson('../data/lexicon.schema.json');
  const openApi = await readJson('../openapi.json');
  assert.deepEqual(schema.$defs.entry, openApi.components.schemas.Entry);
});
