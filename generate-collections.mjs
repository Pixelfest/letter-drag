import { readFileSync, writeFileSync } from 'node:fs';
import { generateCollection, readCollectionWords, readDictionary, readLevelSections, readWords } from './puzzle.mjs';
import { collections } from './shop.mjs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const sections = readLevelSections(read('./files/Niveaus.txt'));
const commonWords = readWords(sections.slice(0, 3).join('\n'));
const wordLists = readCollectionWords(read('./files/SpecialeWoorden.txt'));
const boards = collections.map(({ id }) => {
  const themed = wordLists.get(id);
  if (!themed?.size) throw new Error(`Woordenlijst ontbreekt voor ${id}.`);
  const dictionary = readDictionary([...sections, ...themed].join('\n'));
  const puzzles = generateCollection(dictionary, themed, commonWords);
  const counts = puzzles.map(({ words }) => words.filter(({ word }) => themed.has(word)).length);
  console.log(`${id}: ${counts.join(', ')}`);
  return `  ${JSON.stringify(id)}: [\n${puzzles.map((puzzle) => '    ' + JSON.stringify(puzzle)).join(',\n')}\n  ]`;
});
writeFileSync(new URL('./files/SpecialePuzzels.json', import.meta.url), '{\n' + boards.join(',\n') + '\n}\n');
