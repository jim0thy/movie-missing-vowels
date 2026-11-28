import { test } from "node:test";
import assert from "node:assert/strict";
import { FILMS } from "../src/films.js";
import { removeVowels, isCorrect, preparePool, filmsForDay, formatTime, dayNumber } from "../src/core.js";

const film = (title, alts = []) => ({ title, alts });

test("removeVowels", () => {
  assert.equal(removeVowels("The Dark Knight"), "TH DRK KNGHT");
  assert.equal(removeVowels("A Quiet Place"), "QT PLC");
  assert.equal(removeVowels("Amélie"), "ML");
  assert.equal(removeVowels("Lilo & Stitch"), "LL & STTCH");
  assert.equal(removeVowels("2001: A Space Odyssey"), "2001: SPC DYSSY");
});

test("guess matching is lenient on case, punctuation, accents and &", () => {
  assert.ok(isCorrect("the dark knight", film("The Dark Knight")));
  assert.ok(isCorrect("spiderman into the spiderverse", film("Spider-Man: Into the Spider-Verse")));
  assert.ok(isCorrect("lilo and stitch", film("Lilo & Stitch")));
  assert.ok(isCorrect("Léon the professional", film("Leon: The Professional")));
  assert.ok(isCorrect("seven", film("Se7en", ["Seven"])));
  assert.ok(!isCorrect("dark knight", film("The Dark Knight")));
  assert.ok(!isCorrect("", film("The Dark Knight")));
});

test("pool is deduplicated and drops unguessably short titles", () => {
  const pool = preparePool(FILMS);
  const keys = pool.map((f) => f.title);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(!keys.includes("Up"));
  assert.ok(pool.length >= 300);
});

test("each day has 10 distinct films, stable, and no repeats within a cycle", () => {
  const pool = preparePool(FILMS);
  const a = filmsForDay(pool, "2026-11-28");
  assert.equal(a.length, 10);
  assert.deepEqual(a, filmsForDay(pool, "2026-11-28"));
  const perCycle = Math.floor(pool.length / 10);
  const seen = new Set();
  const start = new Date(2026, 0, 1);
  for (let i = 0; i < perCycle; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    for (const f of filmsForDay(pool, key)) {
      assert.ok(!seen.has(f.title), `${f.title} repeated on ${key}`);
      seen.add(f.title);
    }
  }
});

test("helpers", () => {
  assert.equal(formatTime(83_400), "1:23.4");
  assert.equal(dayNumber("2026-01-01"), 1);
  assert.equal(dayNumber("2026-11-28"), 332);
});
