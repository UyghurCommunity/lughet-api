export const wordIdPattern = /^[a-z0-9-]{1,60}$/u;
export const tagPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
export const isWordId = (value) => typeof value === 'string' && wordIdPattern.test(value);
export const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;

export function validSource(source) {
  return isRecord(source) && ['id', 'title', 'url', 'license', 'kind', 'attribution'].every((key) => typeof source[key] === 'string');
}

export function validSuggestion(entry) {
  return isRecord(entry) && isWordId(entry.id) && typeof entry.word === 'string' && entry.word.length > 0 && typeof entry.latin === 'string';
}

function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function uniqueList(value, test) {
  return Array.isArray(value) && value.every(test) && new Set(value).size === value.length;
}

export function validEntryMetadata(entry) {
  const { examples, related, cyrillic, tags, reviewedBy, reviewedAt } = entry;
  return (examples === undefined || (Array.isArray(examples) && examples.every((example) => isRecord(example) && nonempty(example.ug) && nonempty(example.en))))
    && (related === undefined || (isRecord(related) && ['synonyms', 'antonyms'].every((key) => related[key] === undefined || uniqueList(related[key], isWordId))))
    && (cyrillic === undefined || nonempty(cyrillic))
    && (tags === undefined || uniqueList(tags, (tag) => typeof tag === 'string' && tag.length <= 60 && tagPattern.test(tag)))
    && (reviewedBy === undefined || nonempty(reviewedBy))
    && (reviewedAt === undefined || isIsoDate(reviewedAt));
}

export function validEntry(entry, sources) {
  return validSuggestion(entry) && typeof entry.partOfSpeech === 'string' && typeof entry.definition === 'string'
    && (entry.audioUrl === null || typeof entry.audioUrl === 'string')
    && ['draft', 'reviewed'].includes(entry.reviewStatus)
    && Array.isArray(entry.sourceIds) && entry.sourceIds.every((id) => typeof id === 'string' && sources.has(id))
    && validEntryMetadata(entry);
}
