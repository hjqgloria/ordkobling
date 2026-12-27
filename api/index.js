import { Hono } from "hono";
import redis from "../lib/redis.js";
import { checkWord } from "../lib/dictionary.js";

const api = new Hono();

// Each game keeps its own top lists, picked with ?game=. Ordkobling is the
// default, so its existing keys and older clients keep working.
// Brixord was first released as Ordbrikker; its top lists keep the old key
// prefix so earlier scores stay.
const GAMES = { ordkobling: "ordkobling", brixord: "ordbrikker" };
const DAILY_TTL = 60 * 60 * 48; // 48h
const TOP_N = 10;

function osloDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Oslo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function keysFor(c) {
  const game = c.req.query("game") || "ordkobling";
  const prefix = Object.hasOwn(GAMES, game) ? GAMES[game] : null;
  if (!prefix) return null;
  return { allTime: `${prefix}:leaderboard`, daily: `${prefix}:daily:${osloDateKey()}` };
}

const PROFANITY = [
  'fuck', 'shit', 'bitch', 'asshole', 'damn', 'bollocks', 'arse', 'crap'
];

function containsProfanity(s) {
  if (!s) return false;
  const lower = s.toLowerCase();
  return PROFANITY.some(w => lower.includes(w));
}

async function topScores(key) {
  let result;
  if (typeof redis.zrange === 'function') {
    result = await redis.zrange(key, 0, TOP_N - 1, { rev: true, withScores: true });
  } else {
    result = await redis.sendCommand(["ZREVRANGE", key, "0", String(TOP_N - 1), "WITHSCORES"]);
  }
  const out = [];
  for (let i = 0; i < (result || []).length; i += 2) {
    out.push({ name: result[i], score: Number(result[i + 1]) || 0 });
  }
  return out;
}

async function addHighScore(key, score, member) {
  if (typeof redis.zadd === 'function') {
    await redis.zadd(key, { gt: true }, { score, member });
  } else {
    await redis.sendCommand(["ZADD", key, "GT", score.toString(), member]);
  }
}

async function expire(key, seconds) {
  if (typeof redis.expire === 'function') {
    await redis.expire(key, seconds);
  } else {
    await redis.sendCommand(["EXPIRE", key, String(seconds)]);
  }
}

// Validation endpoint handler. Delegates to the circuit breaker in
// lib/dictionary.js so an upstream outage fails fast instead of running
// the full retry cycle on every lookup.
api.get("/validate", async (c) => {
  const word = c.req.query("word")?.toLowerCase().trim();

  if (!word || word.length < 2 || word.length > 20 || !/^[a-zæøå]+$/i.test(word)) {
    return c.json({ valid: false });
  }

  const result = await checkWord(word);
  if (result.status === 'ok') {
    return c.json({ valid: result.valid });
  }

  // Dictionary is unavailable - do NOT report the word as invalid.
  console.error('Dictionary unavailable (circuitOpen: %s)', result.circuitOpen);
  return c.json({ valid: false, error: 'dictionary_unavailable', retryAfter: result.retryAfter }, 503);
});

// Leaderboard GET handler
api.get("/leaderboard", async (c) => {
  try {
    const keys = keysFor(c);
    if (!keys) return c.json({ error: "Unknown game" }, 400);
    const date = osloDateKey();
    const [daily, allTime] = await Promise.all([
      topScores(keys.daily),
      topScores(keys.allTime),
    ]);
    return c.json({ date, daily, allTime });
  } catch (error) {
    console.error("Leaderboard GET error", error);
    return c.json({ error: "Failed to load leaderboard" }, 500);
  }
});

// Leaderboard POST handler
api.post("/leaderboard", async (c) => {
  try {
    const keys = keysFor(c);
    if (!keys) return c.json({ error: "Unknown game" }, 400);
    const body = await c.req.json();

    let rawName = String(body.name || "").trim();
    const score = Number(body.score);

    if (!Number.isFinite(score) || score <= 0 || score > 1000000) {
      return c.json({ error: "Invalid score" }, 400);
    }

    const clientIp = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown';
    const ip = clientIp.split(',')[0].trim();
    const rateKey = `rate:${ip}`;
    try {
      let count;
      if (typeof redis.incr === 'function') {
        count = await redis.incr(rateKey);
        if (count === 1) await expire(rateKey, 60);
      } else {
        count = await redis.sendCommand(['INCR', rateKey]);
        if (count === 1) await redis.sendCommand(['EXPIRE', rateKey, '60']);
      }
      if (count > 10) {
        return c.json({ error: 'Rate limit exceeded' }, 429);
      }
    } catch (e) {
      console.warn('Rate limiter failed', e);
    }

    try {
      rawName = rawName.normalize('NFKC');
    } catch (e) {}

    let name = rawName.replace(/\s+/g, ' ').replace(/[\p{C}]/gu, '').trim();
    name = name.replace(/[^\p{L}\p{N}\-_. ]+/gu, '');
    name = name.replace(/\s{2,}/g, ' ');
    if (!name) return c.json({ error: 'Invalid name' }, 400);
    name = name.slice(0, 32);

    if (name.length === 0) return c.json({ error: 'Invalid name' }, 400);

    if (containsProfanity(name)) {
      return c.json({ error: "Name contains restricted content" }, 400);
    }

    const lookupName = name.toLowerCase();
    await addHighScore(keys.daily, score, lookupName);
    await expire(keys.daily, DAILY_TTL);
    await addHighScore(keys.allTime, score, lookupName);

    return c.json({ ok: true, name });
  } catch (error) {
    console.error("Leaderboard POST error", error);
    return c.json({ error: "Failed to submit score" }, 500);
  }
});

import { handle } from "hono/vercel";

// Create main app supporting both /api prefix and root paths
const app = new Hono();
app.route("/api", api);
app.route("/", api);

export const handler = handle(app);
export default app;
