import { useCallback, useEffect, useRef, useState } from "react";
import {
  LEVEL_BONUS,
  EXTRA_SECONDS,
  createLevel,
  moveLetter,
  pieceWords,
  piecePoints,
  completePiece,
  swapLetters,
  buyTime,
  withLevelRack,
  isLevelDone,
  osloDateKey,
} from "./rules.js";

// Ask the dictionary API about one word: true, false, or "unavailable".
async function validateWord(word) {
  try {
    const res = await fetch(`/api/validate?word=${encodeURIComponent(word.toLowerCase())}`);
    if (res.status === 503) return "unavailable";
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.valid);
  } catch (err) {
    console.error("validateWord error:", err);
    return "unavailable";
  }
}

const signature = (words) => words.join("|");

// The same sounds as Ordkobling. A piece with a word this long gets the bonus pling.
const SOUNDS = {
  piece: "/sounds/word_found.mp3",
  longPiece: "/sounds/bonus_pling.mp3",
  bad: "/sounds/invalid_word.mp3",
  levelDone: "/sounds/tada.mp3",
  over: "/sounds/game_finish.mp3",
};
const LONG_WORD = 6;
const SOUND_KEY = "brixord-sound";

function loadSoundOn() {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

// The day's game is kept in the browser, so a player can leave and pick it up
// later the same day. A save from another day is ignored.
const SAVE_KEY = "brixord-save";

function loadSave(date) {
  try {
    const save = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!save || save.date !== date || !save.state || save.state.seedKey !== date) return null;
    if (!["play", "levelDone", "over"].includes(save.phase)) return null;
    return save.phase === "play" ? { ...save, state: withLevelRack(save.state) } : save;
  } catch {
    return null;
  }
}

function storeSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // no storage (private window): the game still works, it just is not kept
  }
}

export function useWordGame() {
  const [date] = useState(() => osloDateKey());
  const [saved] = useState(() => loadSave(date));
  // start | play | paused | levelDone | over. A board left half-way comes back paused.
  const [phase, setPhase] = useState(() => (saved ? (saved.phase === "play" ? "paused" : saved.phase) : "start"));
  const [state, setState] = useState(saved ? saved.state : null);
  const [timeLeft, setTimeLeft] = useState(saved ? saved.timeLeft : 0);
  const [bonus, setBonus] = useState(saved ? saved.bonus : 0);
  const [msg, setMsg] = useState(null);
  // pieceId -> { sig, kind: "checking" | "bad" } for the letters lying on it now
  const [checks, setChecks] = useState({});
  const [isSoundOn, setIsSoundOn] = useState(loadSoundOn);
  const sounds = useRef({}); // name -> Audio, made once in the browser

  const latest = useRef(null); // the state as it is now, for the dictionary callbacks
  const verdicts = useRef(new Map()); // word -> Promise of the dictionary's answer
  const asked = useRef(new Map()); // pieceId -> signature already sent for checking

  latest.current = state;

  const lookup = useCallback((word) => {
    if (!verdicts.current.has(word)) {
      const promise = validateWord(word).then((verdict) => {
        // an outage is not an answer: ask again next time
        if (verdict === "unavailable") verdicts.current.delete(word);
        return verdict;
      });
      verdicts.current.set(word, promise);
    }
    return verdicts.current.get(word);
  }, []);

  useEffect(() => {
    if (typeof Audio === "undefined") return;
    for (const [name, src] of Object.entries(SOUNDS)) sounds.current[name] = new Audio(src);

    // iOS only lets a page play sound after a touch, and the piece sounds come
    // later, after the dictionary answers. So on the first touch every sound is
    // played once, muted (Safari is already audible when play() resolves).
    const unlock = () => {
      for (const audio of Object.values(sounds.current)) {
        audio.muted = true;
        const played = audio.play();
        if (!played) {
          audio.muted = false;
          continue;
        }
        played.then(() => {
          audio.pause();
          audio.currentTime = 0;
        }).catch(() => {}).finally(() => { audio.muted = false; });
      }
    };
    document.addEventListener("pointerdown", unlock, { once: true });
    return () => document.removeEventListener("pointerdown", unlock);
  }, []);

  // Read through a ref so the dictionary callbacks play with the current setting.
  const soundOn = useRef(isSoundOn);
  soundOn.current = isSoundOn;
  const playSound = useCallback((name) => {
    const audio = sounds.current[name];
    if (!soundOn.current || !audio) return;
    try {
      // a copy, so the same sound can overlap itself
      const played = audio.cloneNode().play();
      if (played) played.catch(() => {});
    } catch {
      // no sound is no reason to stop the game
    }
  }, []);

  const toggleSound = useCallback(() => {
    setIsSoundOn((on) => {
      try {
        localStorage.setItem(SOUND_KEY, on ? "off" : "on");
      } catch {
        // not kept, but still switched for now
      }
      return !on;
    });
  }, []);

  const begin = useCallback((level, score) => {
    const next = createLevel(date, level, score);
    asked.current = new Map();
    setChecks({});
    setMsg(null);
    setState(next);
    setTimeLeft(next.seconds);
    setPhase("play");
  }, [date]);

  const start = useCallback(() => begin(1, 0), [begin]);
  const resume = useCallback(() => setPhase((p) => (p === "paused" ? "play" : p)), []);
  const nextLevel = useCallback(() => begin(state.level + 1, state.score + bonus), [begin, state, bonus]);

  useEffect(() => {
    if (!state || phase === "start") return;
    storeSave({ date, phase: phase === "paused" ? "play" : phase, state, timeLeft, bonus });
  }, [date, phase, state, timeLeft, bonus]);

  // Leaving the page (other tab, locked phone) pauses the board.
  useEffect(() => {
    if (phase !== "play") return;
    const pause = () => {
      if (document.hidden) setPhase("paused");
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, [phase]);

  // The clock only runs while a board is in play.
  useEffect(() => {
    if (phase !== "play") return;
    const id = setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === "play" && timeLeft === 0 && state) {
      setPhase("over");
      playSound("over");
    }
  }, [phase, timeLeft, state, playSound]);

  useEffect(() => {
    if (phase === "play" && state && isLevelDone(state)) {
      setBonus(LEVEL_BONUS + timeLeft);
      setPhase("levelDone");
      playSound("levelDone");
    }
  }, [phase, state, timeLeft, playSound]);

  // Whenever a piece is full, check its words. The piece is finished only if
  // the same letters are still lying there when the answers come back.
  useEffect(() => {
    if (phase !== "play" || !state) return;
    for (const piece of state.pieces) {
      if (piece.done) continue;
      const words = pieceWords(state, piece.id);
      if (!words) {
        asked.current.delete(piece.id);
        continue;
      }
      const sig = signature(words);
      if (asked.current.get(piece.id) === sig) continue;
      asked.current.set(piece.id, sig);
      setChecks((c) => ({ ...c, [piece.id]: { sig, kind: "checking" } }));

      const level = state.level;
      Promise.all(words.map(lookup)).then((answers) => {
        const current = (s) => {
          if (!s || s.level !== level || s.pieces[piece.id].done) return false;
          const now = pieceWords(s, piece.id);
          return Boolean(now) && signature(now) === sig;
        };

        if (answers.includes("unavailable")) {
          asked.current.delete(piece.id);
          setChecks((c) => (c[piece.id]?.sig === sig ? { ...c, [piece.id]: undefined } : c));
          setMsg({ text: "Ordboken svarer ikke – prøv igjen om litt", type: "warn" });
          return;
        }
        const wrong = words.filter((_, i) => answers[i] !== true);
        if (wrong.length) {
          setChecks((c) => (c[piece.id]?.sig === sig ? { ...c, [piece.id]: { sig, kind: "bad" } } : c));
          setMsg({ text: `${wrong.join(", ")} er ikke i ordboken`, type: "bad" });
          playSound("bad");
          return;
        }
        setState((s) => (current(s) ? completePiece(s, piece.id) : s));
        setMsg({ text: `${words.join(" + ")}  +${piecePoints(words)} poeng ✓`, type: "ok" });
        // Only for a piece that really locks; the last one of a board plays the board's sound instead.
        const s = latest.current;
        const last = current(s) && s.pieces.every((p) => p.done || p.id === piece.id);
        if (current(s) && !last) playSound(words.some((w) => w.length >= LONG_WORD) ? "longPiece" : "piece");
      });
    }
  }, [phase, state, lookup, playSound]);

  const move = useCallback((from, to) => {
    if (phase !== "play") return;
    setState((s) => moveLetter(s, from, to));
  }, [phase]);

  const swap = useCallback(() => {
    if (phase !== "play") return;
    setMsg(null);
    setState((s) => swapLetters(s));
  }, [phase]);

  const addTime = useCallback(() => {
    if (phase !== "play" || !state) return;
    const next = buyTime(state);
    if (next === state) return;
    setState(next);
    setTimeLeft((t) => t + EXTRA_SECONDS);
  }, [phase, state]);

  // "checking" or "bad" for a piece, as long as the checked letters still lie on it.
  const statusOf = useCallback((pieceId) => {
    const check = checks[pieceId];
    if (!check || !state) return null;
    const words = pieceWords(state, pieceId);
    return words && signature(words) === check.sig ? check.kind : null;
  }, [checks, state]);

  return {
    date,
    phase,
    state,
    timeLeft,
    bonus,
    msg,
    statusOf,
    start,
    resume,
    nextLevel,
    move,
    swap,
    addTime,
    isSoundOn,
    toggleSound,
  };
}
