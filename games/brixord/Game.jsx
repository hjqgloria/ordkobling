import { useWordGame } from "./useWordGame";
import PlayArea from "./PlayArea";
import EndCard from "./EndCard";
import "./brixord.css";
import { EXTRA_SECONDS, RARE_LETTERS_FROM, canBuyTime, levelConfig, swapCost, timeBuysLeft, timeCost } from "./rules.js";

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const btnClass = "bg-paper text-ink rounded-full px-7 py-3 text-[15px] font-bold transition-transform active:scale-95 cursor-pointer";
// The two rescue buttons get their own colours so they are easy to tell apart.
const rescueClass = "border-2 rounded-2xl px-3 py-2 font-bold leading-tight active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-default disabled:active:scale-100";
const swapClass = `${rescueClass} border-amber-400 bg-amber-400/10 text-amber-300`;
const timeClass = `${rescueClass} border-sky-400 bg-sky-400/10 text-sky-300`;
const msgClass = { ok: "text-bonus", warn: "text-amber-400", bad: "text-red-400" };

export default function Game() {
  const game = useWordGame();
  const { state, phase } = game;

  return (
    <div className="brixord bg-ink min-h-[100dvh] flex flex-col items-center p-3 pb-10 font-sans select-none [-webkit-tap-highlight-color:transparent]">
      <h1 className="text-paper text-xl font-bold mb-2 tracking-widest">BRIXORD</h1>

      {phase === "start" && (
        <div className="w-[calc(100%-16px)] max-w-[420px] bg-black rounded-xl p-5 text-center">
          <p className="text-sm text-paper leading-relaxed mb-3">
            Brettet er delt i brikker. Dra bokstaver inn i en brikke slik at hver rad og hver kolonne
            i brikken blir et ord.
          </p>
          <p className="text-xs text-[#aaa] leading-relaxed mb-5">
            Når en brikke er full av gyldige ord, låses den og gir poeng. Lange ord gir mye mer enn korte. Fyll alle brikkene før tiden
            er ute, så venter et større brett. Det første er lite, og de blir vanskeligere etter hvert.
            Du kan ta pause når du vil og fortsette senere samme dag.
          </p>
          <button onClick={game.start} className={btnClass}>Start dagens brett</button>
        </div>
      )}

      {(phase === "play" || phase === "paused" || phase === "levelDone") && state && (
        <>
          <div className="w-[calc(100%-16px)] max-w-[420px] flex items-end justify-between mb-1">
            <div>
              <p className="text-[11px] text-[#888] uppercase tracking-widest">Poeng</p>
              <p className="text-2xl font-extrabold text-bonus leading-none">{state.score}</p>
            </div>
            <div className="text-center">
              <p className="text-[11px] text-[#888] uppercase tracking-widest">Brett</p>
              <p className="text-2xl font-extrabold text-paper leading-none">{state.level}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#888] uppercase tracking-widest">Tid</p>
              <p className={`text-2xl font-extrabold leading-none ${game.timeLeft > 60 ? "text-paper" : "text-red-400"}`}>{clock(game.timeLeft)}</p>
              <button onClick={game.toggleSound} className="text-[10px] text-[#888] hover:text-paper mt-0.5 cursor-pointer">
                Lyd: {game.isSoundOn ? "PÅ" : "AV"}
              </button>
            </div>
          </div>

          <div className="h-6 flex items-center">
            {game.msg && <span className={`text-sm font-semibold ${msgClass[game.msg.type]}`}>{game.msg.text}</span>}
          </div>

          {phase === "play" && (
            <>
              <PlayArea state={state} statusOf={game.statusOf} onMove={game.move} />
              <div className="mt-4 w-[calc(100%-16px)] max-w-[420px] grid grid-cols-2 gap-6">
                <button onClick={game.swap} className={swapClass}>
                  <span className="block text-sm">🔀 Bytt bokstaver</span>
                  <span className="block text-[11px] font-normal opacity-80">−{swapCost(state)} poeng</span>
                </button>
                <button onClick={game.addTime} disabled={!canBuyTime(state)} className={timeClass}>
                  <span className="block text-sm">⏱ +{EXTRA_SECONDS} sekunder</span>
                  <span className="block text-[11px] font-normal opacity-80">
                    {timeBuysLeft(state) > 0 ? `−${timeCost(state)} poeng` : "Ingen flere"}
                    {Number.isFinite(timeBuysLeft(state)) && timeBuysLeft(state) > 0 && ` · ${timeBuysLeft(state)} igjen`}
                  </span>
                </button>
              </div>
            </>
          )}

          {phase === "paused" && (
            <div className="w-[calc(100%-16px)] max-w-[420px] bg-black rounded-xl p-5 text-center">
              <p className="text-2xl font-extrabold text-paper mb-1">Pause</p>
              <p className="text-sm text-paper mb-4">
                Brett {state.level} venter på deg. Klokka står stille til du fortsetter.
              </p>
              <button onClick={game.resume} className={btnClass}>Fortsett</button>
            </div>
          )}

          {phase === "levelDone" && (
            <div className="w-[calc(100%-16px)] max-w-[420px] bg-black rounded-xl p-5 text-center">
              <p className="text-2xl font-extrabold text-bonus mb-1">Brett {state.level} er gjennomført! 🎉</p>
              <p className="text-sm text-paper mb-4">Bonus for tiden som var igjen: +{game.bonus} poeng</p>
              <p className="text-xs text-[#aaa] mb-4">
                Neste brett er {levelConfig(state.level + 1).size}×{levelConfig(state.level + 1).size} med{" "}
                {levelConfig(state.level + 1).rackSize} bokstaver og {clock(levelConfig(state.level + 1).seconds)} på klokka.
                {Number.isFinite(levelConfig(state.level + 1).maxTimeBuys) &&
                  (levelConfig(state.level + 1).maxTimeBuys > 0
                    ? ` Du kan kjøpe tid ${levelConfig(state.level + 1).maxTimeBuys} ganger.`
                    : " Det går ikke lenger å kjøpe tid.")}
                {state.level + 1 === RARE_LETTERS_FROM && " Nå kommer også C, W, X og Z."}
              </p>
              <button onClick={game.nextLevel} className={btnClass}>Neste brett</button>
            </div>
          )}
        </>
      )}

      {phase === "over" && state && (
        <EndCard
          score={state.score}
          level={state.level}
          piecesDone={state.pieces.filter((p) => p.done).length}
          onRestart={game.start}
        />
      )}
    </div>
  );
}
