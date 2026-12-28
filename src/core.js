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
  // Phone keyboards insert "smart" characters: curly quotes (dropped below with the other
  // punctuation), en/em dashes for "--", ellipses and non-breaking spaces. Dashes act as hyphens.
  const base = stripAccents(s).toLowerCase().replace(/\s/g, " ").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s*[&+]\s*/g, " and ");
  const tidy = (t) => t.replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  return [...new Set([tidy(base.replace(/[-\/]/g, "")), tidy(base.replace(/[-\/]/g, " "))])];
}

/**
 * British and American spellings read as the same word, so "colour" matches "color" and
 * "licence" matches "license", whichever the title uses. Only for comparing, never shown.
 * An unfinished "colou" works too, for suggestions as you type. (Same in every game.)
 */
const SPELLINGS = [
  [/(colo|favo|neighbo|hono|humo|rumo|labo|harbo|armo|savio|behavio|flavo|glamo|vapo|parlo|endeavo|odo|vigo|valo|splendo|savo|clamo|tumo)u(?=r|$)/g, "$1"],
  [/\b(theat|cent|fib|lit|(?:kilo|centi|milli)?met|somb|spect|calib|sab|lust)re(s?)\b/g, "$1er$2"],
  [/crystall?i[sz](?=e|i|a)/g, "crystaliz"],
  [/(apolog|real|organ|recogn|critic|equal|galvan|hypnot|mesmer|woman|civil|terror|vandal|normal|special|memor|fantas|idol|immortal|agon|sympath|harmon|modern|polar|pulver|demon|author|final|summar|emphas|monopol|victim|scandal|visual|global|legal|optim|minim|maxim|util|social|energ|colon|traumat|tantal|neutral|mobil|patron|revolution)is(?=e|i|a)/g, "$1iz"],
  [/(anal|paral|catal)ys(?=e|i)/g, "$1yz"],
  [/jewellery/g, "jewelry"],
  [/(travel|cancel|marvel|level|label|model|signal|rival|duel|fuel|jewel|tunnel|counsel|quarrel|total|shovel|channel|panel)l(?=ed|ing|er|or|ous)/g, "$1"],
  [/\b(lic|def|off|pret)ence/g, "$1ense"],
  [/\bpractis/g, "practic"], [/fulfill?/g, "fulfil"], [/skillful/g, "skilful"], [/judgement/g, "judgment"],
  [/\bgrey/g, "gray"], [/\bmum(s?)\b/g, "mom$1"], [/pyjama/g, "pajama"], [/\btyre/g, "tire"],
  [/\bcos(?=y|ie)/g, "coz"], [/\bcheque/g, "check"], [/\bkerb/g, "curb"], [/plough/g, "plow"],
  [/aluminium/g, "aluminum"], [/aeroplane/g, "airplane"], [/moustache/g, "mustache"],
  [/doughnut/g, "donut"], [/sulph/g, "sulf"], [/\bsceptic/g, "skeptic"], [/manoeuvre/g, "maneuver"],
  [/catalogue/g, "catalog"], [/\bprogramme(s?)\b/g, "program$1"], [/\baxe\b/g, "ax"], [/\bwhisky/g, "whiskey"],
];
export const oneSpelling = (s) => SPELLINGS.reduce((t, [from, to]) => t.replace(from, to), s.toLowerCase());

export function isCorrect(guess, film) {
  const guesses = answerForms(guess).filter(Boolean).map(oneSpelling);
  if (!guesses.length) return false;
  return [film.title, ...film.alts].some((t) => answerForms(t).some((a) => guesses.includes(oneSpelling(a))));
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

/**
 * Sequels numbered with Roman numerals ("Mission: Impossible III", "Frozen II") are kept out
 * of the game: "I" is a vowel, so the number vanishes and the clue looks like the first film.
 * Only numerals of two or more letters count; a lone "I", "V" or "X" is usually a word or
 * letter ("I, Robot", "V for Vendetta", "Project X"), so a film like "Fast X" is retired by hand.
 */
export function hasRomanNumeral(title) {
  return stripAccents(title).split(/[^a-z0-9]+/i).some((w) => /^(?=[ivx]{2,}$)x{0,3}(ix|iv|v?i{0,3})$/i.test(w));
}

/** Turn the raw film list into unique, playable film objects. */
export function preparePool(raw) {
  const seen = new Set();
  const pool = [];
  for (const f of raw) {
    const { title, year, alts = [], collection, tmdb, stars, poster, added = 1, retired = Infinity } = Array.isArray(f) ? { title: f[0], year: f[1], alts: f[2] } : f;
    const key = answerForms(title)[0];
    if (seen.has(key)) continue;
    seen.add(key);
    const masked = removeVowels(title);
    if (masked.length < MIN_CONSONANTS) continue;
    const series = [`t:${seriesName(title)}`];
    if (collection) series.push(`c:${collection}`);
    pool.push({ title, year, alts, masked, series, tmdb, stars, poster, added, retired });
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

/** Local calendar date as "YYYY-MM-DD". */
export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Each day's puzzle starts at 9pm the evening before, in the player's local time. */
export const RESET_HOUR = 21;

/** The date of the puzzle being played at a given moment: from 9pm onwards, it's tomorrow's. */
export function puzzleDateKey(now = new Date()) {
  if (now.getHours() < RESET_HOUR) return dateKey(now);
  return dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
}

/** Milliseconds until the next puzzle starts (the next local 9pm). */
export function msUntilNextPuzzle(now = new Date()) {
  let next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), RESET_HOUR);
  if (next <= now) next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, RESET_HOUR);
  return next - now;
}

/** Puzzle #1 was the launch day. */
const EPOCH = Date.UTC(2026, 10, 28);
const DAY_MS = 86400000;

/** Puzzle number for a "YYYY-MM-DD" date: 1 on launch day, increasing by one each day. */
export function dayNumber(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY_MS) + 1;
}

const yearOfPuzzle = (n) => new Date(EPOCH + (n - 1) * DAY_MS).getUTCFullYear();

/**
 * Special editions: on these dates the films are picked by hand instead of dealt, by TMDB
 * id in the order they're played. They count as used, so they rest like any other film
 * afterwards. Add one at least two days ahead, so nobody is already playing that day.
 */
export const SPECIALS = {
  "2026-12-25": {
    name: "Christmas",
    emoji: "🎄",
    theme: "christmas",
    badge: "Christmas Day special",
    films: [
      771,     // Home Alone
      8871,    // How the Grinch Stole Christmas
      508,     // Love Actually
      9479,    // The Nightmare Before Christmas
      331482,  // Little Women (2019): opens on Christmas morning
      5255,    // The Polar Express
      1005331, // Carry-On
      81188,   // Rise of the Guardians
      109445,  // Frozen
      671,     // Harry Potter and the Philosopher's Stone
    ],
  },
  // Opens at 9pm on New Year's Eve: films set at New Year, and films about time.
  "2027-01-01": {
    name: "New Year",
    emoji: "🎆",
    theme: "newyear",
    badge: "New Year's Eve special",
    films: [
      105,    // Back to the Future
      13,     // Forrest Gump (New Year's Eve with Lieutenant Dan)
      59436,  // Midnight in Paris
      110415, // Snowpiercer (New Year on the train)
      68721,  // Iron Man 3 (opens on New Year's Eve 1999)
      59967,  // Looper
      63,     // Twelve Monkeys
      440021, // Happy Death Day
      577922, // Tenet
      370172, // No Time to Die
    ],
  },
};

const dateOfDay = (n) => new Date(EPOCH + (n - 1) * DAY_MS).toISOString().slice(0, 10);

/** The special edition for a "YYYY-MM-DD" date, or null. */
export function specialFor(key) {
  return SPECIALS[key] ?? null;
}

/** New releases (this year or last) that haven't appeared yet get up to this many slots a day. */
export const DEBUTS_PER_DAY = 2;

/**
 * Deal puzzle n. Every puzzle is worked out in turn from puzzle #1, so the result only
 * depends on the films available up to that day. Films added later (with a future
 * "added" number) can't change puzzles that have already happened.
 *
 * - Up to DEBUTS_PER_DAY slots go to new releases that haven't been used yet, to keep it fresh.
 * - The rest go to the films that have gone longest without appearing (never-used first),
 *   so every film comes round before any repeats.
 * - No two films from the same series share a day.
 */
function dealDay(pool, n, lastUsed) {
  const special = SPECIALS[dateOfDay(n)];
  if (special) {
    const picked = special.films.map((id) => pool.find((f) => f.tmdb === id)).filter(Boolean);
    for (const f of picked) lastUsed.set(f, n);
    return picked;
  }
  const rand = mulberry32(0x5eed ^ Math.imul(n, 0x9e3779b1));
  const avail = [];
  for (const f of pool) if (f.added <= n && n < f.retired) avail.push({ f, r: rand(), u: lastUsed.get(f) ?? 0 });
  const picked = [];
  const series = new Set();
  const take = (f) => {
    if (picked.includes(f) || f.series.some((s) => series.has(s))) return;
    picked.push(f);
    f.series.forEach((s) => series.add(s));
  };

  const year = yearOfPuzzle(n);
  const debuts = avail.filter((x) => x.u === 0 && x.f.year >= year - 1).sort((a, b) => a.r - b.r);
  for (const x of debuts) { if (picked.length >= DEBUTS_PER_DAY) break; take(x.f); }

  // Only the films that have gone longest without appearing can be picked, so sort just those.
  const us = [...new Set(avail.map((x) => x.u))].sort((a, b) => a - b);
  for (const u of us) {
    if (picked.length >= FILMS_PER_DAY) break;
    const group = avail.filter((x) => x.u === u).sort((a, b) => a.r - b.r);
    for (const x of group) { if (picked.length >= FILMS_PER_DAY) break; take(x.f); }
  }

  for (const f of picked) lastUsed.set(f, n);
  return shuffled(picked, Math.floor(rand() * 2 ** 32));
}

const schedules = new WeakMap();

/** The films for puzzle number n (n >= 1). */
export function puzzle(pool, n) {
  let s = schedules.get(pool);
  if (!s) schedules.set(pool, (s = { days: [null], lastUsed: new Map() }));
  while (s.days.length <= n) s.days.push(dealDay(pool, s.days.length, s.lastUsed));
  return s.days[n];
}

/** The 10 films for a "YYYY-MM-DD" date. */
export function filmsForDay(pool, key) {
  return puzzle(pool, Math.max(1, dayNumber(key)));
}

/** Where a film's title links to on the results screen: its Letterboxd page (found via its TMDB id). */
export function filmUrl(film) {
  if (film.tmdb) return `https://letterboxd.com/tmdb/${film.tmdb}/`;
  return `https://letterboxd.com/search/films/${encodeURIComponent(film.title)}/`;
}

/** A film's poster at a given TMDB width (w92, w154, w185, w342…), or null if it has none. */
export function posterUrl(film, width = "w185") {
  return film.poster ? `https://image.tmdb.org/t/p/${width}${film.poster}` : null;
}

/** 83_400 ms -> "01:23.4" */
export function formatTime(ms) {
  const tenths = Math.floor(ms / 100);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${tenths % 10}`;
}

