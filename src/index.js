import { isRecord, isWordId, tagPattern, validEntry, validEntryMetadata, validSource, validSuggestion } from './entry.js';

const arabicVariants = { ک: 'ك', ی: 'ي', ى: 'ي', ه: 'ھ', أ: 'ا', إ: 'ا', ٱ: 'ا' };
const latinVariants = { ö: 'o', ü: 'u', ë: 'e', é: 'e' };

/** Normalize only a lookup key. Original words and definitions are never changed. */
export function normalizeLookup(value) {
  if (typeof value !== 'string') throw new TypeError('Expected a string.');
  return value.normalize('NFKC').toLowerCase()
    .replace(/[کیىهأإٱ]/gu, (letter) => arabicVariants[letter])
    .replace(/[\u0640\u064b-\u065f\u0670]/gu, '')
    .replace(/[öüëé]/gu, (letter) => latinVariants[letter])
    .replace(/\s+/gu, ' ').trim();
}

export class LughetError extends Error {
  constructor(message, status = 0, code = 'REQUEST_FAILED') {
    super(message); this.name = 'LughetError'; this.status = status; this.code = code;
  }
}
const copy = (value) => JSON.parse(JSON.stringify(value));
const omitHamza = (key) => key.replace(/[ئء]/gu, '');
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

function validMeta(meta) {
  return isRecord(meta) && typeof meta.datasetVersion === 'string' && typeof meta.reviewStatus === 'string'
    && Number.isInteger(meta.totalEntries) && meta.totalEntries >= 0
    && Array.isArray(meta.sources) && meta.sources.every(validSource)
    && (meta.query === undefined || typeof meta.query === 'string')
    && (meta.total === undefined || (Number.isInteger(meta.total) && meta.total >= 0))
    && (meta.limit === undefined || (Number.isInteger(meta.limit) && meta.limit >= 1 && meta.limit <= 50))
    && (meta.offset === undefined || isCount(meta.offset))
    && (meta.date === undefined || typeof meta.date === 'string')
    && (meta.timeZone === undefined || typeof meta.timeZone === 'string');
}
function validStats(data) {
  if (!isRecord(data) || !isCount(data.totalEntries)) return false;
  const { byStatus, byTag, byPartOfSpeech } = data;
  return [byStatus, byTag, byPartOfSpeech].every((counts) => isRecord(counts) && Object.values(counts).every(isCount))
    && isCount(byStatus.draft) && isCount(byStatus.reviewed);
}
function validResponse(body, path) {
  if (!isRecord(body) || !validMeta(body.meta)) return false;
  const sources = new Set(body.meta.sources.map((source) => source.id));
  if (path === 'search') return Array.isArray(body.data) && body.data.every((entry) => validEntry(entry, sources));
  if (path === 'suggest') return Array.isArray(body.data) && body.data.every(validSuggestion);
  if (path === 'stats') return validStats(body.data);
  if (!validEntry(body.data, sources)) return false;
  return !path.startsWith('words/') || body.data.id === path.slice('words/'.length);
}
function boundedLimit(limit, fallback) {
  if (limit === undefined) return fallback;
  const number = Number(limit);
  if (!Number.isInteger(number) || number < 1 || number > 50) throw new LughetError('limit must be an integer from 1 to 50.', 400, 'INVALID_LIMIT');
  return number;
}
function searchOptions({ limit, offset, tag, partOfSpeech }) {
  const pageSize = boundedLimit(limit, 20);
  const start = typeof offset === 'string' && /^\d+$/u.test(offset) ? Number(offset) : offset;
  if (start !== undefined && !isCount(start)) throw new LughetError('offset must be a non-negative safe integer.', 400, 'INVALID_OFFSET');
  function slug(value, name, code) {
    if (value === undefined) return undefined;
    const normalized = typeof value === 'string' ? normalizeLookup(value) : '';
    if (normalized.length > 60 || !tagPattern.test(normalized)) throw new LughetError(`${name} must be a topic or part-of-speech slug.`, 400, code);
    return normalized;
  }
  return { limit: pageSize, offset: start ?? 0, tag: slug(tag, 'tag', 'INVALID_TAG'), partOfSpeech: slug(partOfSpeech, 'partOfSpeech', 'INVALID_PART_OF_SPEECH') };
}
function searchRank(row, key, folded) {
  if (row.key === key || row.latin === key || row.cyrillic === key || row.entry.id === key) return 0;
  if (folded && row.folded === folded) return 1;
  if (row.key.startsWith(key) || (folded && row.folded.startsWith(folded)) || row.latin.startsWith(key) || row.cyrillic.startsWith(key)) return 2;
  if (row.definitionLead === key || row.definitionLead.startsWith(key + ' ') || row.definitionLead.startsWith(key + ':')) return 3;
  if (row.definition.includes(key) || row.key.includes(key) || (folded && row.folded.includes(folded)) || row.latin.includes(key) || row.cyrillic.includes(key)) return 4;
  return Infinity;
}
function datasetStats(entries) {
  const byStatus = { draft: 0, reviewed: 0 };
  const tags = new Map();
  const partsOfSpeech = new Map();
  const add = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const { entry } of entries) {
    if (entry.reviewStatus === 'draft' || entry.reviewStatus === 'reviewed') byStatus[entry.reviewStatus]++;
    if (typeof entry.partOfSpeech === 'string') add(partsOfSpeech, entry.partOfSpeech);
    for (const tag of entry.tags ?? []) add(tags, tag);
  }
  return { totalEntries: entries.length, byStatus, byTag: Object.fromEntries(tags), byPartOfSpeech: Object.fromEntries(partsOfSpeech) };
}
function queryKey(query) {
  if (typeof query !== 'string' || query.length > 80) throw new LughetError('q must be a string of at most 80 characters.', 400, 'INVALID_QUERY');
  return normalizeLookup(query);
}
function utcDay(value) {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) throw new LughetError('Invalid date.', 400, 'INVALID_DATE');
  return value.toISOString().slice(0, 10);
}
/** A browser- and Node-compatible adapter. Every returned object is a defensive copy. */
export function createLocalLughet(dataset) {
  if (!dataset?.metadata || !Array.isArray(dataset.entries) || !dataset.entries.length) throw new TypeError('A non-empty Lughet dataset is required.');
  const snapshot = copy(dataset);
  const ids = new Set();
  for (const entry of snapshot.entries) {
    if (!isRecord(entry) || !isWordId(entry.id) || typeof entry.word !== 'string' || !entry.word || typeof entry.definition !== 'string' || ids.has(entry.id)) throw new TypeError('Entries require unique IDs matching [a-z0-9-]{1,60}, words, and definitions.');
    if (!validEntryMetadata(entry)) throw new TypeError(`Invalid optional fields for entry ${entry.id}.`);
    ids.add(entry.id);
  }
  const entries = snapshot.entries.map((entry) => {
    const key = normalizeLookup(entry.word);
    const definition = normalizeLookup(entry.definition);
    return { entry, key, folded: omitHamza(key), latin: normalizeLookup(entry.latin || ''), cyrillic: normalizeLookup(entry.cyrillic || ''), definition, definitionLead: definition.replace(/^(?:a|an|the) /u, '') };
  });
  const stats = datasetStats(entries);
  const meta = () => ({ datasetVersion: snapshot.metadata.version, reviewStatus: snapshot.metadata.reviewStatus, totalEntries: entries.length, sources: copy(snapshot.metadata.sources) });
  return {
    metadata: () => copy(snapshot.metadata),
    search(query, options = {}) {
      const key = queryKey(query);
      const { limit, offset, tag, partOfSpeech } = searchOptions(options);
      const folded = omitHamza(key);
      const found = [];
      if (key || tag || partOfSpeech) {
        for (const row of entries) {
          if (tag && !row.entry.tags?.includes(tag)) continue;
          if (partOfSpeech && row.entry.partOfSpeech !== partOfSpeech) continue;
          const rank = key ? searchRank(row, key, folded) : 0;
          if (Number.isFinite(rank)) found.push({ entry: row.entry, rank });
        }
      }
      found.sort((a, b) => a.rank - b.rank || a.entry.id.localeCompare(b.entry.id, 'en'));
      return { data: copy(found.slice(offset, offset + limit).map((row) => row.entry)), meta: { ...meta(), query, total: found.length, limit, offset } };
    },
    suggest(query, options = {}) {
      const key = queryKey(query), limit = boundedLimit(options.limit, 8);
      const folded = omitHamza(key);
      const found = key ? entries.filter((row) => row.key.startsWith(key) || (folded && row.folded.startsWith(folded)) || row.latin.startsWith(key) || row.cyrillic.startsWith(key)) : [];
      return { data: copy(found.slice(0, limit).map(({ entry }) => ({ id: entry.id, word: entry.word, latin: entry.latin }))), meta: { ...meta(), query, total: found.length, limit } };
    },
    getWord(id) {
      if (!isWordId(id)) throw new LughetError('Invalid word ID.', 400, 'INVALID_ID');
      const entry = entries.find((row) => row.entry.id === id)?.entry;
      if (!entry) throw new LughetError('Word not found.', 404, 'NOT_FOUND');
      return { data: copy(entry), meta: meta() };
    },
    wordOfTheDay(date = new Date()) {
      const day = utcDay(date);
      let hash = 0;
      for (const char of day) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
      return { data: copy(entries[hash % entries.length].entry), meta: { ...meta(), date: day, timeZone: 'UTC' } };
    },
    stats() {
      return { data: copy(stats), meta: meta() };
    },
    random() {
      return { data: copy(entries[Math.floor(Math.random() * entries.length)].entry), meta: meta() };
    },
  };
}

/** Use this only with an actual HTTP API deployment, not the GitHub Pages demo URL. */
export function createLughetClient({ baseUrl, fetch: fetchImplementation = globalThis.fetch, signal } = {}) {
  if (typeof baseUrl !== 'string') throw new TypeError('baseUrl is required.');
  const base = new URL(baseUrl);
  if (!['http:', 'https:'].includes(base.protocol)) throw new TypeError('An HTTP(S) base URL is required.');
  if (base.username || base.password) throw new TypeError('Credentials in baseUrl are not supported.');
  if (typeof fetchImplementation !== 'function') throw new TypeError('A fetch implementation is required.');
  const prefix = base.pathname.replace(/\/+$/, '');
  base.search = ''; base.hash = '';
  async function request(path, params = {}) {
    const url = new URL(base.href);
    url.pathname = prefix + '/v1/' + path;
    for (const [key, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key, String(value));
    const response = await fetchImplementation(url, { headers: { Accept: 'application/json' }, signal });
    let body;
    try { body = await response.json(); } catch { throw new LughetError('The API did not return JSON.', response.status, 'INVALID_RESPONSE'); }
    if (!response.ok) throw new LughetError(body?.error?.message || 'Request failed.', response.status, body?.error?.code || 'REQUEST_FAILED');
    if (!validResponse(body, path)) throw new LughetError('The API returned an invalid Lughet response.', response.status, 'INVALID_RESPONSE');
    return body;
  }
  return {
    search(query, options = {}) {
      queryKey(query);
      const { tag, partOfSpeech } = searchOptions(options);
      return request('search', { q: query, limit: options.limit, offset: options.offset, tag, partOfSpeech });
    },
    suggest(query, options = {}) { queryKey(query); boundedLimit(options.limit, 8); return request('suggest', { q: query, limit: options.limit }); },
    getWord(id) { if (!isWordId(id)) throw new LughetError('Invalid word ID.', 400, 'INVALID_ID'); return request('words/' + encodeURIComponent(id)); },
    wordOfTheDay() { return request('word-of-the-day'); },
    stats() { return request('stats'); },
    random() { return request('random'); },
  };
}
