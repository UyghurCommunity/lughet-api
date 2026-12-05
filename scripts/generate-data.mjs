import { readFile, writeFile } from 'node:fs/promises';
import { readLexicon } from './lexicon.mjs';

const target = new URL('../src/dataset.js', import.meta.url);
const dataset = await readLexicon();
const moduleText = '// Generated from the starter lexicon and draft batch in data/. Run npm run generate:data after editing.\nexport const lexicon = ' + JSON.stringify(dataset, null, 2) + ';\n';
if (process.argv.includes('--check')) {
  if (await readFile(target, 'utf8') !== moduleText) throw new Error('The generated dataset is stale. Run npm run generate:data.');
} else {
  await writeFile(target, moduleText);
}
