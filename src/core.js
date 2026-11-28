// Pure game logic, shared by the browser app and the tests.

export const FILMS_PER_DAY = 10;
const VOWELS = /[aeiou]/gi;
const MIN_CONSONANTS = 3; // "Up" -> "P" is unguessable, so skip very short titles

/** Strip accents: "Léon" -> "Leon", "Amélie" -> "Amelie". */
export function stripAccents(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** "The Dark Knight" -> "THDRKKNGHT": consonants (and digits) only, no spaces or punctuation. */
export function removeVowels(title) {
  return stripAccents(title).replace(/[^a-z0-9]/gi, "").replace(VOWELS, "").toUpperCase();
}

/**
 * Canonical form for comparing answers. Spaces matter; punctuation doesn't.
 * "&"/"+" read as "and". Hyphens and slashes may be typed as nothing or as a space,
 * so "Spider-Man" matches "spiderman" and "spider man"; we return every allowed form.
 */
export function answerForms(s) {
  const base = stripAccents(s).toLowerCase().replace(/\s*[&+]\s*/g, " and ");
  const tidy = (t) => t.replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  return [...new Set([tidy(base.replace(/[-\/]/g, "")), tidy(base.replace(/[-\/]/g, " "))])];
}

export function isCorrect(guess, film) {
  const guesses = answerForms(guess).filter(Boolean);
  if (!guesses.length) return false;
  return [film.title, ...film.alts].some((t) => answerForms(t).some((a) => guesses.includes(a)));
}

/**
 * A rough series name taken from the title, as a backstop for series TMDB splits into
 * separate collections: "Spider-Man: No Way Home", "Toy Story 4", "Home Alone 2: Lost in
 * New York", "The Batman" -> "spiderman", "toystory", "homealone", "batman".
 */
export function seriesName(title) {
  return stripAccents(title)
    .toLowerCase()
    .replace(/^the\s+/, "")
    .split(":")[0]
    .replace(/\s+(part|chapter|vol\.?|volume)?\s*([0-9]+|[ivx]+)$/, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Turn the raw film list into unique, playable film objects. */
export function preparePool(raw) {
  const seen = new Set();
  const pool = [];
  for (const f of raw) {
    const { title, year, alts = [], collection } = Array.isArray(f) ? { title: f[0], year: f[1], alts: f[2] } : f;
    const key = answerForms(title)[0];
    if (seen.has(key)) continue;
    seen.add(key);
    const masked = removeVowels(title);
    if (masked.length < MIN_CONSONANTS) continue;
    const series = [`t:${seriesName(title)}`];
    if (collection) series.push(`c:${collection}`);
    pool.push({ title, year, alts, masked, series });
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
 * Deal one cycle's shuffled pool into days of 10. A film from a series already in that
 * day (a sequel, prequel or reboot) waits for the next day that has no film from its series.
 */
function dealCycle(order, days) {
  const remaining = order.slice();
  const out = [];
  for (let d = 0; d < days; d++) {
    const day = [];
    const used = new Set();
    for (let i = 0; i < remaining.length && day.length < FILMS_PER_DAY; i++) {
      const f = remaining[i];
      if (f.series.some((s) => used.has(s))) continue;
      f.series.forEach((s) => used.add(s));
      day.push(f);
      remaining.splice(i--, 1);
    }
    // Only possible at the very end of a cycle: top up with whatever is left.
    while (day.length < FILMS_PER_DAY && remaining.length) day.push(remaining.shift());
    out.push(day);
  }
  return out;
}

const cycleCache = new WeakMap();

/**
 * The 10 films for a given date. The pool is shuffled once per "cycle" and dealt out
 * 10 a day, so no film repeats until the whole pool has been used, and no day has
 * two films from the same series.
 */
export function filmsForDay(pool, key) {
  const perCycle = Math.floor(pool.length / FILMS_PER_DAY);
  const n = dayNumber(key) - 1;
  const cycle = Math.floor(n / perCycle);
  const slot = ((n % perCycle) + perCycle) % perCycle;
  if (!cycleCache.has(pool)) cycleCache.set(pool, new Map());
  const cache = cycleCache.get(pool);
  if (!cache.has(cycle)) cache.set(cycle, dealCycle(shuffled(pool, 0x5eed + cycle * 7919), perCycle));
  return cache.get(cycle)[slot];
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
