import { test } from "node:test";
import assert from "node:assert/strict";
import { FILMS } from "../src/films.js";
import { removeVowels, isCorrect, preparePool, filmsForDay, formatTime, dayNumber, seriesName, dateKey } from "../src/core.js";

const film = (title, alts = []) => ({ title, alts });

test("removeVowels gives one continuous consonant string", () => {
  assert.equal(removeVowels("The Dark Knight"), "THDRKKNGHT");
  assert.equal(removeVowels("A Quiet Place"), "QTPLC");
  assert.equal(removeVowels("Lilo & Stitch"), "LLSTTCH");
  assert.equal(removeVowels("2001: A Space Odyssey"), "2001SPCDYSSY");
  assert.equal(removeVowels("Léon: The Professional"), "LNTHPRFSSNL");
});

test("answers: spaces count, punctuation, case and accents don't", () => {
  assert.ok(isCorrect("the dark knight", film("The Dark Knight")));
  assert.ok(isCorrect("  The  Dark Knight ", film("The Dark Knight")));
  assert.ok(!isCorrect("thedarkknight", film("The Dark Knight")));
  assert.ok(!isCorrect("the darkknight", film("The Dark Knight")));
  assert.ok(isCorrect("schindlers list", film("Schindler's List")));
  assert.ok(isCorrect("Schindler's List", film("Schindler's List")));
  assert.ok(isCorrect("2001 a space odyssey", film("2001: A Space Odyssey")));
  assert.ok(isCorrect("the good the bad and the ugly", film("The Good, the Bad and the Ugly")));
  assert.ok(isCorrect("spiderman into the spiderverse", film("Spider-Man: Into the Spider-Verse")));
  assert.ok(isCorrect("spider man into the spider verse", film("Spider-Man: Into the Spider-Verse")));
  assert.ok(isCorrect("Spider-Man: Into the Spider-Verse", film("Spider-Man: Into the Spider-Verse")));
  assert.ok(isCorrect("lilo and stitch", film("Lilo & Stitch")));
  assert.ok(isCorrect("lilo & stitch", film("Lilo & Stitch")));
  assert.ok(isCorrect("Léon the professional", film("Leon: The Professional")));
  assert.ok(isCorrect("et the extraterrestrial", film("E.T. the Extra-Terrestrial")));
  assert.ok(isCorrect("seven", film("Se7en", ["Seven"])));
  assert.ok(!isCorrect("dark knight", film("The Dark Knight")));
  assert.ok(!isCorrect("", film("The Dark Knight")));
  assert.ok(!isCorrect("...", film("The Dark Knight")));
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

test("series names catch sequels TMDB files separately", () => {
  assert.equal(seriesName("Spider-Man"), seriesName("Spider-Man: No Way Home"));
  assert.equal(seriesName("Home Alone"), seriesName("Home Alone 2: Lost in New York"));
  assert.equal(seriesName("Batman"), seriesName("The Batman"));
  assert.equal(seriesName("The Godfather"), seriesName("The Godfather Part II"));
  assert.equal(seriesName("Kill Bill: Vol. 1"), seriesName("Kill Bill: Vol. 2"));
  assert.equal(seriesName("Frozen"), seriesName("Frozen II"));
  assert.notEqual(seriesName("Rush"), seriesName("Rush Hour"));
});

test("no day has two films from the same series", () => {
  const pool = preparePool(FILMS);
  for (let i = 0; i < 400; i++) {
    const key = dateKey(new Date(2026, 0, 1 + i));
    const used = new Set();
    for (const f of filmsForDay(pool, key)) {
      for (const s of f.series) {
        assert.ok(!used.has(s), `${key}: two films from series ${s}`);
        used.add(s);
      }
    }
  }
  const dieHard = pool.filter((f) => /^Die Hard/.test(f.title));
  assert.ok(dieHard.length >= 2 && new Set(dieHard.map((f) => f.series.find((s) => s.startsWith("c:")))).size === 1);
});

test("helpers", () => {
  assert.equal(formatTime(83_400), "1:23.4");
  assert.equal(dayNumber("2026-01-01"), 1);
  assert.equal(dayNumber("2026-11-28"), 332);
});
