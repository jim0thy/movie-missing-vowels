import { test } from "node:test";
import assert from "node:assert/strict";
import { FILMS } from "../src/films.js";
import { removeVowels, isCorrect, preparePool, filmsForDay, puzzle, formatTime, dayNumber, seriesName, dateKey, filmUrl, puzzleDateKey, msUntilNextPuzzle } from "../src/core.js";

const film = (title, alts = []) => ({ title, alts });

test("removeVowels gives one continuous consonant string", () => {
  assert.equal(removeVowels("The Dark Knight"), "THDRKKNGHT");
  assert.equal(removeVowels("A Quiet Place"), "QTPLC");
  assert.equal(removeVowels("Lilo & Stitch"), "LLSTTCH");
  assert.equal(removeVowels("2001: A Space Odyssey"), "2001SPCDYSSY");
  assert.equal(removeVowels("Léon: The Professional"), "LNTHPRFSSNL");
});

test("Roman numerals stay in the clue, so a sequel never looks like the first film", () => {
  assert.equal(removeVowels("Mission: Impossible III"), "MSSNMPSSBLIII");
  assert.equal(removeVowels("Frozen II"), "FRZNII");
  assert.equal(removeVowels("Star Wars: Episode III - Revenge of the Sith"), "STRWRSPSDIIIRVNGFTHSTH");
  assert.equal(removeVowels("Rocky IV"), "RCKYIV");
  // "I" on its own is the word, not a number.
  assert.equal(removeVowels("I, Robot"), "RBT");
  assert.equal(removeVowels("A.I. Artificial Intelligence"), "RTFCLNTLLGNC");
  // No two films in the list share a clue because of a sequel number.
  const byClue = new Map();
  for (const f of preparePool(FILMS)) byClue.set(f.masked, [...(byClue.get(f.masked) ?? []), f]);
  for (const films of byClue.values()) {
    if (films.length < 2) continue;
    assert.ok(new Set(films.map((f) => f.series.find((s) => s.startsWith("t:")))).size === films.length,
      `same clue for films in one series: ${films.map((f) => f.title).join(", ")}`);
  }
});

test("a Roman numeral can be typed as a number", () => {
  const mi3 = film("Mission: Impossible III");
  assert.ok(isCorrect("mission impossible iii", mi3));
  assert.ok(isCorrect("Mission: Impossible 3", mi3));
  assert.ok(!isCorrect("mission impossible", mi3));
  assert.ok(!isCorrect("mission impossible 2", mi3));
  assert.ok(isCorrect("the godfather part 2", film("The Godfather Part II")));
  assert.ok(!isCorrect("1 robot", film("I, Robot")));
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

test("each day has 10 distinct films, the same for everyone, with no repeats until the list runs out", () => {
  const pool = preparePool(FILMS);
  const a = filmsForDay(pool, "2026-11-28");
  assert.equal(a.length, 10);
  assert.deepEqual(a.map((f) => f.title), filmsForDay(preparePool(FILMS), "2026-11-28").map((f) => f.title));
  const seen = new Set();
  const days = Math.floor(pool.length / 10) - 5;
  for (let n = 1; n <= days; n++) {
    const day = puzzle(pool, n);
    assert.equal(new Set(day).size, 10);
    for (const f of day) {
      assert.ok(!seen.has(f.title), `${f.title} repeated on puzzle ${n}`);
      seen.add(f.title);
    }
  }
});

test("adding films later never changes earlier puzzles", () => {
  const before = preparePool(FILMS);
  const extra = [
    { title: "Totally New Blockbuster", year: 2026, added: 40 },
    { title: "Another Fresh Release", year: 2026, added: 40 },
  ];
  const after = preparePool([...FILMS, ...extra]);
  for (let n = 1; n < 40; n++) {
    assert.deepEqual(puzzle(after, n).map((f) => f.title), puzzle(before, n).map((f) => f.title), `puzzle ${n} changed`);
  }
  // New releases debut within a day or two of being added.
  const debut = (t) => [40, 41, 42].find((n) => puzzle(after, n).some((f) => f.title === t));
  assert.ok(debut("Totally New Blockbuster"));
  assert.ok(debut("Another Fresh Release"));
});

test("retired films stop appearing", () => {
  const pool = preparePool(FILMS.map((f, i) => (i < 400 ? { ...f, retired: 5 } : f)));
  for (let n = 5; n < 20; n++) {
    for (const f of puzzle(pool, n)) assert.ok(f.retired > n);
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
    const key = dateKey(new Date(2026, 10, 28 + i));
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
  assert.equal(formatTime(83_400), "01:23.4");
  assert.equal(formatTime(0), "00:00.0");
  assert.equal(formatTime(5_000), "00:05.0");
  assert.equal(formatTime(754_300), "12:34.3");
  assert.equal(dayNumber("2026-11-28"), 1);
  assert.equal(dayNumber("2026-11-29"), 2);
  assert.equal(dayNumber("2027-11-28"), 366);
});

test("every film links to its Letterboxd page", () => {
  for (const f of preparePool(FILMS)) assert.match(filmUrl(f), /^https:\/\/letterboxd\.com\/tmdb\/\d+\/$/, f.title);
});

test("the release version matches the site's files (run `npm run stamp` if this fails)", async () => {
  const { computeVersion, currentVersion } = await import("../scripts/stamp.mjs");
  const expected = await computeVersion();
  const cur = await currentVersion();
  assert.equal(cur.html, expected, "index.html is out of date: run `npm run stamp`");
  assert.equal(cur.js, expected, "src/version.js is out of date: run `npm run stamp`");
});

test("every film has a TMDB star rating out of 5", () => {
  for (const f of preparePool(FILMS)) {
    assert.equal(typeof f.stars, "number", f.title);
    assert.ok(f.stars > 0 && f.stars <= 5, `${f.title}: ${f.stars}`);
  }
});

test("every film has a poster", () => {
  for (const f of preparePool(FILMS)) assert.match(f.poster ?? "", /^\/\w+\.(jpg|png)$/, f.title);
});

test("a new puzzle starts at 9pm local time", () => {
  assert.equal(puzzleDateKey(new Date(2026, 11, 1, 20, 59, 59)), "2026-12-01");
  assert.equal(puzzleDateKey(new Date(2026, 11, 1, 21, 0, 0)), "2026-12-02");
  assert.equal(puzzleDateKey(new Date(2026, 11, 31, 22, 0)), "2027-01-01");
  assert.equal(puzzleDateKey(new Date(2026, 11, 2, 0, 30)), "2026-12-02");
  assert.equal(msUntilNextPuzzle(new Date(2026, 11, 1, 20, 0)), 3600_000);
  assert.equal(msUntilNextPuzzle(new Date(2026, 11, 1, 21, 0)), 24 * 3600_000);
});
