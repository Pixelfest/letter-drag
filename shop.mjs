export const themes = [
  { id: 'classic', name: 'Klassiek', cost: 0 },
  { id: 'sorbet', name: 'Frambozensorbet', cost: 8 },
  { id: 'lagoon', name: 'Blauwe lagune', cost: 8 },
  { id: 'kingsday', name: 'Koningsdag', cost: 12 },
  { id: 'halloween', name: 'Halloween', cost: 12 },
  { id: 'christmas', name: 'Kerstmis', cost: 12 },
];
export const hintOptions = [
  { id: 'oneLetter', name: 'Eén vakje onthullen', cost: 0, hints: 1 },
  { id: 'spinLetter', name: 'Alle vakjes van één letter', cost: 10, hints: 2, chance: 1 / 5 },
  { id: 'spinWord', name: 'Een heel woord invullen', cost: 15, hints: 2, chance: 1 / 3 },
  { id: 'spinPuzzle', name: 'Puzzel oplossen', cost: 20, hints: 10, coins: 5, chance: 1 / 2 },
];
