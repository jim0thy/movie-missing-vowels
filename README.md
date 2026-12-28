# Missing Movie Vowels (MSSNG MV VWLS): a daily film quiz

Every day you get 10 popular films with the vowels, spaces and punctuation removed (`THDRKKNGHT`). Type the full title to move on, or skip it. Each film is timed, and at the end you see your score, the films you missed, the time for each film and your total time.

## How it works

- **Static site.** Plain HTML, CSS and ES modules, with no build step and no server.
- **Same puzzle for everyone, like Wordle.** The films depend only on the date, with no randomness per visitor, so everyone playing on the same day gets the same 10 films in the same order. Puzzle #1 was 28 November 2026.
- **How each day's films are picked.** Every puzzle is worked out in turn from puzzle #1:
  - Up to 2 slots go to **new releases** (this year or last) that haven't appeared yet, to keep it fresh.
  - The rest go to the films that have gone **longest without appearing**, so every film comes round before any repeats (about 75 days at the moment, longer as the list grows).
  - Two films from the **same series** (a sequel, prequel or reboot, using TMDB's collections plus a title check) never share a day.
- **Special editions.** `SPECIALS` in `src/core.js` swaps a day's deal for a hand-picked list. Christmas Day 2026 (puzzle #28) is ten Christmas films, with snow and fairy lights from 23 December to Boxing Day and 🎄 in the share text. New Year's Day 2027 (puzzle #35, opening at 9pm on New Year's Eve) is ten films set at New Year or about time, with fireworks and a countdown to midnight and 🎆 in the share text. The decorations are in `src/festive.js`; add `?festive` or `?festive=newyear` to the address to preview them on any day.
- **New films at 9pm** every evening, in the player's local time. (The puzzle dated tomorrow starts at 9pm tonight.) A countdown on the results screen shows when the next puzzle unlocks, and an open page loads the new puzzle on its own.
- **Answers.** Spaces count (`the dark knight`, not `thedarkknight`). Capitals, punctuation and accents don't matter, and `&` is read as `and`. A hyphen can be typed as nothing or as a space, so `spiderman` and `spider man` both work. British and American spellings both count (`colour` or `color`), and films are shown under their British titles. A few films also accept common alternative titles, such as *Seven* for *Se7en*.
- **Film links.** Each title on the results screen links to the film's Letterboxd page, using its TMDB ID.
- **Results like Letterboxd reviews.** Each film is laid out like a Letterboxd review: a green or white dot with the clue, the title and year, the TMDB rating as stars, "Got it in…" or "Skipped after…" in small grey type, and the poster on the right, at full brightness. Poster images load from `image.tmdb.org`.
- **Ratings.** Each film on the results screen shows its TMDB rating out of 5 (for example ★ 3.9), to match the star ratings people know from Letterboxd. Letterboxd's own ratings aren't available: their API isn't open to personal projects, and their terms forbid scraping. The weekly update refreshes ratings, which never affect which films appear.
- **Share like Wordle.** The results screen copies `MSSNG MV VWLS #12 7/10`, then `⏱ 01:42.3` on the next line, with two rows of five 🟩 (correct) and ⬜ (skipped) squares.
- **Progress is saved** in `localStorage`. A refresh resumes where you left off and doesn't reset the clock, and a finished game shows its results until 9pm.
- Titles that come out too short to guess (*Up* → `P`) are left out of the pool.
- Sequels numbered with Roman numerals (*Mission: Impossible III*, *Frozen II*) are left out too: `I` is a vowel, so the number disappears and the clue looks like the first film. They were retired from puzzle #15, and the weekly update skips new ones.

## Run locally

ES modules need to be served over HTTP, so opening the file directly won't work:

```sh
npm start          # serves on http://localhost:3000
# or: python3 -m http.server 3000
npm test
```

`npm test` checks the rules and the data, and needs nothing installed. `npm run test:browser` plays the real page in desktop Chrome, Android Chrome and iPhone Safari (once first: `npm install && npx playwright install`). The browser tests are in `e2e/`; they never touch the internet.

Both run on every pull request and every change to `main` (`.github/workflows/test.yml`). With Settings → Pages → Source set to "GitHub Actions", the site is only published if they pass.

## Film list

`src/films.js` is built from [TMDB](https://www.themoviedb.org/) and grows over time. It has two kinds of film:

- **All-time favourites:** films with at least 6,000 votes and a rating of 6.5 or more.
- **New releases:** films from the last two years with at least 2,000 votes and a rating of 6.5 or more.

Titles use British English, and the American title is accepted too (*Philosopher's Stone* or *Sorcerer's Stone*). The original-language title is also accepted, and so are hand-written alternatives such as *Seven* for *Se7en*.

**The list is append-only.** Puzzles are dealt from it, so entries are never reordered or deleted. New films are added at the end with an `added` puzzle number, which is two days ahead so no time zone is already playing that day. They can't appear before then, so past and current puzzles never change. To take a film out, give it `"retired": <puzzle number>`.

**New films are added automatically.** `.github/workflows/add-new-films.yml` runs every Monday. It adds films that newly qualify, refreshes every film's rating, runs the tests, commits, and republishes the site. It needs a repository secret called `TMDB_TOKEN` holding your TMDB API Read Access Token (Settings → Secrets and variables → Actions). You can also run it by hand from the Actions tab.

To run the update locally, use either your Read Access Token or your v3 API key. You can find both at https://www.themoviedb.org/settings/api.

```sh
TMDB_TOKEN=your_read_access_token npm run fetch-films
# options: -- --min-votes 6000 --recent-votes 2000 --min-rating 6.5
```

Behind an HTTPS proxy, run with `NODE_USE_ENV_PROXY=1`.

## Releasing changes

GitHub Pages lets browsers cache files for about 10 minutes. So that nobody gets an old page mixed with new scripts, every file is loaded with a `?v=<version>` taken from the files' contents. After changing any site file, run:

```sh
npm run stamp
```

`npm test` fails if you forget. If a browser still has an old copy of the page, `src/main.js` notices the version mismatch and reloads once.

## Deploy

Any static host will do. For GitHub Pages, set Settings → Pages → Source to "GitHub Actions"; `.github/workflows/test.yml` then publishes `main` whenever its tests pass.
