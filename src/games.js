import { lazy } from "react";

export const SITE_NAME = "Spillpausen";

// Every game on the site. To add one: put it in its own folder under games/,
// add an entry here, and (if it has a top list) its slug to GAMES in the
// leaderboard API. Each game is loaded only when its page is opened.
export const GAMES = [
  {
    slug: "ordkobling",
    title: "Ordkobling",
    component: lazy(() => import("../components/WordGame")),
  },
  {
    slug: "ordbrikker",
    title: "Ordbrikker",
    component: lazy(() => import("../games/ordbrikker/Game")),
  },
];
