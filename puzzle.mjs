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

function fitsBoard(grid) {
  const cells = [...grid.values()];
  const xs = cells.map(({ x }) => x);
  const ys = cells.map(({ y }) => y);
  return Math.max(...xs) - Math.min(...xs) + 1 <= maxSide &&
    Math.max(...ys) - Math.min(...ys) + 1 <= maxSide;
}

function layout(seed, candidates, target, random) {
  const start = putWord(new Map(), seed, 0, 0, 0);
  let budget = 160;
  let best = null;
  function extend(grid, words) {
    if (words.length >= minWords && (!best || words.length > best.words.length)) {
      best = { cells: [...grid.values()], words };
    }
    if (words.length === target) return true;
    if (--budget <= 0) return false;
    for (const word of candidates) {
      if (words.some((entry) => entry.word === word)) continue;
      const placements = [];
      for (const cell of grid.values()) {
        if (cell.directions === 3) continue;
        const axis = cell.directions === 1 ? 1 : 0;
        const [dx, dy] = axes[axis];
        for (let i = 0; i < word.length; i++) {
          if (word[i] !== cell.letter) continue;
          const x = cell.x - i * dx;
          const y = cell.y - i * dy;
          if (fits(grid, word, x, y, axis)) placements.push({ x, y, axis });
        }
      }
      for (const { x, y, axis } of shuffle(placements, random)) {
        const next = putWord(grid, word, x, y, axis);
        if (!fitsBoard(next.grid)) continue;
        if (extend(next.grid, [...words, next.entry]) || budget <= 0) return true;
      }
    }
    return false;
  }
  extend(start.grid, [start.entry]);
  return best;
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
    const puzzle = layout(seed, shuffle(candidates, random), Math.min(target, candidates.length + 1), random);
    if (puzzle) return { ...puzzle, seed, rack: shuffle(seed, random) };
  }
  throw new Error('Geen passende puzzel gevonden in de woordenlijst.');
}
