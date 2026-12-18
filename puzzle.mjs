const axes = [[1, 0], [0, 1]];
const rackSizes = [6, 7, 8];
const minWords = 6;
const maxWords = 10;
const maxSide = 12;
const key = (x, y) => `${x},${y}`;
const signature = (word) => [...word].sort().join('');

export function hasAccent(word) {
  return /\p{M}/u.test(word.normalize('NFD'));
}

export function readWords(source) {
  const words = new Set();
  for (const line of source.split(/\r?\n/)) {
    const [head] = line.split('>');
    if (hasAccent(head)) continue;
    const word = head.trim().normalize('NFC').toLocaleUpperCase('nl');
    if (!/^\p{L}{3,8}$/u.test(word) || [...word].length !== word.length) continue;
    words.add(word);
  }
  return words;
}

export function readDictionary(source, advancedSource = '') {
  const words = readWords(source);
  const advanced = readWords(advancedSource);
  const groups = new Map();
  const seeds = new Map(rackSizes.map((size) => [size, []]));
  for (const word of words) {
    const sorted = signature(word);
    if (!groups.has(sorted)) groups.set(sorted, []);
    groups.get(sorted).push(word);
    seeds.get(word.length)?.push(word);
  }
  return { words, groups, seeds, advanced };
}

export function readLevelSections(source) {
  const sections = source.split(/^\[(?:A1|A2|B1|B2)\]\s*$/m).slice(1)
    .map((part) => part.trim().split(/\s+/).join('\n'));
  if (sections.length !== 4 || sections.some((section) => !section)) throw new Error('Ongeldige niveaulijst');
  return sections;
}

export function readCollectionWords(source) {
  const parts = source.trim().split(/^\[([a-z-]+)\]\s*$/m);
  const collections = new Map();
  for (let index = 1; index < parts.length; index += 2) {
    collections.set(parts[index], readWords(parts[index + 1].trim().split(/\s+/).join('\n')));
  }
  return collections;
}

export const minimumWordLength = (round) => round % 4 === 0 ? 4 : 3;

export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function candidatesFor(seed, groups, minLength) {
  const subsets = new Set();
  for (let mask = 1; mask < 2 ** seed.length; mask++) {
    const subset = [...seed].filter((_, i) => mask & (1 << i));
    if (subset.length >= minLength) subsets.add(signature(subset));
  }
  return [...subsets].flatMap((subset) => groups.get(subset) ?? []);
}

function putWord(grid, word, x, y, axis) {
  const [dx, dy] = axes[axis];
  const cells = [...word].map((letter, i) => ({ letter, x: x + i * dx, y: y + i * dy }));
  const next = new Map(grid);
  for (const cell of cells) {
    const id = key(cell.x, cell.y);
    next.set(id, { ...cell, directions: (grid.get(id)?.directions ?? 0) | (1 << axis) });
  }
  return { grid: next, entry: { word, cells: cells.map((cell) => key(cell.x, cell.y)) } };
}

function fits(grid, word, x, y, axis) {
  const [dx, dy] = axes[axis];
  if (grid.has(key(x - dx, y - dy)) || grid.has(key(x + word.length * dx, y + word.length * dy))) return false;
  for (const letter of word) {
    const cell = grid.get(key(x, y));
    if (cell) {
      if (cell.letter !== letter || (cell.directions & (1 << axis))) return false;
    } else if (grid.has(key(x - dy, y - dx)) || grid.has(key(x + dy, y + dx))) {
      return false;
    }
    x += dx;
    y += dy;
  }
  return true;
}

function boardSize(grid) {
  const cells = [...grid.values()];
  const xs = cells.map(({ x }) => x);
  const ys = cells.map(({ y }) => y);
  return [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
}

function newLetterCount(seed, previousSeed) {
  const remaining = [...previousSeed];
  return [...seed].filter((letter) => {
    const index = remaining.indexOf(letter);
    if (index === -1) return true;
    remaining.splice(index, 1);
    return false;
  }).length;
}

function layout(seed, candidates, target, special, advanced, recentWords, themed = new Set()) {
  const start = putWord(new Map(), seed, 0, 0, 0);
  let layouts = [{ grid: start.grid, words: [start.entry], crossings: 0, lengthDifference: 0,
    longerNeighbors: new Map(), starter: null, starterCrossings: 0, seedCrossings: 0,
    hasAdvanced: advanced.has(seed), themedCount: Number(themed.has(seed)), repeated: recentWords.get(seed) ?? 0 }];
  for (let count = 1; count < target; count++) {
    const nextLayouts = new Map();
    for (const layout of layouts) {
      const { grid, words, crossings, lengthDifference } = layout;
      const neighbors = new Map(words.flatMap(({ word, cells }) => cells.map((id) => [id, word])));
      const used = new Set(words.map(({ word }) => word));
      for (const word of candidates) {
        if (used.has(word)) continue;
        const tried = new Set();
        for (const cell of grid.values()) {
          if (cell.directions === 3) continue;
          const axis = cell.directions === 1 ? 1 : 0;
          const [dx, dy] = axes[axis];
          for (let i = 0; i < word.length; i++) {
            if (word[i] !== cell.letter) continue;
            const x = cell.x - i * dx;
            const y = cell.y - i * dy;
            const placement = `${x},${y},${axis}`;
            if (tried.has(placement)) continue;
            tried.add(placement);
            if (!fits(grid, word, x, y, axis)) continue;
            const next = putWord(grid, word, x, y, axis);
            const [width, height] = boardSize(next.grid);
            if (width > maxSide || height > maxSide) continue;
            const nextWords = [...words, next.entry];
            const id = nextWords.map((entry) => `${entry.word}:${entry.cells.join('/')}`).sort().join('|');
            if (nextLayouts.has(id)) continue;
            const shared = next.entry.cells.filter((id) => grid.has(id));
            const longerNeighbors = new Map(layout.longerNeighbors);
            let difference = 0;
            let { seedCrossings } = layout;
            for (const id of shared) {
              const other = neighbors.get(id);
              difference += Math.abs(word.length - other.length);
              if (other === seed && word.length < seed.length) seedCrossings++;
              const shorter = word.length < other.length ? word : other;
              if (word.length !== other.length && shorter.length <= 4) {
                longerNeighbors.set(shorter, (longerNeighbors.get(shorter) ?? 0) + 1);
              }
            }
            let { starter, starterCrossings } = layout;
            for (const [shortWord, count] of longerNeighbors) {
              if (count > starterCrossings || (count === starterCrossings && shortWord.length < starter.length)) {
                starter = shortWord;
                starterCrossings = count;
              }
            }
            nextLayouts.set(id, {
              grid: next.grid, words: nextWords, crossings: crossings + shared.length,
              lengthDifference: lengthDifference + difference, area: width * height,
              longerNeighbors, starter, starterCrossings, seedCrossings,
              hasAdvanced: layout.hasAdvanced || advanced.has(word),
              themedCount: layout.themedCount + Number(themed.has(word)),
              repeated: layout.repeated + (recentWords.get(word) ?? 0),
            });
          }
        }
      }
    }
    if (!nextLayouts.size) break;
    layouts = [...nextLayouts.values()].sort((a, b) =>
      (special && Math.min(b.seedCrossings, 3) - Math.min(a.seedCrossings, 3)) ||
      b.themedCount - a.themedCount ||
      (themed.size && a.repeated - b.repeated) ||
      Number(b.hasAdvanced) - Number(a.hasAdvanced) ||
      Math.min(b.starterCrossings, 2) - Math.min(a.starterCrossings, 2) ||
      a.repeated - b.repeated ||
      b.crossings - a.crossings || b.lengthDifference - a.lengthDifference ||
      (special && b.seedCrossings - a.seedCrossings) || a.area - b.area).slice(0, 8);
  }
  const { grid, words, starter, starterCrossings, seedCrossings, repeated } = layouts[0];
  if (words.length < minWords) return null;
  return { cells: [...grid.values()], words, starter, starterCrossings, seedCrossings, repeated };
}

export function generateCollection(dictionary, themed, commonWords, length = 10) {
  const puzzles = [];
  const usedWords = new Map();
  const racks = rackSizes.flatMap((size) => dictionary.seeds.get(size)).map((seed) => ({
    seed,
    candidates: candidatesFor(seed, dictionary.groups, 3).filter((word) => word !== seed),
  }));
  for (let round = 1; round <= length; round++) {
    const minLength = minimumWordLength(round);
    const special = round % 5 === 0;
    const ranked = racks
      .filter(({ seed }) => puzzles.every((puzzle) =>
        newLetterCount(seed, puzzle.seed) >= 2 && newLetterCount(puzzle.seed, seed) >= 2))
      .map(({ seed, candidates }) => {
        const eligible = candidates.filter((word) => word.length >= minLength);
        const themeWords = [seed, ...eligible].filter((word) => themed.has(word));
        const potential = themeWords.reduce((score, word) => score + (usedWords.has(word) ? 1 : 3), 0)
          + (themed.has(seed) ? 2 : 0);
        return { seed, eligible, potential };
      })
      .filter(({ eligible, potential }) => eligible.length >= minWords - 1 && potential)
      .sort((a, b) => b.potential - a.potential || Number(themed.has(b.seed)) - Number(themed.has(a.seed)));
    let best;
    const penalties = new Map([...dictionary.words].map((word) =>
      [word, (usedWords.get(word) ?? 0) * 3 + Number(!themed.has(word) && !commonWords.has(word))]));
    for (const { seed, eligible } of ranked.slice(0, 18)) {
      const candidates = eligible.filter((word) => themed.has(word) || commonWords.has(word));
      const result = layout(seed, candidates.length >= 8 ? candidates : eligible, 7, special, new Set(), penalties, themed);
      if (!result || (special && result.seedCrossings < 3)) continue;
      const { cells, words } = result;
      const score = words.reduce((total, { word }) =>
        total + (themed.has(word) ? (usedWords.has(word) ? 3 : 7) : 0), 0)
        + (themed.has(seed) ? 4 : 0) - result.repeated / 10;
      if (!best || score > best.score) best = { score, puzzle: { cells, words, seed, centerpiece: special ? seed : null } };
    }
    if (!best) throw new Error(`Geen passende puzzel voor ronde ${round}.`);
    puzzles.push(best.puzzle);
    for (const { word } of best.puzzle.words) usedWords.set(word, (usedWords.get(word) ?? 0) + 1);
  }
  return puzzles;
}

export function generatePuzzle(dictionary, round, previousSeed, random = Math.random, history = []) {
  const maxRackSize = round <= 10 ? 6 : round <= 20 ? 7 : 8;
  const minLength = minimumWordLength(round);
  const sizes = shuffle(rackSizes.filter((size) => size <= maxRackSize), random);
  const seeds = sizes.flatMap((size) => shuffle(dictionary.seeds.get(size)
    .filter((seed) => !previousSeed || newLetterCount(seed, previousSeed) >= 4), random));
  const recentWords = new Map();
  for (const words of history.slice(-10)) {
    for (const word of words) recentWords.set(word, (recentWords.get(word) ?? 0) + 1);
  }
  const comparisonLimit = dictionary.advanced.size ? 4 : 8;
  const target = minWords + Math.floor(random() * (maxWords - minWords + 1));
  const special = round % 5 === 0;
  let best;
  let compared = 0;
  let fallback;
  for (const seed of seeds) {
    const candidates = candidatesFor(seed, dictionary.groups, minLength).filter((word) => word !== seed);
    if (candidates.length < minWords - 1) continue;
    if (dictionary.advanced.size && !dictionary.advanced.has(seed) && !candidates.some((word) => dictionary.advanced.has(word))) continue;
    const result = layout(seed, shuffle(candidates, random), Math.min(target, candidates.length + 1), special, dictionary.advanced, recentWords);
    if (!result) continue;
    const { starterCrossings, seedCrossings, repeated, ...puzzle } = result;
    if ((special && seedCrossings < 3) || (dictionary.advanced.size && !puzzle.words.some(({ word }) => dictionary.advanced.has(word)))) continue;
    const roundPuzzle = { puzzle: { ...puzzle, seed, centerpiece: special ? seed : null }, repeated };
    if (starterCrossings >= 2) {
      if (!best || repeated < best.repeated) best = roundPuzzle;
      if (repeated === 0 || ++compared >= comparisonLimit) break;
    } else if (!fallback || repeated < fallback.repeated) {
      fallback = roundPuzzle;
    }
  }
  const selected = (best ?? fallback)?.puzzle;
  if (selected) return { ...selected, rack: shuffle(selected.seed, random) };
  throw new Error('Geen passende puzzel gevonden in de woordenlijst.');
}
