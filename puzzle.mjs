const axes = [[1, 0], [0, 1]];
const rackSizes = [6, 7, 8];
const minWords = 6;
const maxWords = 10;
const maxSide = 16;
const key = (x, y) => `${x},${y}`;
const signature = (word) => [...word].sort().join('');

export function readDefinitions(source) {
  const definitions = new Map();
  for (const line of source.split(/\r?\n/)) {
    const [head, ...meanings] = line.split('>');
    const word = head.trim().normalize('NFC').toLocaleUpperCase('nl');
    if (!/^\p{L}{3,8}$/u.test(word) || [...word].length !== word.length) continue;
    if (!definitions.has(word)) definitions.set(word, new Set());
    const entries = definitions.get(word);
    for (const meaning of meanings) {
      if (meaning.trim()) entries.add(meaning.trim());
    }
  }
  return definitions;
}

export function readDictionary(source) {
  const definitions = readDefinitions(source);
  const groups = new Map();
  for (const word of definitions.keys()) {
    const sorted = signature(word);
    if (!groups.has(sorted)) groups.set(sorted, []);
    groups.get(sorted).push(word);
  }
  const seeds = new Map(rackSizes.map((size) => [size, []]));
  for (const word of definitions.keys()) seeds.get(word.length)?.push(word);
  return { definitions, groups, seeds };
}

export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function candidatesFor(seed, groups) {
  const subsets = new Set();
  for (let mask = 1; mask < 2 ** seed.length; mask++) {
    const subset = [...seed].filter((_, i) => mask & (1 << i));
    if (subset.length >= 3) subsets.add(signature(subset));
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

function layout(seed, candidates, target) {
  const start = putWord(new Map(), seed, 0, 0, 0);
  let layouts = [{ grid: start.grid, words: [start.entry], crossings: 0, lengthDifference: 0 }];
  for (let count = 1; count < target; count++) {
    const nextLayouts = new Map();
    for (const { grid, words, crossings, lengthDifference } of layouts) {
      const lengths = new Map(words.flatMap(({ word, cells }) => cells.map((id) => [id, word.length])));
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
            const difference = shared.reduce((sum, id) => sum + Math.abs(word.length - lengths.get(id)), 0);
            nextLayouts.set(id, {
              grid: next.grid, words: nextWords, crossings: crossings + shared.length,
              lengthDifference: lengthDifference + difference, area: width * height,
            });
          }
        }
      }
    }
    if (!nextLayouts.size) break;
    layouts = [...nextLayouts.values()].sort((a, b) =>
      b.crossings - a.crossings || b.lengthDifference - a.lengthDifference || a.area - b.area).slice(0, 8);
  }
  const { grid, words } = layouts[0];
  return words.length >= minWords ? { cells: [...grid.values()], words } : null;
}

export function generatePuzzle(dictionary, round, previousSeed, random = Math.random) {
  const maxRackSize = round <= 10 ? 6 : round <= 20 ? 7 : 8;
  const sizes = shuffle(rackSizes.filter((size) => size <= maxRackSize), random);
  const seeds = sizes.flatMap((size) => shuffle(dictionary.seeds.get(size).filter((seed) => seed !== previousSeed), random));
  if (previousSeed?.length <= maxRackSize && dictionary.seeds.get(previousSeed.length)?.includes(previousSeed)) seeds.push(previousSeed);
  const target = minWords + Math.floor(random() * (maxWords - minWords + 1));
  for (const seed of seeds) {
    const candidates = candidatesFor(seed, dictionary.groups).filter((word) => word !== seed);
    if (candidates.length < minWords - 1) continue;
    const puzzle = layout(seed, shuffle(candidates, random), Math.min(target, candidates.length + 1));
    if (puzzle) return { ...puzzle, seed, rack: shuffle(seed, random) };
  }
  throw new Error('Geen passende puzzel gevonden in de woordenlijst.');
}
