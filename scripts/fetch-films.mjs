// Rebuild src/films.js from The Movie Database (TMDB).
// Takes the most-voted films (the ones most people have actually seen) and keeps
// those that are also well rated. Each film records its TMDB collection (e.g. the
// "Die Hard Collection") so the game can keep sequels out of the same day.
//
//   TMDB_TOKEN=your_read_access_token node scripts/fetch-films.mjs [--count 1000] [--min-votes 6000] [--min-rating 6.5]
//   (or TMDB_API_KEY=your_v3_api_key)
//
//   --keep-list   Don't change which films are in the list or their order (that would
//                 change every upcoming day's puzzle); just refresh each film's
//                 TMDB id, collection and alternative titles.
//
// Get a token or key at https://www.themoviedb.org/settings/api
// Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1 (Node >= 22.21).
//
// Titles are fetched in both British and American English; when they differ, the
// other one is accepted as an alternative answer. Hand-written alternatives already
// in src/films.js (e.g. "Seven" for "Se7en") are kept.

import { writeFile } from "node:fs/promises";
import { FILMS as CURRENT } from "../src/films.js";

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
const KEEP_LIST = process.argv.includes("--keep-list");
const COUNT = arg("count", 1000);
const MIN_VOTES = arg("min-votes", 6000);
const MIN_RATING = arg("min-rating", 6.5);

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

// Run fn over items with limited concurrency.
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

const ascii = (s) => /^[\x20-\x7eÀ-ſ]+$/.test(s);
const keyOf = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
// Accept both the current object format and the older [title, year, alts] arrays.
const read = (f) => (Array.isArray(f) ? { title: f[0], year: f[1], alts: f[2] ?? [] } : { alts: [], ...f });
const current = CURRENT.map(read);
const currentAlts = new Map(current.map((f) => [keyOf(f.title), f.alts]));

// 1. Candidate films from TMDB's discover endpoint, in British and American English.
async function discoverAll(minVotes, minRating, limit) {
  const found = [];
  const seen = new Set();
  for (let page = 1; found.length < limit && page <= 500; page++) {
    const q = { sort_by: "vote_count.desc", "vote_count.gte": minVotes, "vote_average.gte": minRating, include_adult: "false", page };
    const [gb, us] = await Promise.all([tmdb("discover/movie", { ...q, language: "en-GB" }), tmdb("discover/movie", { ...q, language: "en-US" })]);
    if (!gb.results.length) break;
    const usTitle = new Map(us.results.map((m) => [m.id, m.title]));
    for (const m of gb.results) {
      if (seen.has(m.id) || !m.release_date || !ascii(m.title) || EXCLUDE.has(m.title)) continue;
      seen.add(m.id);
      found.push({ ...m, us_title: usTitle.get(m.id) });
      if (found.length >= limit) break;
    }
    if (page >= gb.total_pages) break;
  }
  return found;
}

function toEntry(m) {
  const title = SHORTEN[m.title] ?? m.title;
  const alts = new Set(currentAlts.get(keyOf(title)) ?? []);
  for (const t of [m.title, m.us_title, m.original_title]) {
    if (t && t !== title && ascii(t)) alts.add(t);
  }
  return { title, year: Number(m.release_date.slice(0, 4)), alts: [...alts], tmdb: m.id };
}

let films;
if (KEEP_LIST) {
  // Match each existing film to its TMDB record (by id if known, else title + year),
  // keeping its title, year and position.
  const pool = await discoverAll(Math.floor(MIN_VOTES / 2), MIN_RATING - 1, 3000);
  const byKey = new Map(pool.map((m) => [`${keyOf(SHORTEN[m.title] ?? m.title)}|${m.release_date.slice(0, 4)}`, m]));
  const byId = new Map(pool.map((m) => [m.id, m]));
  films = await mapLimit(current, 8, async (f) => {
    let m = (f.tmdb && byId.get(f.tmdb)) || byKey.get(`${keyOf(f.title)}|${f.year}`);
    if (!m) {
      const r = await tmdb("search/movie", { query: f.title, year: f.year, language: "en-GB" });
      m = r.results[0];
      if (!m) throw new Error(`Couldn't find "${f.title}" (${f.year}) on TMDB`);
    }
    const alts = new Set([...f.alts, ...toEntry(m).alts].filter((a) => a !== f.title));
    return { title: f.title, year: f.year, alts: [...alts], tmdb: m.id };
  });
} else {
  films = (await discoverAll(MIN_VOTES, MIN_RATING, COUNT)).map(toEntry);
}

// 2. Look up each film's collection (series), so sequels can be kept apart.
await mapLimit(films, 8, async (f) => {
  const d = await tmdb(`movie/${f.tmdb}`);
  if (d.belongs_to_collection) f.collection = d.belongs_to_collection.id;
});

const line = (f) => {
  const o = { title: f.title, year: f.year };
  if (f.alts.length) o.alts = f.alts;
  if (f.collection) o.collection = f.collection;
  o.tmdb = f.tmdb;
  return "  " + JSON.stringify(o) + ",";
};
await writeFile(
  new URL("../src/films.js", import.meta.url),
  `// Generated by scripts/fetch-films.mjs from TMDB (themoviedb.org) on ${new Date().toISOString().slice(0, 10)}.\n` +
    `// The ${films.length} most-voted films with >= ${MIN_VOTES} votes and a rating of >= ${MIN_RATING}.\n` +
    `// "collection" is TMDB's series id (e.g. the Die Hard films); films in the same series never share a day.\n` +
    `export const FILMS = [\n${films.map(line).join("\n")}\n];\n`,
);
console.log(`Wrote ${films.length} films to src/films.js (${films.filter((f) => f.collection).length} in a series)`);
