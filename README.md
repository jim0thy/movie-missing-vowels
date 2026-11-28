# MSSNG VWLS: a daily film quiz

Every day you get 10 popular films with the vowels, spaces and punctuation removed (`THDRKKNGHT`). Type the full title to move on, or skip it. Each film is timed, and at the end you see your score, the films you missed, the time for each film and your total time.

## How it works

- **Static site.** Plain HTML, CSS and ES modules, with no build step and no server.
- **Same puzzle for everyone, like Wordle.** The films depend only on the date: there's no randomness per visitor, so everyone playing on the same day gets the same 10 films in the same order. The 10 films come from a seeded shuffle of the film pool. The pool is dealt out 10 films a day, so no film repeats until the whole pool has been used (about 70 days with the current list). After that it reshuffles. Two films from the same series (a sequel, prequel or reboot, using TMDB's collections plus a title check) never appear on the same day.
- **Resets at midnight** in the player's local time. A countdown on the results screen shows when the next puzzle unlocks, and an open page loads the new puzzle on its own.
- **Answers.** Spaces count (`the dark knight`, not `thedarkknight`). Capitals, punctuation and accents don't matter, and `&` is read as `and`. A hyphen can be typed as nothing or as a space, so `spiderman` and `spider man` both work. A few films also accept common alternative titles, such as *Seven* for *Se7en*.
- **Share like Wordle.** The results screen copies `MSSNG VWLS #332 7/10 ⏱ 1:42.3` with two rows of five 🟩 (correct) and ⬜ (skipped) squares.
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

`src/films.js` is generated from [TMDB](https://www.themoviedb.org/). It holds the most-voted films with at least 6,000 votes and a rating of 6.5 or more, which is about 750 films most people will have heard of. Titles use British English, and the American title is accepted too (*Philosopher's Stone* or *Sorcerer's Stone*). The original-language title is also accepted (*Amélie*'s French title, for example). Hand-written alternatives such as *Seven* for *Se7en* are kept when the list is refreshed.

To refresh it, use either your TMDB API Read Access Token or your v3 API key. You can find both at https://www.themoviedb.org/settings/api.

```sh
TMDB_TOKEN=your_read_access_token npm run fetch-films
# options: -- --count 1000 --min-votes 6000 --min-rating 6.5
```

Rebuilding the list changes which films appear on which day. To refresh each film's series and alternative titles without changing the list, add `-- --keep-list`. Behind an HTTPS proxy, run with `NODE_USE_ENV_PROXY=1`.

## Deploy

Any static host will do. For GitHub Pages, go to Settings → Pages → Deploy from a branch and pick the branch with the root folder.
