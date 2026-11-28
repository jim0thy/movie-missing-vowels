import { FILMS } from "./films.js";
import {
  FILMS_PER_DAY, preparePool, filmsForDay, dateKey, dayNumber,
  isCorrect, formatTime, msUntilMidnight, filmUrl,
} from "./core.js";

const $ = (id) => document.getElementById(id);
const STORAGE_PREFIX = "mssng-vwls:";

const today = dateKey();
const puzzleNo = dayNumber(today);
const films = filmsForDay(preparePool(FILMS), today);

// ---- persistence (progress survives a refresh, and the timer keeps running) ----
// Saved progress records which films it was for. If today's films have changed since
// (the film list was updated), the old progress no longer matches and is dropped.
const filmIds = films.map((f) => f.title).join("|");
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_PREFIX + today));
    if (s && Array.isArray(s.results) && s.films === filmIds) return s;
  } catch {}
  return { films: filmIds, results: [], filmStart: null, wrong: 0 };
}
function save() {
  try {
    localStorage.setItem(STORAGE_PREFIX + today, JSON.stringify(state));
    // Tidy up old days.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX) && k !== STORAGE_PREFIX + today) localStorage.removeItem(k);
    }
  } catch {}
}
const state = load();

// ---- screens ----
function show(name) {
  for (const s of ["intro", "play", "results"]) $(`screen-${s}`).hidden = s !== name;
}

$("puzzle-label").textContent = `No. ${puzzleNo} · ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;

/** Lay out a clue as letter tiles, in evenly filled rows of at most 10. */
function renderTiles(el, text) {
  const rows = Math.ceil(text.length / 10);
  el.style.setProperty("--n", Math.ceil(text.length / rows));
  el.classList.remove("solved");
  el.replaceChildren(...[...text].map((ch, i) => {
    const t = document.createElement("span");
    t.className = "tile";
    t.style.setProperty("--i", i);
    t.textContent = ch;
    return t;
  }));
  el.setAttribute("aria-label", text);
}
renderTiles($("intro-tiles"), "THDRKKNGHT");

// ---- play ----
let ticker = null;
const currentIndex = () => state.results.length;
const completedMs = () => state.results.reduce((a, r) => a + r.ms, 0);

function renderPips() {
  const pips = $("pips");
  pips.innerHTML = "";
  for (let i = 0; i < FILMS_PER_DAY; i++) {
    const li = document.createElement("li");
    const r = state.results[i];
    li.className = r ? r.status : i === currentIndex() ? "current" : "";
    pips.append(li);
  }
}

function tick() {
  const filmMs = Date.now() - state.filmStart;
  $("film-timer").textContent = formatTime(filmMs);
  $("total-timer").textContent = formatTime(completedMs() + filmMs);
}

function showFilm() {
  const i = currentIndex();
  if (i >= FILMS_PER_DAY) return finish();
  if (!state.filmStart) { state.filmStart = Date.now(); state.wrong = 0; save(); }
  $("progress").textContent = `Film ${i + 1} / ${FILMS_PER_DAY}`;
  renderTiles($("masked-title"), films[i].masked);
  const input = $("guess-input");
  input.value = "";
  input.disabled = false;
  input.classList.remove("wrong");
  renderPips();
  tick();
  clearInterval(ticker);
  ticker = setInterval(tick, 100);
  show("play");
  $("guess-input").focus();
}

function feedback(kind, text, title = "") {
  const f = $("feedback");
  f.className = `feedback ${kind}`;
  f.textContent = text;
  if (title) {
    const b = document.createElement("strong");
    b.textContent = title;
    f.append(b);
  }
}

let advancing = false;
function advance(status) {
  if (advancing) return;
  const film = films[currentIndex()];
  state.results.push({ status, ms: Date.now() - state.filmStart, wrong: state.wrong });
  state.filmStart = null;
  save();
  clearInterval(ticker);
  if (status === "skipped") {
    feedback("", "It was ", film.title);
    return showFilm();
  }
  // Correct: flash the tiles green for a moment, then move on. The clock is already stopped.
  feedback("good", "✓ ", film.title);
  advancing = true;
  $("guess-input").disabled = true;
  $("masked-title").classList.add("solved");
  setTimeout(() => { advancing = false; showFilm(); }, 650);
}

$("guess-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("guess-input");
  const guess = input.value.trim();
  if (!guess) return;
  if (advancing) return;
  if (isCorrect(guess, films[currentIndex()])) return advance("correct");
  state.wrong++;
  save();
  feedback("bad", "Not quite. Try again.");
  input.classList.add("wrong");
  input.classList.remove("shake"); void input.offsetWidth; input.classList.add("shake");
  input.select();
});

$("skip-btn").addEventListener("click", () => { advance("skipped"); $("guess-input").focus(); });
$("guess-input").addEventListener("input", (e) => e.target.classList.remove("wrong"));
$("start-btn").addEventListener("click", showFilm);

// ---- results ----
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function finish() {
  clearInterval(ticker);
  const correct = state.results.filter((r) => r.status === "correct");
  $("score").textContent = correct.length;
  $("total-time").textContent = formatTime(completedMs());
  $("avg-time").textContent = correct.length ? formatTime(correct.reduce((a, r) => a + r.ms, 0) / correct.length) : "–";
  $("best-time").textContent = correct.length ? formatTime(Math.min(...correct.map((r) => r.ms))) : "–";

  $("result-grid").replaceChildren(...state.results.map((r, i) => {
    const sq = document.createElement("span");
    sq.className = r.status;
    sq.style.setProperty("--i", i);
    return sq;
  }));

  const list = $("result-list");
  list.innerHTML = "";
  state.results.forEach((r, i) => {
    const f = films[i];
    const li = document.createElement("li");
    li.className = r.status;
    li.innerHTML = `
      <span class="mark">${r.status === "correct" ? CHECK : ""}</span>
      <span>
        <span class="clue-line"><span class="masked"></span>${r.status === "skipped" ? '<span class="missed-tag">Missed</span>' : ""}</span>
        <a class="title" target="_blank" rel="noopener"></a> <span class="year">${f.year}</span>
      </span>
      <span class="time">${formatTime(r.ms)}</span>`;
    li.querySelector(".masked").textContent = f.masked;
    const link = li.querySelector(".title");
    link.textContent = f.title;
    link.href = filmUrl(f);
    link.title = `${f.title} on Letterboxd`;
    list.append(li);
  });

  show("results");
  startCountdown();
}

function shareText() {
  const score = state.results.filter((r) => r.status === "correct").length;
  const squares = state.results.map((r) => (r.status === "correct" ? "🟩" : "⬜"));
  const grid = `${squares.slice(0, 5).join("")}\n${squares.slice(5).join("")}`;
  return `MSSNG VWLS #${puzzleNo} ${score}/10 ⏱ ${formatTime(completedMs())}\n${grid}\n${location.href.split(/[?#]/)[0]}`;
}

$("share-btn").addEventListener("click", async () => {
  const text = shareText();
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ text });
      return;
    }
    await navigator.clipboard.writeText(text);
    $("share-msg").textContent = "Copied to clipboard";
  } catch {
    $("share-msg").textContent = text;
  }
});

// ---- midnight reset ----
function startCountdown() {
  const update = () => {
    const ms = msUntilMidnight();
    const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
    $("countdown").textContent = `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };
  update();
  setInterval(update, 1000);
}
// If the page stays open past midnight on the intro or results screen, load the new puzzle.
// (A game in progress is allowed to finish.)
setInterval(() => {
  if (dateKey() !== today && (state.results.length === 0 || state.results.length >= FILMS_PER_DAY) && !state.filmStart) {
    location.reload();
  }
}, 15000);

// ---- boot ----
if (state.results.length >= FILMS_PER_DAY) finish();
else if (state.results.length > 0 || state.filmStart) showFilm();
else show("intro");
