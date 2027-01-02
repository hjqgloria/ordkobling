// Game rules for Brixord. Everything here is pure: functions take a level
// state and return a new one, and all randomness comes from a seed kept in the
// state, so a given day always deals the same boards and the same letters.

export const LETTER_SCORES = {
  A:1,B:4,C:10,D:1,E:1,F:4,G:3,H:3,I:1,J:4,K:2,L:1,
  M:2,N:1,O:2,P:4,R:1,S:1,T:1,U:3,V:4,W:8,X:10,Y:5,Z:10,Æ:6,Ø:5,Å:4
};

export const VOWELS = "AEIOUYÆØÅ";

// How often each letter is dealt, roughly its share of Norwegian text.
export const LETTER_WEIGHTS = {
  E:154,R:88,N:79,T:77,S:66,A:59,I:58,L:53,D:43,O:42,G:39,K:37,
  M:32,V:24,F:19,U:18,P:18,B:15,H:14,Å:13,Ø:9,J:9,Y:7,Æ:2
};

// Letters worth this much or more are the hard ones to place. From board 10
// they come a little more often on every board, up to HARD_MAX_BOOST times as
// often, and from board 15 the rare letters join them.
const HARD_SCORE = 4;
const HARD_BOOST_PER_LEVEL = 0.2;
const HARD_MAX_BOOST = 3;
export const RARE_LETTERS_FROM = 15;
export const RARE_LETTER_WEIGHTS = { C: 6, W: 3, Z: 3, X: 3 };

// How often each letter is dealt on a given board. Boards 1 to 9 use
// LETTER_WEIGHTS unchanged, so their daily letters stay as they were.
export function letterWeights(level) {
  const weights = level >= RARE_LETTERS_FROM ? { ...LETTER_WEIGHTS, ...RARE_LETTER_WEIGHTS } : { ...LETTER_WEIGHTS };
  const boost = Math.min(1 + HARD_BOOST_PER_LEVEL * Math.max(0, level - 9), HARD_MAX_BOOST);
  if (boost === 1) return weights;
  for (const ch of Object.keys(weights)) {
    if (LETTER_SCORES[ch] >= HARD_SCORE) weights[ch] *= boost;
  }
  return weights;
}

export const MIN_PIECE = 2;
export const MAX_RUNS = 3; // words per piece, so a piece stays solvable
// How often each piece length is aimed for; lengths above the level's limit are left out.
export const PIECE_WEIGHTS = { 2: 3, 3: 5, 4: 5, 5: 4, 6: 3, 7: 2, 8: 2, 9: 1, 10: 1 };
// Two ways out when a board is stuck: a fresh set of letters or a little more
// time. Each costs points, and one point more every time it is used on a board.
export const SWAP_COST = 5;
export const TIME_COST = 5;
export const EXTRA_SECONDS = 20;
export const LEVEL_BONUS = 50; // plus one point per second left on the clock
const MIN_VOWEL_SHARE = 0.3;

// Time for the small boards that ease the player in (4x4 up to 8x8).
const WARMUP_SECONDS = [180, 240, 300, 390, 480];

// The first board is 4x4 and each level adds a row and a column, up to 10x10.
// From 9x9 on there is also less time, and from 10x10 fewer letters to choose from.
// Time can be bought as often as the player likes until board 9, which allows
// TIME_BUYS_FROM_9 buys; every board after it allows three fewer, down to none.
const TIME_BUYS_FROM_9 = 15;
export function levelConfig(level) {
  const size = Math.min(4 + (level - 1), 10);
  const past = Math.max(0, level - WARMUP_SECONDS.length); // levels beyond 8x8
  const rackSize = Math.min(10, Math.max(11 - past, 8));
  return {
    size,
    rackSize,
    seconds: past ? Math.max(480 - 60 * past, 240) : WARMUP_SECONDS[level - 1],
    // The biggest piece always leaves the player one letter to choose with,
    // and on the small boards it is never much more than one row.
    maxPiece: Math.min(rackSize - 1, size + 1),
    maxTimeBuys: level < 9 ? Infinity : Math.max(0, TIME_BUYS_FROM_9 - 3 * (level - 9)),
  };
}

// Seedable PRNG (mulberry32) so a given seed always produces the same sequence.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 32-bit hash of a string, used to turn a date into a PRNG seed.
export function hashStr(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

// The current puzzle day as a YYYY-MM-DD string in Europe/Oslo, so every player
// shares the same boards and they roll over at midnight Norwegian time.
export function osloDateKey(date = new Date()) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Oslo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function neighbours(i, size) {
  const out = [];
  const r = Math.floor(i / size), c = i % size;
  if (r > 0) out.push(i - size);
  if (r < size - 1) out.push(i + size);
  if (c > 0) out.push(i - 1);
  if (c < size - 1) out.push(i + 1);
  return out;
}

// The words of a piece: every horizontal and vertical line of two or more of
// its cells, read left to right and top to bottom.
export function runsOf(cells, size) {
  const set = new Set(cells);
  const sorted = [...cells].sort((a, b) => a - b);
  const runs = [];
  for (const i of sorted) {
    if (i % size === 0 || !set.has(i - 1)) {
      const run = [i];
      while ((run[run.length - 1] + 1) % size !== 0 && set.has(run[run.length - 1] + 1)) run.push(run[run.length - 1] + 1);
      if (run.length >= 2) runs.push(run);
    }
  }
  for (const i of sorted) {
    if (!set.has(i - size)) {
      const run = [i];
      while (set.has(run[run.length - 1] + size)) run.push(run[run.length - 1] + size);
      if (run.length >= 2) runs.push(run);
    }
  }
  return runs;
}

// A 2x2 block would need four interlocking two-letter words, which is too
// hard with random letters, so pieces never contain one.
function hasSquare(cells, size) {
  const set = new Set(cells);
  return cells.some(i => (i + 1) % size !== 0 && set.has(i + 1) && set.has(i + size) && set.has(i + size + 1));
}

function shapeOk(cells, size, maxPiece) {
  return cells.length <= maxPiece && !hasSquare(cells, size) && runsOf(cells, size).length <= MAX_RUNS;
}

// Cut the board into Tetris-like pieces of 2 to `maxPiece` cells. Grows pieces
// from the first free cell; a cell left on its own joins a neighbouring piece.
// Retries with the same random stream until a cut satisfies every shape rule.
export function generatePieces(size, rng, maxPiece) {
  const total = size * size;
  const targets = [];
  for (const [length, weight] of Object.entries(PIECE_WEIGHTS)) {
    if (Number(length) <= maxPiece) for (let n = 0; n < weight; n++) targets.push(Number(length));
  }

  for (let attempt = 0; attempt < 2000; attempt++) {
    const owner = new Array(total).fill(-1);
    const pieces = [];
    let failed = false;

    for (let start = 0; start < total && !failed; start++) {
      if (owner[start] !== -1) continue;
      const id = pieces.length;
      const target = targets[Math.floor(rng() * targets.length)];
      const cells = [start];
      owner[start] = id;

      while (cells.length < target) {
        const candidates = [];
        for (const cell of cells) {
          for (const n of neighbours(cell, size)) {
            if (owner[n] === -1 && !candidates.includes(n) && shapeOk([...cells, n], size, maxPiece)) candidates.push(n);
          }
        }
        if (!candidates.length) break;
        const pick = candidates[Math.floor(rng() * candidates.length)];
        cells.push(pick);
        owner[pick] = id;
      }

      if (cells.length >= MIN_PIECE) {
        pieces.push(cells);
        continue;
      }

      // Too small to be a piece: hand each stranded cell to a neighbour.
      cells.forEach(cell => { owner[cell] = -1; });
      let stranded = cells;
      while (stranded.length && !failed) {
        const before = stranded.length;
        stranded = stranded.filter(cell => {
          const hosts = [...new Set(neighbours(cell, size).map(n => owner[n]))]
            .filter(o => o !== -1 && shapeOk([...pieces[o], cell], size, maxPiece));
          if (!hosts.length) return true;
          const host = hosts[Math.floor(rng() * hosts.length)];
          pieces[host].push(cell);
          owner[cell] = host;
          return false;
        });
        if (stranded.length === before) failed = true;
      }
    }

    if (!failed) return pieces.map(cells => cells.sort((a, b) => a - b));
  }
  throw new Error("Could not cut the board into pieces");
}

// Give touching pieces different colours (greedy colouring).
function colourPieces(pieces, pieceOf, size) {
  const colours = [];
  pieces.forEach((cells, id) => {
    const taken = new Set();
    for (const cell of cells) {
      for (const n of neighbours(cell, size)) {
        if (pieceOf[n] !== id && colours[pieceOf[n]] !== undefined) taken.add(colours[pieceOf[n]]);
      }
    }
    let colour = 0;
    while (taken.has(colour)) colour++;
    colours[id] = colour;
  });
  return colours;
}

// One step of mulberry32 with the generator state kept in the level state.
function nextRandom(state) {
  let a = (state.rngA + 0x6d2b79f5) | 0;
  state.rngA = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function drawLetter(state, vowelsOnly = false) {
  const entries = Object.entries(letterWeights(state.level)).filter(([ch]) => !vowelsOnly || VOWELS.includes(ch));
  let roll = nextRandom(state) * entries.reduce((sum, [, w]) => sum + w, 0);
  for (const [ch, weight] of entries) {
    roll -= weight;
    if (roll < 0) return ch;
  }
  return entries[entries.length - 1][0];
}

const isVowel = (tile) => VOWELS.includes(tile.ch);

function looseTiles(state) {
  return state.board.filter((tile, i) => tile && !state.pieces[state.pieceOf[i]].done);
}

// Fill the empty rack slots so the player always holds `rackSize` letters in
// total (rack plus letters lying on unfinished pieces), with enough vowels.
// Mutates the given (already copied) state.
function refill(state) {
  const inHand = () => state.rack.filter(Boolean).length + looseTiles(state).length;
  const fresh = [];
  for (let slot = 0; slot < state.rack.length && inHand() < state.rackSize; slot++) {
    if (state.rack[slot]) continue;
    state.rack[slot] = { id: state.nextTileId++, ch: drawLetter(state) };
    fresh.push(slot);
  }
  const wanted = Math.ceil(state.rackSize * MIN_VOWEL_SHARE);
  let vowels = state.rack.filter(t => t && isVowel(t)).length + looseTiles(state).filter(isVowel).length;
  for (const slot of fresh) {
    if (vowels >= wanted) break;
    if (isVowel(state.rack[slot])) continue;
    state.rack[slot] = { ...state.rack[slot], ch: drawLetter(state, true) };
    vowels++;
  }
}

// A new level for the given puzzle day. `score` carries over from earlier levels.
// The seed keeps the game's first name, so the daily boards did not change with the rename.
export function createLevel(seedKey, level, score = 0) {
  const { size, rackSize, seconds, maxPiece } = levelConfig(level);
  const seed = hashStr(`ordbrikker-${seedKey}-${level}`);
  const shapes = generatePieces(size, mulberry32(seed), maxPiece);

  const pieceOf = new Array(size * size);
  shapes.forEach((cells, id) => cells.forEach(cell => { pieceOf[cell] = id; }));
  const colours = colourPieces(shapes, pieceOf, size);

  const state = {
    seedKey,
    level,
    size,
    rackSize,
    seconds,
    pieces: shapes.map((cells, id) => ({
      id,
      cells,
      runs: runsOf(cells, size),
      colour: colours[id],
      done: false,
      points: 0,
      words: [],
    })),
    pieceOf,
    board: new Array(size * size).fill(null),
    rack: new Array(rackSize).fill(null),
    score,
    swaps: 0,
    timeBuys: 0,
    rngA: hashStr(`letters-${seedKey}-${level}`),
    nextTileId: 1,
  };
  refill(state);
  return state;
}

const copy = (state) => ({ ...state, board: state.board.slice(), rack: state.rack.slice() });

// A board saved before its level was given more letters gets the extra ones,
// so a game picked up again plays by the same rules as a new one.
export function withLevelRack(state) {
  const { rackSize } = levelConfig(state.level);
  if (state.rackSize >= rackSize) return state;
  const next = copy(state);
  next.rackSize = rackSize;
  while (next.rack.length < rackSize) next.rack.push(null);
  refill(next);
  return next;
}

function locked(state, spot) {
  return spot.zone === "board" && state.pieces[state.pieceOf[spot.index]].done;
}

// Move a letter between the rack and the board. A spot is { zone: "rack" |
// "board", index }; a rack target with index null means "any free slot".
// Dropping on an occupied spot swaps the two letters. Finished pieces are
// locked. Returns the same state when the move is not allowed.
export function moveLetter(state, from, to) {
  const zoneOf = (s, spot) => (spot.zone === "rack" ? s.rack : s.board);
  const tile = zoneOf(state, from)[from.index];
  if (!tile || locked(state, from) || locked(state, to)) return state;

  let target = to;
  if (to.zone === "rack" && (to.index === null || to.index === undefined)) {
    if (from.zone === "rack") return state;
    target = { zone: "rack", index: state.rack.indexOf(null) };
    if (target.index === -1) return state;
  }
  if (!(target.index in zoneOf(state, target))) return state;
  if (target.zone === from.zone && target.index === from.index) return state;

  const next = copy(state);
  const other = zoneOf(next, target)[target.index];
  zoneOf(next, target)[target.index] = tile;
  zoneOf(next, from)[from.index] = other;
  return next;
}

// The words currently spelled on a piece, or null while it has empty cells.
export function pieceWords(state, pieceId) {
  const piece = state.pieces[pieceId];
  if (piece.cells.some(cell => !state.board[cell])) return null;
  return piece.runs.map(run => run.map(cell => state.board[cell].ch).join(""));
}

export function letterPoints(word) {
  let total = 0;
  for (const ch of word) total += LETTER_SCORES[ch] || 0;
  return total;
}

// Longer words are harder to find, so a word's letters count once for every
// letter past the first: two letters ×1, five ×4, eight ×7.
export function wordPoints(word) {
  return letterPoints(word) * Math.max(1, word.length - 1);
}

// A letter that sits in two words counts in both, as in a crossword.
export function piecePoints(words) {
  return words.reduce((sum, w) => sum + wordPoints(w), 0);
}

// Lock a piece whose words have been checked, score it and deal new letters.
export function completePiece(state, pieceId) {
  const words = pieceWords(state, pieceId);
  if (!words || state.pieces[pieceId].done) return state;
  const points = piecePoints(words);
  const next = copy(state);
  next.pieces = state.pieces.map(p => (p.id === pieceId ? { ...p, done: true, points, words } : p));
  next.score = state.score + points;
  refill(next);
  return next;
}

// What the next swap or the next extra seconds cost on this board. (A board
// saved before the counters existed has none, which counts as zero.)
export const swapCost = (state) => SWAP_COST + (state.swaps || 0);
export const timeCost = (state) => TIME_COST + (state.timeBuys || 0);
// How many more times time can be bought on this board (Infinity before board 9).
export const timeBuysLeft = (state) => levelConfig(state.level).maxTimeBuys - (state.timeBuys || 0);

// Throw away every loose letter and deal a fresh set, for a few points.
export function swapLetters(state) {
  const next = copy(state);
  next.board = state.board.map((tile, i) => (tile && state.pieces[state.pieceOf[i]].done ? tile : null));
  next.rack = new Array(state.rackSize).fill(null);
  next.score = Math.max(0, state.score - swapCost(state));
  next.swaps = (state.swaps || 0) + 1;
  refill(next);
  return next;
}

// Pay for EXTRA_SECONDS more on the clock (the clock itself is kept by the
// caller). Unlike a swap this must be afforded, or a player without points
// could keep the clock running for ever, and from board 9 it can only be done
// a few times. Returns the same state when it is not allowed.
export const canBuyTime = (state) => state.score >= timeCost(state) && timeBuysLeft(state) > 0;

export function buyTime(state) {
  if (!canBuyTime(state)) return state;
  const cost = timeCost(state);
  return { ...state, score: state.score - cost, timeBuys: (state.timeBuys || 0) + 1 };
}

export function isLevelDone(state) {
  return state.pieces.every(p => p.done);
}
