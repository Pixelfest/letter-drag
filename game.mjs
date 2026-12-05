import { generatePuzzle, readDefinitions, readDictionary, shuffle } from './puzzle.mjs';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map((element) => [element.id, element]));
const saveKey = 'letterronde-v1';
const puzzleVersion = 2;
let dictionary;
let bonusDefinitions;
let state;
let selection = [];
let pointer = null;
let previousPoint;
let tiles = [];

function save() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(state));
  } catch {
    // The game remains playable when browser storage is unavailable.
  }
}

function openPuzzle(round, points, previousSeed) {
  state = { round, points, puzzle: generatePuzzle(dictionary, round, previousSeed), solved: [], revealed: [], bonus: [], puzzleVersion };
  save();
  render();
}

function render() {
  const { cells, words, rack } = state.puzzle;
  const solvedCells = new Set(words.filter(({ word }) => state.solved.includes(word)).flatMap((entry) => entry.cells));
  const minX = Math.min(...cells.map(({ x }) => x));
  const minY = Math.min(...cells.map(({ y }) => y));
  ui.board.style.setProperty('--cols', Math.max(...cells.map(({ x }) => x)) - minX + 1);
  ui.board.replaceChildren(...cells.map(({ x, y, letter }) => {
    const id = `${x},${y}`;
    const cell = document.createElement('span');
    const solved = solvedCells.has(id);
    const hinted = state.revealed.includes(id);
    cell.className = solved ? 'cell solved' : hinted ? 'cell hinted' : 'cell';
    cell.style.gridColumn = x - minX + 1;
    cell.style.gridRow = y - minY + 1;
    cell.textContent = solved || hinted ? letter : '';
    cell.setAttribute('aria-label', cell.textContent || 'Bedekt vakje');
    return cell;
  }));
  const complete = state.solved.length === words.length;
  ui.round.textContent = `Ronde ${state.round}`;
  ui.progress.textContent = `${state.solved.length} van ${words.length} woorden`;
  ui.points.textContent = state.points;
  ui.hint.disabled = complete || !state.points || cells.every(({ x, y }) => {
    const id = `${x},${y}`;
    return solvedCells.has(id) || state.revealed.includes(id);
  });
  ui.meanings.disabled = !state.solved.length && !state.bonus.length;
  ui.wheel.hidden = complete;
  ui.instruction.hidden = complete;
  ui.next.hidden = !complete;
  ui.status.textContent = complete ? 'Puzzel opgelost! +1 hintpunt' : '';
  for (const { button } of tiles) button.remove();
  tiles = rack.map((letter, index) => {
    const angle = 2 * Math.PI * index / rack.length - Math.PI / 2;
    const x = 50 + 34 * Math.cos(angle);
    const y = 50 + 34 * Math.sin(angle);
    const button = document.createElement('button');
    button.className = 'letter';
    button.type = 'button';
    button.textContent = letter;
    button.style.left = `${x}%`;
    button.style.top = `${y}%`;
    button.addEventListener('click', (event) => {
      if (event.detail === 0) select(index);
    });
    ui.wheel.append(button);
    return { x, y, button };
  });
  drawSelection();
}

function selectedWord() {
  return selection.map((index) => state.puzzle.rack[index]).join('');
}

function drawSelection(end) {
  const points = selection.map((index) => tiles[index]);
  if (end && points.length) points.push(end);
  ui.trail.firstElementChild.setAttribute('points', points.map(({ x, y }) => `${x},${y}`).join(' '));
  tiles.forEach(({ button }, index) => {
    const selected = selection.includes(index);
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', selected);
  });
  ui.submit.hidden = pointer !== null || !selection.length;
}

function select(index) {
  if (index === selection.at(-2)) selection.pop();
  else if (!selection.includes(index)) selection.push(index);
  ui.status.textContent = selectedWord();
  drawSelection();
}

function submit() {
  const word = selectedWord();
  selection = [];
  drawSelection();
  if (!word) return;
  if (state.solved.includes(word)) {
    ui.status.textContent = `${word} heb je al gevonden.`;
  } else if (state.puzzle.words.some((entry) => entry.word === word)) {
    state.solved.push(word);
    const complete = state.solved.length === state.puzzle.words.length;
    if (complete) state.points++;
    save();
    render();
    if (complete) ui.next.focus();
    else ui.status.textContent = `${word} is goed!`;
  } else if (state.bonus.includes(word)) {
    ui.status.textContent = `${word} heb je al als bonuswoord gevonden.`;
  } else if (bonusDefinitions.has(word)) {
    state.bonus.push(word);
    state.points++;
    save();
    render();
    ui.status.textContent = `Bonuswoord: ${word}! +1 hintpunt`;
  } else {
    ui.status.textContent = word.length < 3 ? 'Kies minstens 3 letters.' : `${word} staat niet in de woordenlijst.`;
  }
}

function wheelPoint(event) {
  const rect = ui.wheel.getBoundingClientRect();
  return { x: 100 * (event.clientX - rect.left) / rect.width, y: 100 * (event.clientY - rect.top) / rect.height };
}

function traceTo(point) {
  const start = previousPoint;
  const steps = Math.min(150, Math.ceil(Math.hypot(point.x - start.x, point.y - start.y) / 4));
  for (let step = 1; step <= steps; step++) {
    const x = start.x + (point.x - start.x) * step / steps;
    const y = start.y + (point.y - start.y) * step / steps;
    const index = tiles.findIndex((tile) => Math.hypot(tile.x - x, tile.y - y) <= 10);
    if (index >= 0 && index !== selection.at(-1)) select(index);
  }
  previousPoint = point;
  drawSelection(point);
}

ui.wheel.addEventListener('pointerdown', (event) => {
  const index = tiles.findIndex(({ button }) => button === event.target);
  if (pointer !== null || index < 0 || event.button !== 0) return;
  pointer = event.pointerId;
  selection = [];
  previousPoint = wheelPoint(event);
  ui.wheel.setPointerCapture(pointer);
  select(index);
});
ui.wheel.addEventListener('pointermove', (event) => {
  if (event.pointerId === pointer) traceTo(wheelPoint(event));
});
ui.wheel.addEventListener('pointerup', (event) => {
  if (event.pointerId !== pointer) return;
  traceTo(wheelPoint(event));
  pointer = null;
  submit();
});
for (const type of ['pointercancel', 'lostpointercapture']) {
  ui.wheel.addEventListener(type, (event) => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    selection = [];
    drawSelection();
    ui.status.textContent = '';
  });
}
ui.wheel.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && pointer === null) {
    selection = [];
    drawSelection();
    ui.status.textContent = '';
  }
});
ui.submit.addEventListener('click', submit);
ui.mix.addEventListener('click', () => {
  if (pointer !== null) return;
  const rack = state.puzzle.rack;
  let mixed = shuffle(rack);
  if (mixed.join('') === rack.join('')) {
    const pivot = rack.findIndex((letter) => letter !== rack[0]);
    if (pivot > 0) mixed = [...rack.slice(pivot), ...rack.slice(0, pivot)];
  }
  state.puzzle.rack = mixed;
  selection = [];
  save();
  render();
});
ui.hint.addEventListener('click', () => {
  if (pointer !== null) return;
  const visible = new Set(state.revealed);
  for (const entry of state.puzzle.words) {
    if (state.solved.includes(entry.word)) entry.cells.forEach((id) => visible.add(id));
  }
  const covered = state.puzzle.cells.filter(({ x, y }) => !visible.has(`${x},${y}`));
  if (!covered.length || !state.points) return;
  const { x, y, letter } = shuffle(covered)[0];
  state.revealed.push(`${x},${y}`);
  state.points--;
  save();
  render();
  ui.status.textContent = `De letter ${letter} is onthuld.`;
});
ui.meanings.addEventListener('click', () => {
  const entries = [...state.solved, ...state.bonus].flatMap((word) => {
    const term = document.createElement('dt');
    term.textContent = word;
    const meanings = dictionary.definitions.get(word) ?? bonusDefinitions.get(word);
    const definitions = [...(meanings?.size ? meanings : ['Geen betekenis beschikbaar.'])].map((meaning) => {
      const description = document.createElement('dd');
      description.textContent = meaning.replace(/'{2,3}/g, '').replace(/[^\s|]+\|(?=\p{L})/gu, '');
      return description;
    });
    return [term, ...definitions];
  });
  ui.entries.replaceChildren(...entries);
  ui.dictionary.showModal();
});
ui.next.addEventListener('click', () => openPuzzle(state.round + 1, state.points, state.puzzle.seed));

async function loadWordList(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.text();
}

try {
  const [puzzleSource, bonusSource] = await Promise.all([
    loadWordList('./files/Speelwoorden.txt'),
    loadWordList('./files/Woordenlijst.txt'),
  ]);
  dictionary = readDictionary(puzzleSource);
  bonusDefinitions = readDefinitions(bonusSource);
  try {
    state = JSON.parse(localStorage.getItem(saveKey));
  } catch {
    state = null;
  }
  if (state?.puzzleVersion === puzzleVersion && state.puzzle.words.every(({ word }) => dictionary.definitions.has(word))) {
    render();
  } else {
    const round = state?.round ?? 1;
    const complete = state?.puzzle && state.solved.length === state.puzzle.words.length;
    openPuzzle(complete ? round + 1 : round, state?.points ?? 3, state?.puzzle?.seed);
  }
} catch (error) {
  console.error(error);
  ui.status.textContent = 'De puzzel kon niet worden geladen. Vernieuw de pagina om opnieuw te proberen.';
}
