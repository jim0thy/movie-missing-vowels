# MSSNG VWLS: a daily film quiz

Every day you get 10 popular films with the vowels, spaces and punctuation removed (`THDRKKNGHT`). Type the full title to move on, or skip it. Each film is timed, and at the end you see your score, the films you missed, the time for each film and your total time.

## How it works

- **Static site.** Plain HTML, CSS and ES modules, with no build step and no server.
- **Same puzzle for everyone, like Wordle.** The films depend only on the date: there's no randomness per visitor, so everyone playing on the same day gets the same 10 films in the same order. The 10 films come from a seeded shuffle of the film pool. The pool is dealt out 10 films a day, so no film repeats until the whole pool has been used (about 60 days with the current list). After that it reshuffles.
- **Resets at midnight** in the player's local time. A countdown on the results screen shows when the next puzzle unlocks, and an open page loads the new puzzle on its own.
- **Answers.** Spaces count (`the dark knight`, not `thedarkknight`). Capitals, punctuation and accents don't matter, and `&` is read as `and`. A hyphen can be typed as nothing or as a space, so `spiderman` and `spider man` both work. A few films also accept common alternative titles, such as *Seven* for *Se7en*.
- **Share like Wordle.** The results screen copies `MSSNG VWLS #332 7/10 ⏱ 1:42.3` with two rows of five 🟩 (correct) and 🟥 (skipped) squares.
- **Progress is saved** in `localStorage`. A refresh resumes where you left off and doesn't reset the clock, and a finished game shows its results until midnight.
- Titles that come out too short to guess (*Up* → `P`) are left out of the pool.

## Run locally

ES modules need to be served over HTTP, so opening the file directly won't work:

```sh
npm start          # serves on http://localhost:3000
# or: python3 -m http.server 3000
npm test
```

## Film list

`src/films.js` holds about 600 widely seen films: high vote counts and ratings on IMDb, TMDB and Letterboxd. To rebuild it from TMDB's most-voted, well-rated films:

```sh
TMDB_API_KEY=your_v3_key npm run fetch-films -- --count 600 --min-votes 8000 --min-rating 6.5
```

You can get a free key at https://www.themoviedb.org/settings/api. If you change the list, the daily selection changes too.

## Deploy

Any static host will do. For GitHub Pages, go to Settings → Pages → Deploy from a branch and pick the branch with the root folder.
