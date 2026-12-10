// Keep src/films.js up to date from The Movie Database (TMDB).
//
// The list is made of two groups:
//   * all-time favourites: the most-voted films with >= 6,000 votes and a rating >= 6.5
//   * new releases: films from the last 2 years with >= 2,000 votes and a rating >= 6.5
//
// By default the script only ADDS films. Existing entries are never removed or reordered,
// because the daily puzzles are dealt from this list: changing it would change puzzles
// people may already have played. Each new film gets an "added" puzzle number (two days
// ahead, so no time zone is already playing that day) and can't appear before then.
//
//   TMDB_TOKEN=your_read_access_token node scripts/fetch-films.mjs [options]
//   (or TMDB_API_KEY=your_v3_api_key)
//
// Options:
//   --available-from N  puzzle number new films become available from (default: 2 days ahead)
//   --rebuild           start the list from scratch (changes every puzzle; only before launch)
//   --min-votes N       all-time threshold (default 6000)
//   --recent-votes N    new-release threshold (default 2000)
//   --min-rating N      rating threshold for both (default 6.5)
//
// Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1 (Node >= 22.21).
// Get a token or key at https://www.themoviedb.org/settings/api

import { writeFile } from "node:fs/promises";
import { FILMS as CURRENT } from "../src/films.js";
import { dayNumber, dateKey, hasRomanNumeral } from "../src/core.js";

const token = process.env.TMDB_TOKEN;
const apiKey = process.env.TMDB_API_KEY;
if (!token && !apiKey) {
  console.error("Set TMDB_TOKEN (API Read Access Token) or TMDB_API_KEY (v3 API key).");
  process.exit(1);
}
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? Number(process.argv[i + 1]) : def;
};
const REBUILD = process.argv.includes("--rebuild");
const MIN_VOTES = arg("min-votes", 6000);
const RECENT_VOTES = arg("recent-votes", 2000);
const MIN_RATING = arg("min-rating", 6.5);
const RECENT_YEARS = 2;
const MAX_ALL_TIME = 1500;
// The puzzle number in UTC, plus 2: no time zone is on that day yet.
const AVAILABLE_FROM = arg("available-from", dayNumber(new Date().toISOString().slice(0, 10)) + 2);

// Not suitable for a general-audience quiz, even though TMDB rates them highly.
const EXCLUDE = new Set(["365 Days", "365 Days: This Day", "The Next 365 Days", "Fifty Shades of Grey", "Fifty Shades Darker", "Fifty Shades Freed"]);
// Official titles too long to make a fair clue: use the name people know, and accept the full one too.
const SHORTEN = {
  "Birdman or (The Unexpected Virtue of Ignorance)": "Birdman",
  "Birds of Prey (and the Fantabulous Emancipation of One Harley Quinn)": "Birds of Prey",
  "Borat: Cultural Learnings of America for Make Benefit Glorious Nation of Kazakhstan": "Borat",
  "Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb": "Dr. Strangelove",
};

async function tmdb(path, params = {}) {
  const url = new URL(`https://api.themoviedb.org/3/${path}`);
  url.search = new URLSearchParams({ ...params, ...(apiKey && !token ? { api_key: apiKey } : {}) });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
    if (res.ok) return res.json();
    if (res.status === 429 && attempt < 5) { await new Promise((r) => setTimeout(r, 1000 * (attempt + 1))); continue; }
    throw new Error(`TMDB ${res.status} for ${path}: ${await res.text()}`);
  }
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

// Straighten curly quotes; then only allow plain Latin text (skips titles like "The Accountant²").
const tidyTitle = (s) => s.replace(/[“”]/g, "").replace(/[‘’]/g, "'").trim();
const latin = (s) => /^[\x20-\x7eÀ-ſ]+$/.test(s);
const keyOf = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const current = REBUILD ? [] : CURRENT;
const knownIds = new Set(current.map((f) => f.tmdb).filter(Boolean));
const knownTitles = new Set(current.map((f) => keyOf(f.title)));

async function discover(params, limit) {
  const found = [];
  for (let page = 1; found.length < limit && page <= 500; page++) {
    const q = { sort_by: "vote_count.desc", "vote_average.gte": MIN_RATING, include_adult: "false", page, ...params };
    const [gb, us] = await Promise.all([tmdb("discover/movie", { ...q, language: "en-GB" }), tmdb("discover/movie", { ...q, language: "en-US" })]);
    const usTitle = new Map(us.results.map((m) => [m.id, m.title]));
    for (const m of gb.results) found.push({ ...m, us_title: usTitle.get(m.id) });
    if (page >= gb.total_pages) break;
  }
  return found;
}

function toEntry(m) {
  const full = tidyTitle(m.title);
  const title = SHORTEN[full] ?? full;
  const alts = new Set();
  for (const t of [full, m.us_title, m.original_title].filter(Boolean).map(tidyTitle)) {
    if (t !== title && latin(t)) alts.add(t);
  }
  const e = { title, year: Number(m.release_date.slice(0, 4)) };
  if (alts.size) e.alts = [...alts];
  e.tmdb = m.id;
  return e;
}

const since = new Date();
since.setUTCFullYear(since.getUTCFullYear() - RECENT_YEARS);
const candidates = [
  ...(await discover({ "vote_count.gte": MIN_VOTES }, MAX_ALL_TIME)),
  ...(await discover({ "vote_count.gte": RECENT_VOTES, "primary_release_date.gte": since.toISOString().slice(0, 10) }, 500)),
];

const added = [];
for (const m of candidates) {
  if (!m.release_date || knownIds.has(m.id)) continue;
  const e = toEntry(m);
  if (!latin(e.title) || EXCLUDE.has(tidyTitle(m.title)) || knownTitles.has(keyOf(e.title))) continue;
  if (hasRomanNumeral(e.title)) continue; // "Frozen II" would show the same clue as "Frozen"
  knownIds.add(m.id);
  knownTitles.add(keyOf(e.title));
  if (!REBUILD) e.added = AVAILABLE_FROM;
  added.push(e);
}

// Each new film's collection (series), so sequels can be kept apart.
await mapLimit(added, 8, async (f) => {
  const d = await tmdb(`movie/${f.tmdb}`);
  if (d.belongs_to_collection) f.collection = d.belongs_to_collection.id;
});

// Refresh every film's rating (TMDB's average out of 10, stored out of 5 to match the
// star ratings people know from Letterboxd). Ratings don't affect which films are
// picked, so updating them never changes a puzzle.
const toStars = (avg) => Math.round(avg * 5) / 10;
const all = [...current, ...added];
let ratingChanges = 0;
await mapLimit(all, 8, async (f) => {
  const d = await tmdb(`movie/${f.tmdb}`, { language: "en-GB", include_image_language: "en,null" });
  // Poster image path (served from image.tmdb.org); refreshed in case TMDB changes it.
  if (d.poster_path && d.poster_path !== f.poster) { f.poster = d.poster_path; ratingChanges++; }
  if (!d.vote_count) return;
  const stars = toStars(d.vote_average);
  if (stars !== f.stars) { f.stars = stars; ratingChanges++; }
});

if (!added.length && !ratingChanges && !REBUILD) {
  console.log("No new films, rating or poster changes.");
  process.exit(0);
}

const ordered = (f) => {
  const { title, year, alts, collection, tmdb: id, stars, poster, added: a, retired, ...rest } = f;
  return { title, year, ...(alts?.length ? { alts } : {}), ...(collection ? { collection } : {}), tmdb: id, ...(stars != null ? { stars } : {}), ...(poster ? { poster } : {}), ...(a > 1 ? { added: a } : {}), ...(retired ? { retired } : {}), ...rest };
};
const output = all.map(ordered);
await writeFile(
  new URL("../src/films.js", import.meta.url),
  `// Generated by scripts/fetch-films.mjs from TMDB (themoviedb.org). Last updated ${dateKey()}.\n` +
    `// Append-only: the daily puzzles are dealt from this list, so never reorder or delete entries.\n` +
    `// To take a film out, give it "retired": <puzzle number> instead.\n` +
    `//   collection: TMDB series id (films in the same series never share a day)\n` +
    `//   stars:      TMDB rating out of 5 (refreshed weekly; doesn't affect puzzles)\n` +
    `//   poster:     TMDB poster image path, shown on the results screen\n` +
    `//   added:      first puzzle number the film can appear in (missing = from puzzle #1)\n` +
    `export const FILMS = [\n${output.map((f) => "  " + JSON.stringify(f) + ",").join("\n")}\n];\n`,
);
console.log(`${added.length} new film(s) added${REBUILD ? "" : `, available from puzzle #${AVAILABLE_FROM}`}; ${ratingChanges} rating/poster update(s); ${all.length} in total.`);
for (const f of added.slice(0, 30)) console.log(`  + ${f.title} (${f.year})`);
if (added.length > 30) console.log(`  … and ${added.length - 30} more`);
