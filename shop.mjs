export const themes = [
  { id: 'classic', name: 'Klassiek', cost: 0 },
  { id: 'sorbet', name: 'Frambozensorbet', cost: 8 },
  { id: 'lagoon', name: 'Blauwe lagune', cost: 8 },
  { id: 'kingsday', name: 'Koningsdag', cost: 12 },
  { id: 'halloween', name: 'Halloween', cost: 12 },
  { id: 'christmas', name: 'Kerstmis', cost: 12 },
  { id: 'beer', name: 'Bier', cost: 12 },
];

export const wheelStyles = [
  { id: 'classic', name: 'Klassiek', cost: 0 },
  { id: 'rings', name: 'Dubbele ring', cost: 6 },
  { id: 'petals', name: 'Bloem', cost: 8 },
  { id: 'octagon', name: 'Achthoek', cost: 8 },
];

export const tileStyles = [
  { id: 'classic', name: 'Klassiek', cost: 0 },
  { id: 'rounded', name: 'Afgerond', cost: 6 },
  { id: 'beveled', name: 'Reliëf', cost: 8 },
  { id: 'double', name: 'Dubbele rand', cost: 8 },
];

export const collectionPrice = 3;

export const collections = [
  { id: 'christmas', name: 'Kerstmis', seeds: ['KERST', 'KERSTMAN', 'KERSTBAL', 'KERSTMIS', 'STERREN', 'RENDIER'] },
  { id: 'newyear', name: 'Nieuwjaar', seeds: ['JANUARI', 'VUURWERK', 'AFTELLEN', 'OUDJAAR', 'PROOST', 'KNALLEN'] },
  { id: 'easter', name: 'Pasen', seeds: ['PASEN', 'PAASEI', 'PAASHAAS', 'KUIKEN', 'LENTE', 'NARCIS'] },
  { id: 'kingsday', name: 'Koningsdag', seeds: ['ORANJE', 'KONING', 'KROON', 'FEESTEN', 'VLAGGEN', 'MARKT'] },
  { id: 'halloween', name: 'Halloween', seeds: ['POMPOEN', 'SPOKEN', 'GRIEZEL', 'MASKER', 'DONKER', 'MONSTER'] },
  {
    id: 'beer', name: 'Bier', seeds: ['PILSNER', 'BROUWSEL', 'HOPBEL', 'TRIPEL', 'WEIZEN', 'TAPKRAAN'],
    words: ['BIER', 'PILS', 'HOP', 'MOUT', 'GIST', 'SAISON', 'STOUT', 'PORTER', 'IPA', 'LAGER', 'TAP', 'BROUWEN'],
  },
  {
    id: 'marvel', name: 'Marvel', seeds: ['MARVEL', 'THANOS', 'MAGNETO', 'WAKANDA', 'GAMORA', 'VENOM'],
    words: ['AVENGER', 'STARK', 'ROGUE', 'VISION', 'ULTRON', 'NEBULA', 'WASP', 'LOKI', 'THOR', 'HULK', 'SPIDEY', 'PARKER'],
  },
  {
    id: 'lord-of-the-rings', name: 'Lord of the Rings', seeds: ['GANDALF', 'ARAGORN', 'LEGOLAS', 'FRODO', 'MORDOR', 'GOLLUM'],
    words: ['GIMLI', 'SAMWISE', 'GONDOR', 'ROHAN', 'SAURON', 'SARUMAN', 'ELROND', 'ARWEN', 'BOROMIR', 'EOWYN', 'HOBBIT', 'SHIRE'],
  },
  {
    id: 'star-wars', name: 'Star Wars', seeds: ['VADER', 'ANAKIN', 'KENOBI', 'AHSOKA', 'TATOOINE', 'ENDOR'],
    words: ['PADME', 'TANO', 'REY', 'NABOO', 'LEIA', 'YODA', 'JEDI', 'SITH', 'GROGU', 'DROID', 'FALCON', 'ALDERAAN'],
  },
  {
    id: 'futurama', name: 'Futurama', seeds: ['FUTURAMA', 'BENDER', 'HERMES', 'ZOIDBERG', 'KROKER', 'NIBBLER'],
    words: ['LEELA', 'FRY', 'PLANET', 'EXPRESS', 'AMYWONG', 'CALCULON', 'ROBOT', 'SLURM', 'OMICRON', 'MARS', 'LRRR'],
  },
];
