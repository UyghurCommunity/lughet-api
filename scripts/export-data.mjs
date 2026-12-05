import { readLexicon } from './lexicon.mjs';

const format = process.argv[2];
if (format === 'json' || format === 'csv') {
  const dataset = await readLexicon();
  if (format === 'json') {
    process.stdout.write(JSON.stringify(dataset, null, 2) + '\n');
  } else {
    const columns = ['id', 'word', 'latin', 'cyrillic', 'partOfSpeech', 'definition', 'audioUrl', 'reviewStatus', 'sourceIds', 'tags', 'examples', 'related', 'reviewedBy', 'reviewedAt'];
    function field(value) {
      const text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
      return /[",\r\n]/u.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
    }
    const lines = dataset.entries.map((entry) => columns.map((key) => field(entry[key])).join(','));
    process.stdout.write([columns.join(','), ...lines].join('\r\n') + '\r\n');
  }
} else {
  console.error('Usage: npm run --silent export:data -- <json|csv>');
  process.exitCode = 1;
}
