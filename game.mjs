import { generatePuzzle, minimumWordLength, readCollectionWords, readLevelSections, readWords, readDictionary, shuffle } from './puzzle.mjs';
import { clues } from './clues.mjs';
import { collectionPrice, collections, themes, tileStyles, wheelStyles } from './shop.mjs';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map((element) => [element.id, element]));
const saveKey = 'letterronde-v1';
const maxBonusWords = 3;
const puzzleVersion = 2;
const levels = [
  { id: 'easy', name: 'Makkelijk' },
  { id: 'medium', name: 'Medium' },
  { id: 'hard', name: 'Moeilijk' },
];
const dictionaries = new Map();
const styleGroups = [
  { catalog: themes, target: ui.themes, key: 'theme' },
  { catalog: wheelStyles, target: ui.wheelStyles, key: 'wheelStyle' },
  { catalog: tileStyles, target: ui.tileStyles, key: 'tileStyle' },
];
let profile;
let audio;
let bonusWords;
let collectionWords;
let collectionBoards;
let activeGroup;
let state;
let selection = [];
let pointer = null;
let previousPoint;
let tiles = [];
let spinAnimation;

function flyReward(amount, target) {
  if (!amount || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { left, top, width, height } = target.getBoundingClientRect();
  for (let index = 0; index < amount; index++) {
    const icon = target.cloneNode();
    icon.removeAttribute('id');
    icon.classList.add('reward-flight');
    document.body.append(icon);
    const x = left + width / 2;
    const y = top + height / 2;
    const startX = index % 2 ? innerWidth + 24 : -24;
    const startY = Math.max(12, y - 120 - index * 14);
    icon.animate([
      { transform: `translate(${startX}px, ${startY}px) scale(1.3)` },
      { transform: `translate(${x}px, ${y}px) scale(.8)` },
    ], { duration: 650, delay: index * 75, easing: 'cubic-bezier(.3,.1,.25,1)', fill: 'both' }).onfinish = () => icon.remove();
  }
}

function save() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(profile));
  } catch {
    // The game remains playable when browser storage is unavailable.
  }
}

function openPuzzle(round, starterEligible = true) {
  const recentWords = state?.version === puzzleVersion
    ? [...(state.recentWords ?? []), state.puzzle.words.map(({ word }) => word)].slice(-10)
    : [];
  const puzzle = generatePuzzle(dictionaries.get(activeGroup), round, state?.puzzle.seed, Math.random, recentWords);
  state = { round, puzzle, version: puzzleVersion, solved: [], revealed: [], bonus: [], starterEligible, recentWords };
  profile.games[activeGroup] = state;
  save();
  render();
}

function playSound(notes, volume = 0.045, duration = 0.14) {
  try {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
    notes.forEach((frequency, index) => {
      const start = audio.currentTime + 0.075 * index;
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      tone.connect(gain).connect(audio.destination);
      tone.start(start);
      tone.stop(start + duration);
    });
  } catch {
    // Sound is optional on devices without working audio output.
  }
}

function renderBonus() {
  ui.bonusBar.hidden = false;
  ui.bonusSlots.replaceChildren(...Array.from({ length: maxBonusWords }, (_, index) => {
    const word = state.bonus[index];
    const slot = document.createElement('span');
    slot.className = word ? 'bonus-slot filled' : 'bonus-slot';
    slot.textContent = word ? '★ ' + word : '☆';
    if (!word) slot.setAttribute('aria-label', 'Nog geen bonuswoord');
    return slot;
  }));
  const extra = state.bonus.slice(maxBonusWords);
  ui.moreBonus.hidden = !extra.length;
  ui.bonusCount.textContent = '+' + extra.length + ' meer';
  ui.extraBonusWords.textContent = extra.join(', ');
}

function centerpieceBonusAvailable(visible) {
  const { words, centerpiece } = state.puzzle;
  if (!centerpiece || state.solved.includes(centerpiece)) return false;
  const crossing = new Set(words.filter(({ word }) => word !== centerpiece).flatMap(({ cells }) => cells));
  return words.find(({ word }) => word === centerpiece).cells.some((id) => crossing.has(id) && !visible.has(id));
}

function render(justSolved, justRevealed) {
  const { cells, words, rack, starter, centerpiece } = state.puzzle;
  const solvedCells = new Set(words.filter(({ word }) => state.solved.includes(word)).flatMap((entry) => entry.cells));
  const starterCells = new Set(words.find(({ word }) =>
    word === starter && state.starterEligible !== false && !state.solved.length)?.cells);
  const centerpieceCells = new Set(words.find(({ word }) => word === centerpiece && !state.solved.includes(word))?.cells);
  const openCells = new Set(words.filter(({ word }) => !state.solved.includes(word)).flatMap((entry) => entry.cells));
  const pulses = words.find(({ word }) => word === justSolved)?.cells.filter((id) => openCells.has(id)) ?? [];
  const activeClue = words.find(({ word }) => word === state.clue && !state.solved.includes(word));
  ui.activeClue.hidden = !activeClue;
  ui.activeClue.textContent = activeClue ? clues.get(activeClue.word) : '';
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
    cell.classList.toggle('clue-cell', Boolean(activeClue?.cells.includes(id)));
    const pulse = pulses.indexOf(id);
    if (pulse >= 0) {
      cell.classList.add('crossing-pulse');
      cell.style.animationDelay = `${pulse * 85}ms`;
    }
    cell.style.gridColumn = x - minX + 1;
    cell.style.gridRow = y - minY + 1;
    cell.textContent = solved || hinted ? letter : '';
    if (justRevealed?.has(id)) {
      const glyph = document.createElement('span');
      glyph.className = 'revealed-letter';
      glyph.textContent = letter;
      cell.replaceChildren(glyph);
    }
    const markers = [starterCells.has(id) && 'Startwoord', centerpieceCells.has(id) && 'Centraal woord',
      activeClue?.cells.includes(id) && 'Woord met omschrijving'].filter(Boolean);
    cell.setAttribute('aria-label', [...markers, cell.textContent || 'Bedekt vakje'].join(', '));
    return cell;
  }));
  const complete = state.solved.length === words.length;
  ui.round.textContent = state.seasonal ?? `#${state.round}`;
  ui.progress.textContent = `${state.solved.length}/${words.length}`;
  ui.progress.setAttribute('aria-label', `${state.solved.length} van ${words.length} woorden`);
  ui.points.textContent = profile.points;
  ui.coins.textContent = profile.coins;
  ui.hint.disabled = complete && ui.hintPanel.hidden;
  ui.hint.setAttribute('aria-expanded', !ui.hintPanel.hidden);
  ui.wheelArea.hidden = !ui.hintPanel.hidden;
  ui.feedback.hidden = !ui.hintPanel.hidden;
  ui.wheel.hidden = complete;
  ui.next.hidden = !complete;
  const endOfCollection = state.seasonal && collectionComplete(activeGroup);
  ui.next.textContent = endOfCollection ? 'Naar startscherm' : 'Volgende puzzel';
  ui.status.textContent = complete ? 'Puzzel opgelost!' : minimumWordLength(state.round) === 4 ? 'Minstens 4 letters per woord.' : '';
  if (complete && state.seasonal) {
    ui.status.textContent += ' +1 Hint';
  } else if (complete && state.earnedCoins) {
    const unit = state.earnedCoins === 1 ? 'munt' : 'munten';
    ui.status.textContent += ` +${state.earnedCoins} ${unit} · +1 Hint`;
  }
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
  else if (!selection.includes(index)) {
    selection.push(index);
    playSound([230 + selection.length * 38], 0.027, 0.08);
  }
  ui.status.textContent = selectedWord();
  drawSelection();
}

function solveWord(word, guessed = false) {
  const starterBonus = guessed && state.starterEligible !== false && state.solved.length === 0 && word === state.puzzle.starter;
  const centerpieceBonus = guessed && word === state.puzzle.centerpiece && centerpieceBonusAvailable(visibleCells());
  if (starterBonus) profile.coins++;
  if (centerpieceBonus) profile.coins++;
  state.solved.push(word);
  const complete = state.solved.length === state.puzzle.words.length;
  if (complete) {
    state.earnedCoins = state.seasonal ? 0 : state.round % 5 === 0 ? 6 : 1;
    if (state.seasonal) profile.collectionProgress[activeGroup].completed.push(state.round);
    profile.points++;
    profile.coins += state.earnedCoins;
  }
  return { complete, starterBonus, centerpieceBonus };
}

function submit() {
  const word = selectedWord();
  selection = [];
  drawSelection();
  if (!word || state.solved.length === state.puzzle.words.length) return;
  const minLength = minimumWordLength(state.round);
  if (word.length < minLength) {
    ui.status.textContent = `Kies minstens ${minLength} letters.`;
    playSound([230], 0.025);
  } else if (state.solved.includes(word)) {
    ui.status.textContent = word + ' heb je al gevonden.';
  } else if (state.puzzle.words.some((entry) => entry.word === word)) {
    const { complete, starterBonus, centerpieceBonus } = solveWord(word, true);
    save();
    render(word);
    flyReward(Number(starterBonus) + Number(centerpieceBonus) + (complete ? state.earnedCoins : 0), ui.gameCoinIcon);
    flyReward(Number(complete), ui.hint.firstElementChild);
    playSound(complete ? [392, 494, 587, 784] : starterBonus ? [392, 523, 659] : [392, 523]);
    if (complete) ui.next.focus();
    else if (centerpieceBonus) ui.status.textContent = 'Centraal woord gevonden! +1 munt';
    else ui.status.textContent = starterBonus ? 'Startwoord gevonden! +1 munt' : word + ' is goed!';
  } else if (state.bonus.includes(word)) {
    ui.status.textContent = word + ' heb je al als bonuswoord gevonden.';
  } else if (bonusWords.has(word) || (state.seasonal
    ? collectionWords.get(activeGroup).has(word) || dictionaries.get('hard').words.has(word)
    : dictionaries.get(activeGroup).words.has(word))) {
    const rewarded = state.bonus.length < maxBonusWords;
    state.bonus.push(word);
    if (rewarded) profile.points++;
    save();
    render();
    playSound([440, 554, 660]);
    ui.status.textContent = `Bonuswoord: ${word}!${rewarded ? ' +1 Hint' : ''}`;
    flyReward(Number(rewarded), ui.hint.firstElementChild);
  } else {
    ui.status.textContent = word + ' staat niet in de woordenlijst.';
    playSound([230], 0.025);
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
function visibleCells() {
  const visible = new Set(state.revealed);
  for (const entry of state.puzzle.words) {
    if (state.solved.includes(entry.word)) entry.cells.forEach((id) => visible.add(id));
  }
  return visible;
}

function coveredCells() {
  const visible = visibleCells();
  return state.puzzle.cells.filter(({ x, y }) => !visible.has(`${x},${y}`));
}

function renderHintChoices() {
  const count = state.doublePrize ?? 0;
  ui.hintChoices.hidden = count > 0;
  ui.doubleChoices.hidden = count === 0;
  ui.doubleStart.disabled = Boolean(state.doubleUsed);
  const available = coveredCells().length;
  ui.claimLetters.textContent = 'Invullen · ' + Math.min(count, available);
  ui.doubleAgain.disabled = count >= available;
}

function revealCells(cells) {
  const revealed = cells.map(({ x, y }) => x + ',' + y);
  state.revealed.push(...revealed);
  save();
  render(undefined, new Set(revealed));
  playSound([440, 588]);
}

function revealOneCell() {
  if (spinAnimation) return;
  const covered = coveredCells();
  if (!covered.length || !profile.points) {
    ui.spinResult.textContent = covered.length ? 'Je hebt 1 Hint nodig.' : 'Alle vakjes zijn zichtbaar.';
    return;
  }
  profile.points--;
  revealCells(shuffle(covered).slice(0, 1));
  ui.spinResult.textContent = '';
}

function closeSpin() {
  ui.hintPanel.hidden = true;
  if (spinAnimation) {
    const finish = spinAnimation.onfinish;
    spinAnimation.onfinish = null;
    spinAnimation.cancel();
    finish();
  } else {
    render();
  }
}

ui.hint.addEventListener('click', () => {
  if (pointer !== null) return;
  if (!ui.hintPanel.hidden) {
    ui.closeSpin.click();
    return;
  }
  selection = [];
  ui.hintPanel.hidden = false;
  ui.discWrap.hidden = true;
  ui.hintDisc.style.removeProperty('transform');
  ui.spinResult.textContent = state.doublePrize ? 'Gewonnen!' : '';
  renderHintChoices();
  render();
  ui.closeSpin.focus();
});

ui.closeSpin.addEventListener('click', () => {
  closeSpin();
  (ui.next.hidden ? ui.hint : ui.next).focus();
});
ui.hintPanel.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') ui.closeSpin.click();
});

function animateSpin(chance, won, finish) {
  save();
  ui.points.textContent = profile.points;
  ui.discWrap.hidden = false;
  ui.spinResult.textContent = 'Draait…';

  const winAngle = 360 * chance;
  const half = winAngle / 2;
  ui.hintDisc.style.setProperty('--wheel-start', `${-half}deg`);
  ui.hintDisc.style.setProperty('--wheel-win', `${winAngle}deg`);
  const offset = won ? -half + 6 + Math.random() * (winAngle - 12) : half + 6 + Math.random() * (348 - winAngle);
  const transform = 'rotate(' + (1440 + offset) + 'deg)';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  playSound([262, 294, 330, 392], 0.03);
  spinAnimation = ui.hintDisc.animate(
    [{ transform: 'rotate(0deg)' }, { transform }],
    { duration: reducedMotion ? 0 : 1550, easing: 'cubic-bezier(.14, .7, .2, 1)' },
  );
  spinAnimation.onfinish = () => {
    spinAnimation = undefined;
    ui.hintDisc.style.transform = transform;
    finish();
    playSound(won ? [392, 523, 659] : [294, 220], 0.035);
  };
}

function doubleLetters() {
  if (spinAnimation) return;
  const pending = state.doublePrize ?? 0;
  const covered = coveredCells().length;
  if (state.doubleUsed && !pending) return;
  if (covered <= pending) {
    ui.spinResult.textContent = 'Alle vakjes zijn zichtbaar.';
    return;
  }
  if (pending && !profile.points) {
    ui.spinResult.textContent = 'Je hebt 1 Hint nodig.';
    return;
  }
  if (pending) profile.points--;
  state.doubleUsed = true;
  const won = Math.random() < .5;
  state.doublePrize = won ? Math.min((pending || 1) * 2, covered) : 0;
  animateSpin(.5, won, () => {
    render();
    renderHintChoices();
    ui.spinResult.textContent = won ? 'Gewonnen!' : 'Verloren.';
    if (!ui.hintPanel.hidden) (won ? ui.claimLetters : ui.oneLetter).focus();
  });
}

function spinWord() {
  if (spinAnimation || state.doublePrize) return;
  const words = state.puzzle.words.filter(({ word }) => !state.solved.includes(word));
  if (!words.length || profile.points < 2) {
    ui.spinResult.textContent = words.length ? 'Je hebt 2 Hints nodig.' : 'Puzzel opgelost!';
    return;
  }
  profile.points -= 2;
  const won = Math.random() < 1 / 3;
  const word = won ? shuffle(words)[0].word : undefined;
  const completed = word && solveWord(word).complete;
  animateSpin(1 / 3, won, () => {
    render(word);
    ui.spinResult.textContent = completed ? 'Puzzel opgelost!' : word ? word + ' ingevuld!' : 'Verloren.';
    if (completed) {
      flyReward(state.earnedCoins, ui.gameCoinIcon);
      flyReward(1, ui.hint.firstElementChild);
    }
  });
}

ui.oneLetter.addEventListener('click', revealOneCell);
ui.doubleStart.addEventListener('click', doubleLetters);
ui.doubleAgain.addEventListener('click', doubleLetters);
ui.spinWord.addEventListener('click', spinWord);
ui.claimLetters.addEventListener('click', () => {
  if (spinAnimation || !state.doublePrize) return;
  const covered = shuffle(coveredCells()).slice(0, state.doublePrize);
  state.doublePrize = 0;
  revealCells(covered);
  renderHintChoices();
  ui.spinResult.textContent = '';
  ui.oneLetter.focus();
});

ui.next.addEventListener('click', () => {
  if (state.seasonal) {
    if (collectionComplete(activeGroup)) ui.backHome.click();
    else playCollection(collections.find(({ id }) => id === activeGroup));
    return;
  }
  try {
    openPuzzle(state.round + 1);
    ui.backHome.focus();
  } catch (error) {
    console.error(error);
    ui.status.textContent = 'De volgende puzzel kon niet worden gemaakt. Probeer opnieuw.';
  }
});

function renderHome() {
  ui.homePoints.textContent = profile.points;
  ui.homeCoins.textContent = profile.coins;
  ui.levels.replaceChildren(...levels.map(({ id, name }) => {
    const game = profile.games[id];
    const round = game ? game.round + Number(puzzleComplete(game)) : 1;
    return puzzleTile(id, name, game ? '◐' : '▷', game ? `Puzzel ${round}` : 'Nog niet begonnen', () => playLevel(id), !collectionBoards);
  }));
  const owned = collections.filter(({ id }) => profile.ownedCollections.includes(id));
  ui.homeCollections.replaceChildren(...owned.map(collectionTile));
  ui.emptyCollections.hidden = owned.length > 0;
}

function renderShop() {
  ui.shopBalance.textContent = `Saldo · ${profile.coins} munten`;
  for (const { catalog, target, key } of styleGroups) {
    target.replaceChildren(...catalog.map((item) => styleButton(item, target, key)));
  }
}

function styleButton({ id, name, cost }, target, key) {
  const active = document.documentElement.dataset[key] === id;
  const owned = profile.styles[key].owned.includes(id);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = key === 'theme' ? 'theme-option balance' : 'style-option balance';
  if (key === 'theme') button.dataset.palette = id;
  else button.dataset[key] = id;
  const label = document.createElement('strong');
  label.textContent = name;
  const action = document.createElement('span');
  action.textContent = active ? 'In gebruik' : owned ? 'Gebruiken' : `Kopen · ${cost} munten`;
  button.append(label, action);
  button.setAttribute('aria-pressed', active);
  button.addEventListener('click', () => {
    if (!owned) {
      if (profile.coins < cost) {
        ui.shopStatus.textContent = `Je hebt nog ${cost - profile.coins} munten nodig voor ${name}.`;
        return;
      }
      profile.coins -= cost;
      profile.styles[key].owned.push(id);
    }
    profile.styles[key].active = id;
    document.documentElement.dataset[key] = id;
    save();
    renderHome();
    renderShop();
    target.querySelector('[aria-pressed="true"]').focus();
    ui.shopStatus.textContent = `${name} is ingesteld.`;
  });
  return button;
}

function puzzleComplete(game) {
  return game.solved.length === game.puzzle.words.length;
}

function collectionComplete(id) {
  return (profile.collectionProgress[id]?.completed.length ?? 0) === collectionBoards[id].length;
}

function nextCollectionRound(id) {
  const completed = profile.collectionProgress[id]?.completed ?? [];
  return collectionBoards[id].findIndex((_, index) => !completed.includes(index + 1)) + 1;
}

function puzzleTile(id, name, icon, detail, action, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'puzzle-tile';
  button.dataset.group = id;
  button.disabled = disabled;
  const marker = document.createElement('span');
  marker.className = 'tile-icon';
  marker.setAttribute('aria-hidden', 'true');
  marker.textContent = icon;
  const text = document.createElement('span');
  const label = document.createElement('strong');
  label.textContent = name;
  const status = document.createElement('small');
  status.textContent = detail;
  text.append(label, status);
  button.append(marker, text);
  button.addEventListener('click', action);
  return button;
}

function collectionTile(collection) {
  const { id, name } = collection;
  if (!collectionBoards) return puzzleTile(id, name, '▷', 'Puzzels laden…', () => {}, true);
  const completed = profile.collectionProgress[id]?.completed.length ?? 0;
  const total = collectionBoards[id].length;
  const complete = collectionComplete(id);
  const started = Boolean(completed || profile.collectionProgress[id]?.current);
  const tile = puzzleTile(id, name, complete ? '✓' : started ? '◐' : '▷',
    complete ? `Klaar · ${total}/${total}` : started ? `Bezig · ${completed}/${total}` : `Nog niet begonnen · ${total}`,
    () => playCollection(collection), complete);
  tile.classList.toggle('is-complete', complete);
  return tile;
}

function showGame() {
  selection = [];
  ui.homeStatus.textContent = '';
  ui.home.hidden = true;
  ui.game.hidden = false;
  ui.backHome.focus();
}

function playCollection(collection) {
  const { id, name } = collection;
  const round = nextCollectionRound(id);
  if (!round) return;
  activeGroup = id;
  const progress = profile.collectionProgress[id] ??= { completed: [] };
  if (progress.current?.round !== round) {
    const board = collectionBoards[id][round - 1];
    progress.current = {
      round, seasonal: `${name} ${round}/${collectionBoards[id].length}`,
      puzzle: { ...board, rack: shuffle(board.seed) }, solved: [], revealed: [], bonus: [], starterEligible: false,
    };
    save();
  }
  state = progress.current;
  render();
  if (ui.collectionsDialog.open) ui.collectionsDialog.close();
  showGame();
}

function playLevel(id) {
  try {
    activeGroup = id;
    state = profile.games[id];
    if (!state) {
      openPuzzle(1);
    } else if (puzzleComplete(state)) {
      openPuzzle(state.round + 1);
    } else if (state.version !== puzzleVersion) {
      openPuzzle(state.round, state.starterEligible !== false && !state.solved.length);
    } else {
      render();
    }
    showGame();
    playSound([330, 440], 0.032);
  } catch (error) {
    console.error(error);
    ui.homeStatus.textContent = 'De puzzel kon niet worden gemaakt. Probeer opnieuw.';
  }
}

function buyCollection({ id, name }, price) {
  if (profile.coins < price) {
    ui.collectionsStatus.textContent = `Je hebt nog ${price - profile.coins} munten nodig.`;
    return;
  }
  profile.coins -= price;
  profile.ownedCollections.push(id);
  delete profile.collectionCredits[id];
  save();
  renderHome();
  renderCollections();
  ui.collectionsList.querySelector(`[data-group="${id}"]`).focus();
  ui.collectionsStatus.textContent = `${name} is vrijgespeeld.`;
}

function renderCollections() {
  ui.collectionsBalance.textContent = `Saldo · ${profile.coins} Munten`;
  ui.collectionsList.replaceChildren(...collections.map((collection) => {
    const { id, name } = collection;
    if (profile.ownedCollections.includes(id)) return collectionTile(collection);
    const price = collectionPrice - (profile.collectionCredits[id] ?? 0);
    const count = collectionBoards[id].length;
    const cost = price === 1 ? '1 munt' : `${price} munten`;
    const detail = `${count} puzzels · ${price ? `Koop voor ${cost}` : 'Maak set compleet'}`;
    return puzzleTile(id, name, '◇', detail, () => buyCollection(collection, price));
  }));
}

ui.openCollections.addEventListener('click', () => {
  renderCollections();
  ui.collectionsStatus.textContent = '';
  ui.collectionsDialog.showModal();
});

ui.openShop.addEventListener('click', () => {
  renderShop();
  ui.shopStatus.textContent = '';
  ui.shopDialog.showModal();
});

ui.openSettings.addEventListener('click', () => {
  ui.home.hidden = true;
  ui.settings.hidden = false;
  ui.resetStatus.textContent = '';
  ui.closeSettings.focus();
});
ui.closeSettings.addEventListener('click', () => {
  ui.settings.hidden = true;
  ui.home.hidden = false;
  ui.openSettings.focus();
});
ui.openGuide.addEventListener('click', () => {
  ui.settings.hidden = true;
  ui.guide.hidden = false;
  ui.closeGuide.focus();
});
ui.closeGuide.addEventListener('click', () => {
  ui.guide.hidden = true;
  ui.settings.hidden = false;
  ui.openGuide.focus();
});
ui.openReset.addEventListener('click', () => {
  const groups = [...levels, ...collections.filter(({ id }) =>
    profile.ownedCollections.includes(id) || profile.collectionProgress[id])];
  ui.resetGroup.replaceChildren(
    new Option('Kies een groep', '', true, true),
    ...groups.map(({ id, name }) => new Option(name, id)),
    new Option('Alles resetten', 'all'),
  );
  ui.resetGroup.options[0].disabled = true;
  ui.resetStatus.textContent = '';
  ui.resetDialog.showModal();
});
ui.resetForm.addEventListener('submit', (event) => {
  if (event.submitter?.value !== 'reset') return;
  const group = ui.resetGroup.value;
  if (group === 'all') {
    profile.games = {};
    profile.collectionProgress = {};
  } else {
    delete profile.games[group];
    delete profile.collectionProgress[group];
  }
  save();
  renderHome();
  ui.resetStatus.textContent = group === 'all' ? 'Alle puzzelvoortgang is gereset.'
    : `De voortgang van ${ui.resetGroup.selectedOptions[0].textContent} is gereset.`;
});

ui.backHome.addEventListener('click', () => {
  if (!ui.hintPanel.hidden) closeSpin();
  selection = [];
  ui.game.hidden = true;
  ui.home.hidden = false;
  renderHome();
  (ui.home.querySelector(`[data-group="${activeGroup}"]:enabled`) ?? ui.openCollections).focus();
});


async function loadWordList(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.text();
}

try {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(saveKey));
  } catch {
    // Missing or unreadable saves start a new game.
  }
  profile = {
    points: saved?.points ?? 3,
    coins: saved?.coins ?? 0,
    games: saved?.games ?? (saved?.puzzle ? { easy: saved } : {}),
    styles: {},
    ownedCollections: saved?.ownedCollections ?? [],
    collectionCredits: saved?.collectionCredits ?? {},
    collectionProgress: saved?.collectionProgress ?? {},
  };
  if (!saved?.ownedCollections) {
    for (const { id, legacySeeds } of collections) {
      const purchased = legacySeeds.filter((seed) => saved?.ownedPuzzles?.includes(seed)).length;
      if (purchased === legacySeeds.length) profile.ownedCollections.push(id);
      else if (purchased) profile.collectionCredits[id] = Math.min(purchased, collectionPrice);
      const completed = legacySeeds.flatMap((seed, index) => {
        const game = saved?.seasonalGames?.[seed];
        return game && puzzleComplete(game) ? [index + 1] : [];
      });
      if (completed.length) profile.collectionProgress[id] = { completed };
    }
  }
  for (const { catalog, key } of styleGroups) {
    const previous = saved?.styles?.[key] ?? (key === 'theme' ? { owned: saved?.ownedThemes, active: saved?.theme } : {});
    const owned = catalog.filter(({ id, cost }) => !cost || previous.owned?.includes(id)).map(({ id }) => id);
    const active = owned.includes(previous.active) ? previous.active : 'classic';
    profile.styles[key] = { owned, active };
    document.documentElement.dataset[key] = active;
  }
  renderHome();
  const [source, bonusSource, themedSource, boardSource] = await Promise.all([
    loadWordList('./files/Niveaus.txt'),
    loadWordList('./files/Bonuswoorden.txt'),
    loadWordList('./files/SpecialeWoorden.txt'),
    loadWordList('./files/SpecialePuzzels.json'),
  ]);
  const sections = readLevelSections(source);
  levels.forEach(({ id }, index) => {
    const end = index + 2;
    dictionaries.set(id, readDictionary(sections.slice(0, end).join('\n'), index ? sections[end - 1] : ''));
  });
  bonusWords = readWords(bonusSource);
  collectionWords = readCollectionWords(themedSource);
  collectionBoards = JSON.parse(boardSource);
  renderHome();
  ui.openCollections.disabled = false;
  ui.openReset.disabled = false;
  ui.homeStatus.textContent = '';
} catch (error) {
  console.error(error);
  ui.homeStatus.textContent = 'De puzzels konden niet worden geladen. Vernieuw de pagina om opnieuw te proberen.';
}
