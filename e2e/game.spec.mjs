// Plays the game the way a player does, with the films really dealt for the day.
import { test, expect, open, share, expectFits } from "./helpers.mjs";
import { FILMS } from "../src/films.js";
import { preparePool, filmsForDay, dayNumber, SPECIALS } from "../src/core.js";

const DAY = "2026-12-28";
const NOON = `${DAY}T12:00:00Z`;
const films = filmsForDay(preparePool(FILMS), DAY);
const label = `#${dayNumber(DAY)}`;

const start = (page) => page.locator("#start-btn").click();
const onFilm = (page, n) => expect(page.locator("#progress")).toHaveText(`Film ${n} of 10`);
const guess = async (page, text) => {
  await page.locator("#guess-input").fill(text);
  await page.getByRole("button", { name: "Guess" }).click();
};
const skipFrom = async (page, first) => {
  for (let n = first; n <= 10; n++) {
    await onFilm(page, n);
    await page.getByRole("button", { name: "Skip" }).click();
  }
};

test("a perfect game: ten right answers, then the score, the films and the share text", async ({ page }) => {
  await open(page, NOON);
  await expect(page.locator("#puzzle-label")).toHaveText(label);
  await expect(page.locator(".intro-title")).toHaveText("Ten films with the vowels taken out.");
  await start(page);
  for (const [i, film] of films.entries()) {
    await onFilm(page, i + 1);
    await expect(page.locator("#masked-title")).toHaveText(film.masked);
    await expectFits(page);
    await guess(page, film.title);
    await expect(page.locator("#feedback")).toHaveText(`Correct: ${film.title}`);
  }
  await expect(page.locator("#score")).toHaveText("10");
  await expect(page.locator("#result-list .title")).toHaveText(films.map((f) => f.title));
  await expect(page.locator("#result-list .title").first()).toHaveAttribute("href", `https://letterboxd.com/tmdb/${films[0].tmdb}/`);
  await expect(page.locator("#result-list .poster img")).toHaveCount(films.filter((f) => f.poster).length);
  await expect(page.locator("#countdown")).toHaveText(/^(9h 0m|8h 59m)$/);
  await expectFits(page);
  const text = await share(page);
  expect(text).toMatch(new RegExp(`^MSSNG MV VWLS ${label} 10/10\n⏱ \\d\\d:\\d\\d\\.\\d\n🟩{5}\n🟩{5}\nhttp`, "u"));
  expect(text).toMatch(/\/movie-missing-vowels\/$/);
});

test("a wrong answer keeps the film; a skip gives the answer and moves on", async ({ page }) => {
  await open(page, NOON);
  await start(page);
  await guess(page, "Not This Film");
  await expect(page.locator("#feedback")).toHaveText("Not that one. Try again, or skip it.");
  await onFilm(page, 1);
  await guess(page, films[0].title.toLowerCase()); // capitals don't matter
  await onFilm(page, 2);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.locator("#feedback")).toHaveText(`Skipped. It was ${films[1].title}`);
  await skipFrom(page, 3);
  await expect(page.locator("#score")).toHaveText("1");
  await expect(page.locator("#result-list > li").nth(1)).toHaveClass("skipped");
  expect((await share(page)).split("\n").slice(2, 4)).toEqual(["🟩⬜⬜⬜⬜", "⬜⬜⬜⬜⬜"]);
});

test("an empty guess does nothing", async ({ page }) => {
  await open(page, NOON);
  await start(page);
  await guess(page, "   ");
  await expect(page.locator("#feedback")).toHaveText("");
  await onFilm(page, 1);
});

test("a refresh carries on from the same film with the clock still running", async ({ page }) => {
  await open(page, NOON);
  await start(page);
  await page.getByRole("button", { name: "Skip" }).click();
  await onFilm(page, 2);
  await page.clock.fastForward(30_000);
  await page.reload();
  await onFilm(page, 2);
  await expect(page.locator("#masked-title")).toHaveText(films[1].masked);
  await expect(page.locator("#film-timer")).toHaveText(/^00:3\d\.\d$/);
  await skipFrom(page, 2);
  await page.reload(); // finished games stay finished
  await expect(page.locator("#score")).toHaveText("0");
  await expect(page.locator("#avg-time")).toHaveText("None");
});

test("at 9pm a finished game gives way to the next puzzle", async ({ page }) => {
  await open(page, `${DAY}T20:58:00Z`);
  await start(page);
  await skipFrom(page, 1);
  await expect(page.locator("#countdown")).toHaveText(/^1m \d+s$/);
  await page.clock.fastForward(3 * 60_000);
  await expect(page.locator("#puzzle-label")).toHaveText(`#${dayNumber(DAY) + 1}`);
  await expect(page.locator("#start-btn")).toBeVisible();
});

test("a game in progress at 9pm can be finished", async ({ page }) => {
  await open(page, `${DAY}T20:58:00Z`);
  await start(page);
  await page.clock.fastForward(3 * 60_000);
  await expect(page.locator("#puzzle-label")).toHaveText(label);
  await skipFrom(page, 1);
  await expect(page.locator("#score")).toHaveText("0");
});

for (const [date, special] of Object.entries(SPECIALS)) {
  test(`the ${special.name} special has its own intro and films`, async ({ page }) => {
    await open(page, `${date}T12:00:00Z`);
    await expect(page.locator("#puzzle-label")).toHaveText(`${special.emoji} #${dayNumber(date)}`);
    await expect(page.locator(".intro-title")).toHaveText(`Ten ${special.name} films with the vowels taken out.`);
    await expect(page.locator("html")).toHaveClass(new RegExp(`festive-${special.theme}`));
    await expectFits(page);
    await page.locator("#start-btn").click();
    await expect(page.locator("#masked-title")).toHaveText(filmsForDay(preparePool(FILMS), date)[0].masked);
  });
}

test("there are no decorations on an ordinary day", async ({ page }) => {
  await open(page, NOON);
  await expect(page.locator("#start-btn")).toBeVisible();
  await expect(page.locator("html")).not.toHaveClass(/festive/);
});

test("either spelling is right, and a game saved under the American spelling carries on", async ({ page }) => {
  const day = "2026-12-29"; // My Neighbour Totoro's day
  const dealt = filmsForDay(preparePool(FILMS), day);
  const at = dealt.findIndex((f) => f.title === "My Neighbour Totoro");
  expect(at).toBeGreaterThanOrEqual(0);
  const saved = {
    films: dealt.map((f) => f.title.replace("Neighbour", "Neighbor")).join("|"),
    results: Array.from({ length: at }, () => ({ status: "skipped", ms: 1000, wrong: 0 })), filmStart: null, wrong: 0,
  };
  await page.addInitScript(([k, s]) => localStorage.setItem(k, s), [`mssng-vwls:${day}`, JSON.stringify(saved)]);
  await open(page, `${day}T12:00:00Z`);
  if (at === 0) await start(page);
  await onFilm(page, at + 1);
  await guess(page, "my neighbor totoro");
  await expect(page.locator("#feedback")).toHaveText("Correct: My Neighbour Totoro");
});
