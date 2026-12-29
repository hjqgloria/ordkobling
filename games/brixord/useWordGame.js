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

  const verdicts = useRef(new Map()); // word -> Promise of the dictionary's answer
  const asked = useRef(new Map()); // pieceId -> signature already sent for checking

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
    if (phase === "play" && timeLeft === 0 && state) setPhase("over");
  }, [phase, timeLeft, state]);

  useEffect(() => {
    if (phase === "play" && state && isLevelDone(state)) {
      setBonus(LEVEL_BONUS + timeLeft);
      setPhase("levelDone");
    }
  }, [phase, state, timeLeft]);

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
          return;
        }
        setState((s) => (current(s) ? completePiece(s, piece.id) : s));
        setMsg({ text: `${words.join(" + ")}  +${piecePoints(words)} poeng ✓`, type: "ok" });
      });
    }
  }, [phase, state, lookup]);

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
  };
}
