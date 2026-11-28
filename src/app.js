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

$("puzzle-label").textContent = `#${puzzleNo} · ${new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}`;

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
  $("progress").textContent = `Film ${i + 1} of ${FILMS_PER_DAY}`;
  const m = $("masked-title");
  m.textContent = films[i].masked;
  m.classList.remove("pop"); void m.offsetWidth; m.classList.add("pop");
  $("guess-input").value = "";
  renderPips();
  tick();
  clearInterval(ticker);
  ticker = setInterval(tick, 100);
  show("play");
  $("guess-input").focus();
}

function feedback(text, kind) {
  const f = $("feedback");
  f.textContent = text;
  f.className = `feedback ${kind || ""}`;
}

function advance(status) {
  const film = films[currentIndex()];
  state.results.push({ status, ms: Date.now() - state.filmStart, wrong: state.wrong });
  state.filmStart = null;
  save();
  if (status === "correct") feedback(`✓ ${film.title}`, "good");
  else feedback(`Skipped: it was ${film.title}`, "missed");
  showFilm();
}

$("guess-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("guess-input");
  const guess = input.value.trim();
  if (!guess) return;
  if (isCorrect(guess, films[currentIndex()])) return advance("correct");
  state.wrong++;
  save();
  feedback("Not quite, try again", "bad");
  input.classList.remove("shake"); void input.offsetWidth; input.classList.add("shake");
  input.select();
});

$("skip-btn").addEventListener("click", () => advance("skipped"));
$("start-btn").addEventListener("click", showFilm);

// ---- results ----
function finish() {
  clearInterval(ticker);
  const score = state.results.filter((r) => r.status === "correct").length;
  $("score").textContent = score;
  $("total-time").textContent = formatTime(completedMs());

  const list = $("result-list");
  list.innerHTML = "";
  state.results.forEach((r, i) => {
    const f = films[i];
    const li = document.createElement("li");
    li.className = r.status;
    li.innerHTML = `
      <span class="icon">${r.status === "correct" ? "✅" : "⬜"}</span>
      <span>
        <span class="masked"></span>
        <a class="title" target="_blank" rel="noopener"></a> <span class="year">(${f.year})</span>
        ${r.status === "skipped" ? '<br><span class="missed-tag">Missed</span>' : ""}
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
