import { useEffect, useState } from "react";

const NAME_KEY = "ordbrikker-name";

function ScoreList({ title, entries }) {
  return (
    <div className="flex-1 min-w-0">
      <p className="text-[11px] text-[#888] uppercase tracking-widest mb-1">{title}</p>
      {entries.length === 0 && <p className="text-xs text-[#666]">Ingen ennå</p>}
      {entries.map((entry, i) => (
        <div key={entry.name} className="flex justify-between text-xs text-paper py-0.5 gap-2">
          <span className="truncate">{i + 1}. {entry.name}</span>
          <span className="text-bonus font-mono">{entry.score}</span>
        </div>
      ))}
    </div>
  );
}

export default function EndCard({ score, level, piecesDone, onRestart }) {
  const [board, setBoard] = useState(null);
  const [boardError, setBoardError] = useState(false);
  const [name, setName] = useState(() => {
    try { return localStorage.getItem(NAME_KEY) || ""; } catch (e) { return ""; }
  });
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [note, setNote] = useState(null);

  const loadBoard = async () => {
    try {
      const res = await fetch("/api/leaderboard?game=ordbrikker");
      if (!res.ok) throw new Error(`status ${res.status}`);
      setBoard(await res.json());
      setBoardError(false);
    } catch (e) {
      setBoardError(true);
    }
  };
  useEffect(() => { loadBoard(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (sending || !name.trim()) return;
    setSending(true);
    setNote(null);
    try {
      const res = await fetch("/api/leaderboard?game=ordbrikker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), score }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      try { localStorage.setItem(NAME_KEY, name.trim()); } catch (err) {}
      setSubmitted(true);
      setNote("Sendt inn! ★");
      loadBoard();
    } catch (err) {
      setNote("Kunne ikke sende inn. Prøv igjen.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="w-[calc(100%-16px)] max-w-[420px] bg-black rounded-xl p-5 text-center">
      <p className="text-xs text-[#888] uppercase tracking-widest">Tiden er ute</p>
      <p className="text-[34px] font-extrabold text-bonus">{score} poeng</p>
      <p className="text-xs text-[#aaa] mb-4">
        Kom til brett {level} · {piecesDone} {piecesDone === 1 ? "brikke" : "brikker"} fullført på det
      </p>

      {score > 0 && !submitted && (
        <form onSubmit={submit} className="flex gap-2 mb-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={32}
            placeholder="Navn til topplisten"
            className="bg-ink border border-[#444] rounded-lg px-3 py-2 text-base text-paper flex-1 min-w-0 outline-none focus:border-bonus"
          />
          <button type="submit" disabled={sending} className="bg-bonus text-ink text-xs font-bold px-4 rounded-lg disabled:opacity-50">
            Send
          </button>
        </form>
      )}
      {note && <p className="text-xs text-paper mb-2">{note}</p>}

      <button
        onClick={onRestart}
        className="bg-paper text-ink rounded-full px-7 py-3 text-[15px] font-bold transition-transform active:scale-95 cursor-pointer my-4"
      >
        Spill igjen
      </button>

      {boardError && <p className="text-xs text-[#888]">Topplisten er ikke tilgjengelig akkurat nå.</p>}
      {board && (
        <div className="flex gap-5 text-left">
          <ScoreList title="I dag" entries={board.daily} />
          <ScoreList title="Alle tider" entries={board.allTime} />
        </div>
      )}
    </div>
  );
}
