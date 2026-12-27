import { Suspense, useEffect } from "react";
import { GAMES, SITE_NAME } from "./games";
import Landing from "./Landing";

// The path picks the game: /ordkobling, /ordbrikker, ... Anything else shows
// the front page. Vercel serves index.html for every path (see vercel.json).
export default function App() {
  const slug = window.location.pathname.replace(/^\/+|\/+$/g, "");
  const game = GAMES.find((g) => g.slug === slug);

  useEffect(() => {
    document.title = game ? game.title : SITE_NAME;
  }, [game]);

  if (!game) return <Landing />;

  const GameComponent = game.component;
  return (
    <>
      <a href="/" className="fixed top-3 left-4 z-40 text-xs text-[#888] py-1 pr-2">‹ Alle spill</a>
      <Suspense fallback={<div className="bg-ink min-h-screen" />}>
        <GameComponent />
      </Suspense>
    </>
  );
}
