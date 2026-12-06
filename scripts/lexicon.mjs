import { readFile } from 'node:fs/promises';
import { isRecord, validEntry, validSource } from '../src/entry.js';

// The dataset keeps its own version, so a code-only package release does not
// announce new data. Bump this when data/ changes.
export const DATASET_VERSION = '0.2.0';

const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

export async function readLexicon() {
  const [starter, batch] = await Promise.all([
    readJson('../data/lexicon.json'),
    readJson('../data/lexicon-draft-v0.2.0.json'),
  ]);
  if (!isRecord(starter.metadata) || !Array.isArray(starter.metadata.sources) || !Array.isArray(starter.entries)) {
    throw new TypeError('Invalid starter lexicon.');
  }
  if (!validSource(batch.source) || batch.source.license !== 'CC0-1.0' || batch.needsNativeSpeakerReview !== true || !Array.isArray(batch.entries)) {
    throw new TypeError('The expansion batch must record CC0 provenance and pending native-speaker review.');
  }
  for (const entry of batch.entries) {
    if (!isRecord(entry) || entry.reviewStatus !== 'draft' || entry.reviewedBy !== undefined || entry.reviewedAt !== undefined || !Array.isArray(entry.sourceIds) || !entry.sourceIds.includes(batch.source.id)) {
      throw new TypeError(`Invalid review status or provenance for draft batch entry ${entry?.id}.`);
    }
  }
  const sources = [...starter.metadata.sources, batch.source];
  if (!sources.every(validSource)) throw new TypeError('Invalid lexicon source.');
  const sourceIds = new Set(sources.map((source) => source.id));
  if (sourceIds.size !== sources.length) throw new TypeError('Lexicon source IDs must be unique.');
  const entries = [...starter.entries, ...batch.entries];
  const ids = new Set();
  for (const entry of entries) {
    if (!validEntry(entry, sourceIds) || !entry.sourceIds.length || ids.has(entry.id)) {
      throw new TypeError(`Invalid lexicon entry or duplicate ID ${entry?.id}.`);
    }
    ids.add(entry.id);
  }
  for (const entry of entries) {
    for (const id of [...(entry.related?.synonyms ?? []), ...(entry.related?.antonyms ?? [])]) {
      if (!ids.has(id) || id === entry.id) throw new TypeError(`Invalid related entry ID ${id} on ${entry.id}.`);
    }
  }
  const metadata = { ...starter.metadata, name: 'Lughet lexicon', version: DATASET_VERSION, description: 'Original editorial vocabulary, including a separately sourced expansion batch. Draft entries need native-speaker review.', sources };
  return { metadata, entries };
}
