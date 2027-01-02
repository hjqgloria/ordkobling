import { describe, it, expect } from 'vitest';
import {
  MIN_PIECE,
  MAX_RUNS,
  SWAP_COST,
  TIME_COST,
  VOWELS,
  levelConfig,
  mulberry32,
  generatePieces,
  runsOf,
  createLevel,
  moveLetter,
  pieceWords,
  piecePoints,
  wordPoints,
  completePiece,
  swapLetters,
  swapCost,
  LETTER_WEIGHTS,
  RARE_LETTER_WEIGHTS,
  letterWeights,
  timeCost,
  buyTime,
  timeBuysLeft,
  withLevelRack,
  isLevelDone,
} from './rules';

const rack = (index) => ({ zone: 'rack', index });
const board = (index) => ({ zone: 'board', index });

// Put the given letters on a piece's cells, in cell order.
function fill(state, pieceId, letters) {
  const next = { ...state, board: state.board.slice() };
  state.pieces[pieceId].cells.forEach((cell, i) => {
    next.board[cell] = { id: 1000 + cell, ch: letters[i] };
  });
  return next;
}

const inHand = (state) =>
  state.rack.filter(Boolean).length +
  state.board.filter((t, i) => t && !state.pieces[state.pieceOf[i]].done).length;

describe('levelConfig', () => {
  it('starts on a small 4x4 board and grows one step per level', () => {
    expect(levelConfig(1)).toEqual({ size: 4, rackSize: 10, seconds: 180, maxPiece: 5, maxTimeBuys: Infinity });
    expect(levelConfig(2)).toMatchObject({ size: 5, rackSize: 10, seconds: 240 });
    expect(levelConfig(5)).toEqual({ size: 8, rackSize: 10, seconds: 480, maxPiece: 9, maxTimeBuys: Infinity });
  });

  it('gives less time after the 8x8 board and fewer letters after the 9x9', () => {
    expect(levelConfig(6)).toEqual({ size: 9, rackSize: 10, seconds: 420, maxPiece: 9, maxTimeBuys: Infinity });
    expect(levelConfig(7)).toEqual({ size: 10, rackSize: 9, seconds: 360, maxPiece: 8, maxTimeBuys: Infinity });
    expect(levelConfig(20)).toEqual({ size: 10, rackSize: 8, seconds: 240, maxPiece: 7, maxTimeBuys: 0 });
  });

  it('limits buying time from board 9, three fewer times each board', () => {
    expect(levelConfig(8).maxTimeBuys).toBe(Infinity);
    expect(levelConfig(9).maxTimeBuys).toBe(15);
    expect(levelConfig(10).maxTimeBuys).toBe(12);
    expect(levelConfig(11).maxTimeBuys).toBe(9);
    expect(levelConfig(13).maxTimeBuys).toBe(3);
    expect(levelConfig(14).maxTimeBuys).toBe(0);
    expect(levelConfig(30).maxTimeBuys).toBe(0);
  });

  it('always leaves the player a letter more than the biggest piece needs', () => {
    for (let level = 1; level <= 20; level++) {
      const { rackSize, maxPiece } = levelConfig(level);
      expect(maxPiece).toBeLessThan(rackSize);
    }
  });
});

describe('runsOf', () => {
  it('finds the words of an L piece', () => {
    // S / O / L A  on an 8-wide board, as rows 0-2 of column 0 plus (2,1)
    expect(runsOf([0, 8, 16, 17], 8)).toEqual([[16, 17], [0, 8, 16]]);
  });

  it('does not join cells across the edge of the board', () => {
    expect(runsOf([7, 8, 9], 8)).toEqual([[8, 9]]);
  });
});

describe('generatePieces', () => {
  it('cuts every board into connected pieces that follow the shape rules', () => {
    for (let level = 1; level <= 8; level++) {
      const { size, maxPiece } = levelConfig(level);
      for (let seed = 1; seed <= 40; seed++) {
        const pieces = generatePieces(size, mulberry32(seed), maxPiece);
        const all = pieces.flat();
        expect(all.length).toBe(size * size);
        expect(new Set(all).size).toBe(size * size);

        for (const cells of pieces) {
          expect(cells.length).toBeGreaterThanOrEqual(MIN_PIECE);
          expect(cells.length).toBeLessThanOrEqual(maxPiece);
          expect(runsOf(cells, size).length).toBeLessThanOrEqual(MAX_RUNS);

          const set = new Set(cells);
          // no 2x2 block
          expect(cells.some(i => (i + 1) % size !== 0 && set.has(i + 1) && set.has(i + size) && set.has(i + size + 1))).toBe(false);
          // every cell is part of a word
          expect(new Set(runsOf(cells, size).flat()).size).toBe(cells.length);
          // connected
          const seen = new Set([cells[0]]);
          const queue = [cells[0]];
          while (queue.length) {
            const i = queue.pop();
            const next = [i - size, i + size];
            if (i % size !== 0) next.push(i - 1);
            if ((i + 1) % size !== 0) next.push(i + 1);
            for (const n of next) if (set.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); }
          }
          expect(seen.size).toBe(cells.length);
        }
      }
    }
  });
});

describe('createLevel', () => {
  it('is the same for everyone on a given day and differs across days and levels', () => {
    const a = createLevel('2026-12-27', 1);
    expect(createLevel('2026-12-27', 1)).toEqual(a);
    expect(createLevel('2026-12-28', 1).rack).not.toEqual(a.rack);
    expect(createLevel('2026-12-27', 2).size).toBe(5);
  });

  it('never makes a piece that needs every letter the player holds', () => {
    for (let level = 1; level <= 9; level++) {
      for (const day of ['2027-01-01', '2027-01-02', '2027-01-03']) {
        const state = createLevel(day, level);
        const biggest = Math.max(...state.pieces.map(p => p.cells.length));
        expect(biggest).toBeLessThan(state.rackSize);
      }
    }
  });

  it('deals a full rack with enough vowels', () => {
    for (let day = 1; day <= 28; day++) {
      const state = createLevel(`2027-02-${String(day).padStart(2, '0')}`, 1);
      expect(state.rack.filter(Boolean).length).toBe(10);
      expect(state.rack.filter(t => VOWELS.includes(t.ch)).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives touching pieces different colours', () => {
    const state = createLevel('2026-12-27', 1);
    state.pieceOf.forEach((id, i) => {
      for (const n of [i + 1, i + state.size]) {
        if (n >= state.board.length || (n === i + 1 && n % state.size === 0)) continue;
        if (state.pieceOf[n] !== id) expect(state.pieces[state.pieceOf[n]].colour).not.toBe(state.pieces[id].colour);
      }
    });
  });
});

describe('moveLetter', () => {
  it('moves a letter from the rack to the board and back to a free slot', () => {
    const start = createLevel('test', 1);
    const tile = start.rack[2];
    const placed = moveLetter(start, rack(2), board(5));
    expect(placed.board[5]).toBe(tile);
    expect(placed.rack[2]).toBeNull();
    expect(start.rack[2]).toBe(tile); // the old state is untouched

    const back = moveLetter(placed, board(5), rack(null));
    expect(back.board[5]).toBeNull();
    expect(back.rack[2]).toBe(tile);
  });

  it('swaps when dropped on another letter', () => {
    const start = createLevel('test', 1);
    const [a, b] = [start.rack[0], start.rack[1]];
    const placed = moveLetter(start, rack(0), board(5));
    const swapped = moveLetter(placed, rack(1), board(5));
    expect(swapped.board[5]).toBe(b);
    expect(swapped.rack[1]).toBe(a);
  });

  it('ignores empty sources, moves onto itself and finished pieces', () => {
    const start = createLevel('test', 1);
    expect(moveLetter(start, board(5), rack(null))).toBe(start);
    expect(moveLetter(start, rack(0), rack(0))).toBe(start);
    expect(moveLetter(start, rack(0), rack(null))).toBe(start);

    const pieceId = start.pieceOf[0];
    const done = completePiece(fill(start, pieceId, 'ABCDEFGHIJ'), pieceId);
    expect(moveLetter(done, rack(0), board(0))).toBe(done);
    expect(moveLetter(done, board(0), rack(null))).toBe(done);
  });
});

describe('finishing a piece', () => {
  it('reads the words once the piece is full', () => {
    const state = createLevel('test', 1);
    const piece = state.pieces[0];
    expect(pieceWords(state, 0)).toBeNull();
    const full = fill(state, 0, 'ABCDEFGHIJ');
    const words = pieceWords(full, 0);
    expect(words.length).toBe(piece.runs.length);
    expect(words.join('').length).toBe(piece.runs.flat().length);
  });

  it('weights each word by its length', () => {
    // S=1 O=2 L=1 -> 4, three letters -> x2; L=1 A=1 -> 2, two letters -> x1
    expect(wordPoints('LA')).toBe(2);
    expect(wordPoints('SOL')).toBe(8);
    expect(wordPoints('SOLEN')).toBe(24);
    expect(piecePoints(['SOL', 'LA'])).toBe(10);
    // the same letters are worth more as one long word than as two short ones
    expect(piecePoints(['SOLEN'])).toBeGreaterThan(piecePoints(['SOL', 'EN']));
  });

  it('locks the piece, adds the points and tops the letters up again', () => {
    let state = createLevel('test', 1);
    const piece = state.pieces[0];
    // play the piece with letters from the rack
    piece.cells.forEach((cell, i) => { state = moveLetter(state, rack(i), board(cell)); });
    expect(inHand(state)).toBe(10);
    const words = pieceWords(state, 0);

    const done = completePiece(state, 0);
    expect(done.pieces[0]).toMatchObject({ done: true, words, points: piecePoints(words) });
    expect(done.score).toBe(done.pieces[0].points);
    expect(done.rack.filter(Boolean).length).toBe(10);
    expect(inHand(done)).toBe(10);
    expect(completePiece(done, 0)).toBe(done);
  });

  it('the level is done when every piece is', () => {
    let state = createLevel('test', 1);
    expect(isLevelDone(state)).toBe(false);
    for (const piece of state.pieces) state = completePiece(fill(state, piece.id, 'ABCDEFGHIJ'), piece.id);
    expect(isLevelDone(state)).toBe(true);
  });
});

describe('swapLetters', () => {
  it('deals new letters, clears loose ones and costs points but never below zero', () => {
    let state = createLevel('test', 1);
    state = completePiece(fill(state, 0, 'KKKKKKKKKK'), 0);
    const before = state.score;
    const lockedCell = state.pieces[0].cells[0];
    const freeCell = state.pieceOf.findIndex(id => id !== 0);
    state = moveLetter(state, rack(0), board(freeCell));

    const swapped = swapLetters(state);
    expect(swapped.score).toBe(Math.max(0, before - SWAP_COST));
    expect(swapped.board[freeCell]).toBeNull();
    expect(swapped.board[lockedCell]).toBe(state.board[lockedCell]);
    expect(swapped.rack.filter(Boolean).length).toBe(10);
    expect(swapped.rack.map(t => t.id)).not.toEqual(state.rack.map(t => t && t.id));

    expect(swapLetters(createLevel('test', 1)).score).toBe(0);
  });

  it('costs one point more every time on a board', () => {
    const state = { ...createLevel('test', 1), score: 100 };
    expect(swapCost(state)).toBe(SWAP_COST);
    const once = swapLetters(state);
    expect(once.score).toBe(100 - SWAP_COST);
    expect(swapCost(once)).toBe(SWAP_COST + 1);
    expect(swapLetters(once).score).toBe(100 - SWAP_COST - (SWAP_COST + 1));
    // a new board starts from the first price again
    expect(swapCost(createLevel('test', 2, once.score))).toBe(SWAP_COST);
  });
});

describe('buyTime', () => {
  it('costs one point more every time, apart from the price of a swap', () => {
    const state = { ...createLevel('test', 1), score: 100 };
    const once = buyTime(state);
    expect(once.score).toBe(100 - TIME_COST);
    expect(timeCost(once)).toBe(TIME_COST + 1);
    expect(swapCost(once)).toBe(SWAP_COST);
    expect(buyTime(once).score).toBe(100 - TIME_COST - (TIME_COST + 1));
    expect(once.rack).toBe(state.rack); // the letters are left alone
  });

  it('is refused when the player cannot afford it', () => {
    const poor = { ...createLevel('test', 1), score: TIME_COST - 1 };
    expect(buyTime(poor)).toBe(poor);
  });
});

describe('withLevelRack', () => {
  it('gives a board saved with too few letters the missing ones', () => {
    const now = createLevel('test', 6);
    // the same board as it was saved when 9x9 dealt nine letters
    const old = { ...now, rackSize: 9, rack: now.rack.slice(0, 9) };
    const fixed = withLevelRack(old);
    expect(fixed.rackSize).toBe(10);
    expect(fixed.rack.filter(Boolean).length).toBe(10);
    expect(fixed.rack.slice(0, 9)).toEqual(old.rack);
    expect(swapLetters(fixed).rack.filter(Boolean).length).toBe(10);
  });

  it('leaves a board with the right number of letters alone', () => {
    const state = createLevel('test', 6);
    expect(withLevelRack(state)).toBe(state);
  });
});

describe('buyTime from board 9', () => {
  it('stops when the board\'s buys are used up', () => {
    let state = { ...createLevel('test', 13), score: 1000 };
    expect(timeBuysLeft(state)).toBe(3);
    for (let i = 0; i < 3; i++) state = buyTime(state);
    expect(timeBuysLeft(state)).toBe(0);
    expect(buyTime(state)).toBe(state);
    expect(buyTime({ ...createLevel('test', 14), score: 1000 }).timeBuys).toBe(0);
  });

  it('has no limit before board 9', () => {
    expect(timeBuysLeft(createLevel('test', 8))).toBe(Infinity);
  });
});

describe('letterWeights', () => {
  const hard = ['B', 'F', 'J', 'P', 'V', 'Y', 'Æ', 'Ø', 'Å'];

  it('leaves boards 1 to 9 as they were', () => {
    for (let level = 1; level <= 9; level++) expect(letterWeights(level)).toEqual(LETTER_WEIGHTS);
  });

  it('deals the hard letters a little more often from board 10', () => {
    const [w9, w10, w14] = [letterWeights(9), letterWeights(10), letterWeights(14)];
    for (const ch of hard) {
      expect(w10[ch]).toBeGreaterThan(w9[ch]);
      expect(w14[ch]).toBeGreaterThan(w10[ch]);
    }
    expect(w14.E).toBe(w9.E);
    expect(letterWeights(40).B).toBe(LETTER_WEIGHTS.B * 3);
  });

  it('brings in C, W, X and Z from board 15', () => {
    for (const ch of Object.keys(RARE_LETTER_WEIGHTS)) {
      expect(letterWeights(14)[ch]).toBeUndefined();
      expect(letterWeights(15)[ch]).toBeGreaterThan(0);
    }
  });

  it('never deals them before board 15, and does on the later boards', () => {
    const dealt = (level) => ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
      .flatMap(day => swapLetters(swapLetters(createLevel(day, level))).rack.map(t => t.ch));
    expect(dealt(14).some(ch => 'CWXZ'.includes(ch))).toBe(false);
    expect([15, 16, 17, 18, 19, 20].flatMap(dealt).some(ch => 'CWXZ'.includes(ch))).toBe(true);
  });
});
