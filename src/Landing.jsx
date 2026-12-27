import { GAMES, SITE_NAME } from "./games";

export default function Landing() {
  return (
    <div className="bg-ink min-h-[100dvh] flex flex-col items-center justify-center p-5 font-sans [-webkit-tap-highlight-color:transparent]">
      <div className="w-full max-w-[420px] bg-black rounded-2xl px-6 py-12 flex flex-col items-center">
        <div className="text-5xl mb-3">🧩</div>
        <h1 className="text-paper text-4xl font-extrabold mb-1">{SITE_NAME}</h1>
        <p className="text-sm text-white mb-6">Ny daglig oppgave</p>

        <div className="w-full max-w-[260px] flex flex-col gap-3">
          {GAMES.map((game) => (
            <a
              key={game.slug}
              href={`/${game.slug}`}
              className="bg-paper text-ink text-center rounded-full px-6 py-3 text-lg font-medium transition-transform active:scale-95"
            >
              Dagens {game.title}
            </a>
          ))}
        </div>

        <p className="text-[11px] text-[#777] max-w-[260px] leading-relaxed text-center mt-10">
          Ordboksdata er levert av Universitetet i Bergen og Språkrådet.
        </p>
      </div>
    </div>
  );
}
