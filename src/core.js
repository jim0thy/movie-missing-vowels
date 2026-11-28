// Pure game logic, shared by the browser app and the tests.

export const FILMS_PER_DAY = 10;
const VOWELS = /[aeiou]/gi;
const MIN_CONSONANTS = 3; // "Up" -> "P" is unguessable, so skip very short titles

/** Strip accents: "Léon" -> "Leon", "Amélie" -> "Amelie". */
export function stripAccents(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** "The Dark Knight" -> "TH DRK KNGHT". Words that vanish entirely ("A", "I") are dropped. */
export function removeVowels(title) {
  return stripAccents(title)
    .split(/\s+/)
    .map((w) => w.replace(VOWELS, ""))
    .filter((w) => /[a-z0-9&+]/i.test(w))
    .join(" ")
    .toUpperCase();
}

/** Canonical form for comparing guesses: lowercase letters and digits only, "&"/"+" read as "and". */
export function normalize(s) {
  return stripAccents(s)
    .toLowerCase()
    .replace(/[&+]/g, " and ")
    .replace(/[^a-z0-9]/g, "");
}

export function isCorrect(guess, film) {
  const g = normalize(guess);
  if (!g) return false;
  return [film.title, ...film.alts].some((t) => normalize(t) === g);
}

/** Turn the raw [title, year, alts?] list into unique, playable film objects. */
export function preparePool(raw) {
  const seen = new Set();
  const pool = [];
  for (const [title, year, alts = []] of raw) {
    const key = normalize(title);
    if (seen.has(key)) continue;
    seen.add(key);
    const consonants = removeVowels(title).replace(/[^A-Z0-9]/g, "").length;
    if (consonants < MIN_CONSONANTS) continue;
    pool.push({ title, year, alts, masked: removeVowels(title) });
  }
  return pool;
}

// Small seeded PRNG (mulberry32) so every player gets the same films on the same day.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(arr, seed) {
  const rand = mulberry32(seed);
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Local calendar date as "YYYY-MM-DD" (the puzzle flips at the player's local midnight). */
export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const EPOCH = Date.UTC(2026, 0, 1);

/** Puzzle number: 1 on 2026-01-01, increasing by one each day. */
export function dayNumber(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000) + 1;
}

/**
 * The 10 films for a given date. The pool is shuffled once per "cycle" and dealt out
 * 10 a day, so no film repeats until the whole pool has been used.
 */
export function filmsForDay(pool, key) {
  const perCycle = Math.floor(pool.length / FILMS_PER_DAY);
  const n = dayNumber(key) - 1;
  const cycle = Math.floor(n / perCycle);
  const slot = ((n % perCycle) + perCycle) % perCycle;
  const order = shuffled(pool, 0x5eed + cycle * 7919);
  return order.slice(slot * FILMS_PER_DAY, slot * FILMS_PER_DAY + FILMS_PER_DAY);
}

/** 83_400 ms -> "1:23.4" */
export function formatTime(ms) {
  const tenths = Math.floor(ms / 100);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, "0")}.${tenths % 10}`;
}

/** Milliseconds until the next local midnight. */
export function msUntilMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next - now;
}
