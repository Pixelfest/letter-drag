import { generatePuzzle, hasAccent, readWords, readDictionary, shuffle } from './puzzle.mjs';
import { clues } from './clues.mjs';
import { hintOptions, themes } from './shop.mjs';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map((element) => [element.id, element]));
const saveKey = 'letterronde-v1';
const maxBonusWords = 3;
const levels = ['easy', 'medium', 'hard'];
const dictionaries = new Map();
let profile;
let audio;
let bonusWords;
let state;
let selection = [];
let pointer = null;
let previousPoint;
let tiles = [];
let spinAnimation;
const hintPrice = 2;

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
  const recentWords = state
    ? [...(state.recentWords ?? []), state.puzzle.words.map(({ word }) => word)].slice(-10)
    : [];
  const puzzle = generatePuzzle(dictionaries.get(profile.level), round, state?.puzzle.seed, Math.random, recentWords);
  state = { round, puzzle, solved: [], revealed: [], bonus: [], starterEligible, recentWords };
  profile.games[profile.level] = state;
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

function render(justSolved) {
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
    const markers = [starterCells.has(id) && 'Startwoord', centerpieceCells.has(id) && 'Centraal woord',
      activeClue?.cells.includes(id) && 'Woord met omschrijving'].filter(Boolean);
    cell.setAttribute('aria-label', [...markers, cell.textContent || 'Bedekt vakje'].join(', '));
    return cell;
  }));
  const complete = state.solved.length === words.length;
  ui.round.textContent = `#${state.round}`;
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
  ui.status.textContent = complete ? 'Puzzel opgelost!' : '';
  if (complete && state.earnedCoins) {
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
    state.earnedCoins = state.round % 5 === 0 ? 6 : 1;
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
  if (state.solved.includes(word)) {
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
  } else if (bonusWords.has(word) || dictionaries.get(profile.level).words.has(word)) {
    const rewarded = state.bonus.length < maxBonusWords;
    state.bonus.push(word);
    if (rewarded) profile.points++;
    save();
    render();
    playSound([440, 554, 660]);
    ui.status.textContent = `Bonuswoord: ${word}!${rewarded ? ' +1 Hint' : ''}`;
    flyReward(Number(rewarded), ui.hint.firstElementChild);
  } else {
    ui.status.textContent = word.length < 3 ? 'Kies minstens 3 letters.' : word + ' staat niet in de woordenlijst.';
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

function buyHintOption(option, status) {
  if (profile.ownedHints.includes(option.id)) return;
  if (profile.coins < option.cost) {
    status.textContent = `Je hebt nog ${option.cost - profile.coins} munten nodig.`;
    return;
  }
  profile.coins -= option.cost;
  profile.ownedHints.push(option.id);
  save();
  status.textContent = `${option.name} is vrijgespeeld.`;
}

function renderHintOptions() {
  for (const option of hintOptions) {
    const { id, cost, name, hints, coins, chance } = option;
    const odds = chance ? ` · 1 op ${Math.round(1 / chance)}` : '';
    const usage = `${hints} ${hints === 1 ? 'Hint' : 'Hints'}${coins ? ` + ${coins} Munten` : ''}`;
    const price = cost && !profile.ownedHints.includes(id) ? `Speel vrij voor ${cost} Munten` : usage;
    ui[id].textContent = `${name} · ${price}${odds}`;
  }
}

function revealOneCell({ hints }) {
  const covered = coveredCells();
  if (!covered.length) {
    ui.spinResult.textContent = 'Alle vakjes zijn al zichtbaar.';
    return;
  }
  if (profile.points < hints) {
    ui.spinResult.textContent = 'Je hebt 1 Hint nodig om een vakje te onthullen.';
    return;
  }
  const { x, y, letter } = shuffle(covered)[0];
  state.revealed.push(`${x},${y}`);
  profile.points -= hints;
  save();
  render();
  playSound([440, 588]);
  ui.spinResult.textContent = `De letter ${letter} is onthuld.`;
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
  ui.spinResult.textContent = '';
  renderHintOptions();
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

function spin({ id, chance, hints, coins = 0 }) {
  const covered = coveredCells();
  const letters = [...new Set(state.puzzle.rack)].filter((letter) => covered.some((cell) => cell.letter === letter));
  const words = state.puzzle.words.filter(({ word }) => !state.solved.includes(word));
  const isLetter = id === 'spinLetter';
  const candidates = isLetter ? letters : words;
  if (!candidates.length) {
    ui.spinResult.textContent = isLetter && words.length ? 'Alle letters zijn al zichtbaar.' : 'Puzzel opgelost!';
    return;
  }
  if (profile.points < hints || profile.coins < coins) {
    ui.spinResult.textContent = `Je hebt ${hints} Hints${coins ? ` en ${coins} Munten` : ''} nodig voor deze draai.`;
    return;
  }
  profile.points -= hints;
  profile.coins -= coins;
  const won = Math.random() < chance;
  const prize = won ? shuffle(candidates)[0] : null;
  let word;
  let completed = false;
  let result = 'Rood. Deze keer heb je niets gewonnen.';
  if (won && id === 'spinPuzzle') {
    for (const { word } of words) solveWord(word);
    completed = true;
    result = 'Gewonnen! De hele puzzel is ingevuld.';
  } else if (prize && isLetter) {
    const revealed = covered.filter(({ letter }) => letter === prize);
    state.revealed.push(...revealed.map(({ x, y }) => `${x},${y}`));
    result = `De letter ${prize} is onthuld op ${revealed.length} ${revealed.length === 1 ? 'vakje' : 'vakjes'}.`;
  } else if (prize) {
    word = prize.word;
    const { complete } = solveWord(word);
    completed = complete;
    result = complete ? `${word} is ingevuld. Puzzel opgelost!` : `${word} is ingevuld!`;
  }
  save();
  ui.points.textContent = profile.points;
  ui.coins.textContent = profile.coins;
  ui.discWrap.hidden = false;
  ui.spinResult.textContent = 'Het wiel draait…';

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
    render(word);
    ui.spinResult.textContent = result;
    if (completed) {
      flyReward(state.earnedCoins, ui.gameCoinIcon);
      flyReward(1, ui.hint.firstElementChild);
    }
    playSound(won ? [392, 523, 659] : [294, 220], 0.035);
  };
}

for (const option of hintOptions) {
  ui[option.id].addEventListener('click', () => {
    if (spinAnimation) return;
    if (!option.cost || profile.ownedHints.includes(option.id)) {
      if (option.chance) spin(option);
      else revealOneCell(option);
      return;
    }
    buyHintOption(option, ui.spinResult);
    renderHintOptions();
    ui.coins.textContent = profile.coins;
  });
}
ui.next.addEventListener('click', () => {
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
  ui.levels.querySelector('[value="' + profile.level + '"]').checked = true;
  ui.start.textContent = profile.games[profile.level] ? 'Verdergaan' : 'Starten';
}

function renderShop() {
  ui.shopBalance.textContent = `Saldo · ${profile.coins} munten`;
  ui.shopHints.replaceChildren(...hintOptions.filter(({ cost }) => cost).map((option) => {
    const button = document.createElement('button');
    const owned = profile.ownedHints.includes(option.id);
    button.type = 'button';
    button.className = 'balance';
    button.disabled = owned;
    button.textContent = `${option.name} · ${owned ? 'Vrijgespeeld' : `${option.cost} munten`}`;
    button.addEventListener('click', () => {
      buyHintOption(option, ui.shopStatus);
      renderHome();
      renderShop();
      (ui.shopHints.querySelector('button:not(:disabled)') ?? ui.themes.firstElementChild).focus();
    });
    return button;
  }));
  ui.themes.replaceChildren(...themes.map(({ id, name, cost }) => {
    const active = document.documentElement.dataset.theme === id;
    const owned = profile.ownedThemes.includes(id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'theme-option balance';
    button.dataset.palette = id;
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
        profile.ownedThemes.push(id);
      }
      profile.theme = id;
      document.documentElement.dataset.theme = id;
      save();
      renderHome();
      renderShop();
      ui.themes.querySelector('[aria-pressed="true"]').focus();
      ui.shopStatus.textContent = `${name} is ingesteld.`;
    });
    return button;
  }));
}

ui.openShop.addEventListener('click', () => {
  renderShop();
  ui.shopStatus.textContent = '';
  ui.shopDialog.showModal();
});

ui.buyHint.addEventListener('click', () => {
  if (profile.coins < hintPrice) {
    ui.shopStatus.textContent = `Je hebt nog ${hintPrice - profile.coins} Munten nodig.`;
    return;
  }
  profile.coins -= hintPrice;
  profile.points++;
  save();
  renderHome();
  renderShop();
  ui.shopStatus.textContent = `1 Hint gekocht. Je hebt nu ${profile.points} Hints.`;
});

ui.openGuide.addEventListener('click', () => {
  ui.home.hidden = true;
  ui.guide.hidden = false;
  ui.closeGuide.focus();
});
ui.closeGuide.addEventListener('click', () => {
  ui.guide.hidden = true;
  ui.home.hidden = false;
  ui.openGuide.focus();
});

ui.levels.addEventListener('change', (event) => {
  profile.level = event.target.value;
  save();
  renderHome();
});

ui.backHome.addEventListener('click', () => {
  if (!ui.hintPanel.hidden) closeSpin();
  selection = [];
  ui.game.hidden = true;
  ui.home.hidden = false;
  renderHome();
  ui.start.focus();
});

ui.start.addEventListener('click', () => {
  try {
    state = profile.games[profile.level];
    if (!state) {
      openPuzzle(1);
    } else if (state.puzzle.words.some(({ word }) => hasAccent(word))) {
      const complete = state.solved.length === state.puzzle.words.length;
      openPuzzle(state.round + Number(complete), complete || state.solved.length === 0);
    } else {
      const bonus = state.bonus.filter((word) => !hasAccent(word));
      if (bonus.length !== state.bonus.length) {
        state.bonus = bonus;
        save();
      }
      render();
    }
    ui.homeStatus.textContent = '';
    ui.home.hidden = true;
    ui.game.hidden = false;
    ui.backHome.focus();
    playSound([330, 440], 0.032);
  } catch (error) {
    console.error(error);
    ui.homeStatus.textContent = 'De puzzel kon niet worden gemaakt. Probeer opnieuw.';
  }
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
    level: levels.includes(saved?.level) ? saved.level : 'easy',
    games: saved?.games ?? (saved?.puzzle ? { easy: saved } : {}),
    ownedHints: hintOptions.filter(({ id }) => saved?.ownedHints?.includes(id)).map(({ id }) => id),
    ownedThemes: ['classic', ...themes.filter(({ id, cost }) => cost && saved?.ownedThemes?.includes(id)).map(({ id }) => id)],
    theme: saved?.theme,
  };
  renderHome();
  document.documentElement.dataset.theme = profile.ownedThemes.includes(profile.theme) ? profile.theme : 'classic';
  const [source, bonusSource] = await Promise.all([
    loadWordList('./files/Niveaus.txt'),
    loadWordList('./files/Bonuswoorden.txt'),
  ]);
  const sections = source.split(/^\[(?:A1|A2|B1|B2)\]\s*$/m).slice(1).map((part) => part.trim().split(/\s+/).join('\n'));
  if (sections.length !== 4 || sections.some((section) => !section)) throw new Error('Ongeldige niveaulijst');
  levels.forEach((level, index) => {
    const end = index + 2;
    dictionaries.set(level, readDictionary(sections.slice(0, end).join('\n'), index ? sections[end - 1] : ''));
  });
  bonusWords = readWords(bonusSource);
  ui.levels.disabled = false;
  ui.start.disabled = false;
  ui.homeStatus.textContent = '';
} catch (error) {
  console.error(error);
  ui.homeStatus.textContent = 'De woordenlijsten konden niet worden geladen. Vernieuw de pagina om opnieuw te proberen.';
}
