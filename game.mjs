import { generatePuzzle, readDefinitions, readDictionary, shuffle } from './puzzle.mjs';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map((element) => [element.id, element]));
const saveKey = 'letterronde-v1';
const puzzleVersion = 2;
const maxBonusWords = 2;
const reelIcons = ['★', '◆', '●', '▲'];
let dictionary;
let bonusWords;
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
  state = { round, points, puzzle: generatePuzzle(dictionary, round, previousSeed), solved: [], revealed: [], bonus: [],
    spinCycle: state?.spinCycle, puzzleVersion };
  save();
  render();
}

function renderBonus() {
  ui.bonusBar.hidden = false;
  ui.bonusSlots.replaceChildren(...Array.from({ length: maxBonusWords }, (_, index) => {
    const word = state.bonus[index];
    const slot = document.createElement(word ? 'button' : 'span');
    slot.className = 'bonus-slot';
    if (word) {
      slot.type = 'button';
      slot.textContent = `★ ${word}`;
      slot.addEventListener('click', () => {
        const meaning = bonusWords.get(word)?.values().next().value;
        ui.bonusTitle.textContent = word;
        ui.bonusDefinition.textContent = meaning?.replace(/'{2,}/g, '') || 'Geen betekenis beschikbaar.';
        ui.bonusDialog.showModal();
      });
    } else {
      slot.textContent = '☆';
      slot.setAttribute('aria-label', 'Nog geen bonuswoord');
    }
    return slot;
  }));
}

function render(justSolved) {
  const { cells, words, rack, starter, centerpiece } = state.puzzle;
  const solvedCells = new Set(words.filter(({ word }) => state.solved.includes(word)).flatMap((entry) => entry.cells));
  const starterCells = new Set(words.find(({ word }) => word === starter && !state.solved.includes(word))?.cells);
  const centerpieceCells = new Set(words.find(({ word }) => word === centerpiece && !state.solved.includes(word))?.cells);
  const openCells = new Set(words.filter(({ word }) => !state.solved.includes(word)).flatMap((entry) => entry.cells));
  const pulses = words.find(({ word }) => word === justSolved)?.cells.filter((id) => openCells.has(id)) ?? [];
  ui.starterGuide.hidden = !starterCells.size;
  ui.centerpieceGuide.hidden = !centerpiece;
  ui.boardGuide.hidden = ui.starterGuide.hidden && ui.centerpieceGuide.hidden;
  const minX = Math.min(...cells.map(({ x }) => x));
  const minY = Math.min(...cells.map(({ y }) => y));
  ui.board.style.setProperty('--cols', Math.max(...cells.map(({ x }) => x)) - minX + 1);
  ui.board.style.setProperty('--rows', Math.max(...cells.map(({ y }) => y)) - minY + 1);
  ui.board.replaceChildren(...cells.map(({ x, y, letter }) => {
    const id = `${x},${y}`;
    const cell = document.createElement('span');
    const solved = solvedCells.has(id);
    const hinted = state.revealed.includes(id);
    cell.className = solved ? 'cell solved' : hinted ? 'cell hinted' : 'cell';
    cell.classList.toggle('starter-cell', starterCells.has(id));
    cell.classList.toggle('centerpiece-cell', centerpieceCells.has(id));
    const pulse = pulses.indexOf(id);
    if (pulse >= 0) {
      cell.classList.add('crossing-pulse');
      cell.style.animationDelay = `${pulse * 85}ms`;
    }
    cell.style.gridColumn = x - minX + 1;
    cell.style.gridRow = y - minY + 1;
    cell.textContent = solved || hinted ? letter : '';
    const markers = [starterCells.has(id) && 'Startwoord', centerpieceCells.has(id) && 'Centraal woord'].filter(Boolean);
    cell.setAttribute('aria-label', [...markers, cell.textContent || 'Bedekt vakje'].join(', '));
    return cell;
  }));
  const complete = state.solved.length === words.length;
  ui.round.textContent = `#${state.round}`;
  ui.progress.textContent = `${state.solved.length}/${words.length}`;
  ui.progress.setAttribute('aria-label', `${state.solved.length} van ${words.length} woorden`);
  ui.points.textContent = state.points;
  ui.hint.setAttribute('aria-label', `Gebruik een hint, ${state.points} hintpunten beschikbaar`);
  ui.hint.disabled = complete || !state.points || cells.every(({ x, y }) => {
    const id = `${x},${y}`;
    return solvedCells.has(id) || state.revealed.includes(id);
  });
  ui.hint.hidden = complete;
  ui.wheel.hidden = complete;
  ui.next.hidden = !complete;
  ui.status.textContent = complete ? 'Puzzel opgelost! +1 hintpunt' : '';
  renderBonus();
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

function solveWord(word) {
  state.solved.push(word);
  const complete = state.solved.length === state.puzzle.words.length;
  if (complete) state.points++;
  return complete;
}

function submit() {
  const word = selectedWord();
  selection = [];
  drawSelection();
  if (!word) return;
  if (state.solved.includes(word)) {
    ui.status.textContent = `${word} heb je al gevonden.`;
  } else if (state.puzzle.words.some((entry) => entry.word === word)) {
    const complete = solveWord(word);
    save();
    render(word);
    if (complete) ui.next.focus();
    else ui.status.textContent = `${word} is goed!`;
  } else if (state.bonus.includes(word)) {
    ui.status.textContent = `${word} heb je al als bonuswoord gevonden.`;
  } else if (bonusWords.has(word)) {
    if (state.bonus.length >= maxBonusWords) {
      ui.status.textContent = 'Je hebt de 2 bonuswoorden van deze ronde al gevonden.';
      return;
    }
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
function coveredCells() {
  const visible = new Set(state.revealed);
  for (const entry of state.puzzle.words) {
    if (state.solved.includes(entry.word)) entry.cells.forEach((id) => visible.add(id));
  }
  return state.puzzle.cells.filter(({ x, y }) => !visible.has(`${x},${y}`));
}

function spinWords(covered) {
  const hidden = new Set(covered.map(({ x, y }) => `${x},${y}`));
  return state.puzzle.words.filter(({ word, cells }) =>
    word.length <= 5 && cells.some((id) => hidden.has(id)));
}

function showReels(icons) {
  [...ui.reels.children].forEach((reel, index) => {
    reel.textContent = icons[index];
  });
}

function useHint() {
  state.points--;
  selection = [];
  ui.oneLetter.disabled = true;
  ui.spin.disabled = true;
}

ui.hint.addEventListener('click', () => {
  if (pointer !== null || !state.points) return;
  const covered = coveredCells();
  if (!covered.length) return;
  const canSpin = spinWords(covered).length > 0;
  ui.oneLetter.disabled = false;
  ui.spin.hidden = ui.reels.hidden = !canSpin;
  ui.spin.disabled = !canSpin;
  ui.hintDescription.textContent = canSpin
    ? 'Voor 1 hintpunt krijg je een letter of draai je voor een woord van maximaal 5 letters. Drie gelijke symbolen winnen. Per drie draaibeurten win je één keer.'
    : 'Voor 1 hintpunt onthul je een letter.';
  ui.hintResult.textContent = '';
  showReels(reelIcons);
  ui.hintDialog.showModal();
});

ui.oneLetter.addEventListener('click', () => {
  const covered = coveredCells();
  if (!covered.length || !state.points) return;
  const { x, y, letter } = shuffle(covered)[0];
  useHint();
  state.revealed.push(`${x},${y}`);
  save();
  render();
  ui.hintDialog.close();
  ui.status.textContent = `De letter ${letter} is onthuld.`;
});

ui.spin.addEventListener('click', () => {
  const words = spinWords(coveredCells());
  if (!words.length || !state.points) return;
  useHint();
  const cycle = state.spinCycle ?? { attempt: 0, winner: Math.floor(Math.random() * 3) };
  const won = cycle.attempt === cycle.winner;
  state.spinCycle = ++cycle.attempt === 3 ? null : cycle;
  const icons = shuffle(reelIcons);
  const result = won ? [icons[0], icons[0], icons[0]] : icons.slice(0, 3);
  const word = won ? shuffle(words)[0].word : null;
  if (word) solveWord(word);
  save();
  ui.closeHint.disabled = true;
  ui.reels.classList.add('spinning');
  setTimeout(() => {
    showReels(result);
    ui.reels.classList.remove('spinning');
    ui.closeHint.disabled = false;
    render();
    if (word) ui.hintDialog.addEventListener('close', () => render(word), { once: true });
    ui.closeHint.focus();
    ui.hintResult.textContent = word ? `${word} is ingevuld!` : 'Geen drie gelijke symbolen. Je krijgt geen letter.';
  }, 450);
});

ui.hintDialog.addEventListener('cancel', (event) => {
  if (ui.closeHint.disabled) event.preventDefault();
});
ui.hintDialog.addEventListener('close', () => {
  if (!ui.next.hidden) ui.next.focus();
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
  bonusWords = readDefinitions(bonusSource);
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
