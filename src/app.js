// A cached page from before versioning loads this file directly: reload once for a fresh page.
if (!document.documentElement.dataset.v) {
  let done = false;
  try { done = sessionStorage.getItem("mssng-vwls:reloaded-for") === "unversioned"; sessionStorage.setItem("mssng-vwls:reloaded-for", "unversioned"); } catch {}
  if (!done) { location.replace(`${location.pathname}?fresh=${Date.now()}`); await new Promise(() => {}); }
}

// Loaded by main.js. Imports carry the same ?v= version so the browser never mixes
// these files with older cached copies.
const v = new URL(import.meta.url).search;
const { FILMS } = await import(`./films.js${v}`);
const {
  FILMS_PER_DAY, preparePool, filmsForDay, puzzleDateKey, dayNumber,
  isCorrect, oneSpelling, formatTime, msUntilNextPuzzle, filmUrl, posterUrl, specialFor,
} = await import(`./core.js${v}`);

const $ = (id) => document.getElementById(id);
const STORAGE_PREFIX = "mssng-vwls:";

const today = puzzleDateKey();
const puzzleNo = dayNumber(today);
const films = filmsForDay(preparePool(FILMS), today);
const special = specialFor(today);

// ---- persistence (progress survives a refresh, and the timer keeps running) ----
// Saved progress records which films it was for. If today's films have changed since
// (the film list was updated), the old progress no longer matches and is dropped. A title
// that only changed between American and British spelling is still the same film.
const filmIds = films.map((f) => f.title).join("|");
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_PREFIX + today));
    if (s && Array.isArray(s.results) && oneSpelling(String(s.films)) === oneSpelling(filmIds)) return s;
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
  document.body.dataset.screen = name;
}

const label = special ? `${special.emoji} #${puzzleNo}` : `#${puzzleNo}`;
$("puzzle-label").textContent = label;

// ---- Christmas and New Year (?festive or ?festive=newyear previews the decorations) ----
const festive = await import(`./festive.js${v}`);
{
  // 23 December to Boxing Day, and 9pm on New Year's Eve to 9pm on New Year's Day.
  const theme = festive.festiveTheme();
  if (theme) festive.decorate({ theme, caps: ["#play-screen", ".result-screen", ".btn.primary"], hat: ".wordmark .word" });
  if (special) {
    const intro = $("screen-intro");
    intro.querySelector(".intro-title").textContent = `Ten ${special.name} films with the vowels taken out.`;
    intro.querySelector(".intro-title").before(festive.badge(special.badge, special.theme));
    $("start-btn").textContent = `Start the ${special.name} films`;
  }
}

/**
 * Show a clue on the screen as large as it will comfortably fit. Long clues are split
 * into 2–3 even lines rather than wrapping at an arbitrary letter, and short ones are
 * capped so they don't balloon.
 */
const CHAR_EM = 0.6 + 0.12; // Courier advance width + letter-spacing
const LINE = 1.15;
function fitClue(el, text) {
  el.dataset.text = text;
  el.setAttribute("aria-label", text);
  const screen = el.parentElement;
  const cs = getComputedStyle(screen);
  const w = screen.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = screen.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const max = Math.min(44, w / 6);
  let best = { k: 1, size: 0 };
  for (let k = 1; k <= 4; k++) {
    const perLine = Math.ceil(text.length / k);
    const size = Math.min(max, w / (perLine * CHAR_EM), h / (k * LINE));
    if (size > best.size + 0.5) best = { k, size };
  }
  const lines = Math.min(best.k, text.length);
  const base = Math.floor(text.length / lines), extra = text.length % lines;
  const parts = [];
  for (let i = 0, pos = 0; i < lines; i++) {
    const len = base + (i < extra ? 1 : 0);
    parts.push(text.slice(pos, pos + len));
    pos += len;
  }
  el.style.fontSize = `${Math.max(18, Math.floor(best.size))}px`;
  el.replaceChildren(...parts.map((t) => Object.assign(document.createElement("span"), { className: "line", textContent: t })));
}
addEventListener("resize", () => {
  const clue = $("masked-title");
  if (clue.dataset.text && clue.offsetParent) fitClue(clue, clue.dataset.text);
});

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
  const screen = $("play-screen");
  screen.classList.remove("solved", "flicker");
  const input = $("guess-input");
  input.value = "";
  input.readOnly = false;
  input.classList.remove("wrong");
  renderPips();
  tick();
  clearInterval(ticker);
  ticker = setInterval(tick, 100);
  show("play");
  fitClue($("masked-title"), films[i].masked);
  void screen.offsetWidth;
  screen.classList.add("flicker");
  input.focus({ preventScroll: true });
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
    feedback("", "Skipped. It was ", film.title);
    return showFilm();
  }
  // Correct: light the screen green for a moment, then move on. The clock is already stopped.
  feedback("good", "Correct: ", film.title);
  advancing = true;
  // Read-only rather than disabled: a disabled box loses focus, and on phones the
  // keyboard then closes and can't be reopened without another tap.
  $("guess-input").readOnly = true;
  $("play-screen").classList.add("solved");
  festive.celebrate($("play-screen")); // only does anything on Christmas Day
  setTimeout(() => { advancing = false; showFilm(); }, 650);
}

$("guess-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("guess-input");
  const guess = input.value.trim();
  if (!guess) return;
  if (advancing) return;
  input.focus({ preventScroll: true }); // in case the Guess button was tapped
  if (isCorrect(guess, films[currentIndex()])) return advance("correct");
  state.wrong++;
  save();
  feedback("bad", "Not that one. Try again, or skip it.");
  input.classList.add("wrong");
  input.classList.remove("shake"); void input.offsetWidth; input.classList.add("shake");
  input.select();
});

$("skip-btn").addEventListener("click", () => { advance("skipped"); $("guess-input").focus({ preventScroll: true }); });
// Tapping Guess or Skip shouldn't move focus off the answer box (and close the phone keyboard).
for (const b of document.querySelectorAll("#guess-form button")) b.addEventListener("pointerdown", (e) => e.preventDefault());
$("guess-input").addEventListener("input", (e) => e.target.classList.remove("wrong"));
$("start-btn").addEventListener("click", showFilm);

// ---- results ----
function finish() {
  clearInterval(ticker);
  const correct = state.results.filter((r) => r.status === "correct");
  $("score").textContent = correct.length;
  $("total-time").textContent = formatTime(completedMs());
  $("avg-time").textContent = correct.length ? formatTime(correct.reduce((a, r) => a + r.ms, 0) / correct.length) : "None";
  $("best-time").textContent = correct.length ? formatTime(Math.min(...correct.map((r) => r.ms))) : "None";

  $("result-grid").replaceChildren(...state.results.map((r) => Object.assign(document.createElement("span"), { className: r.status })));

  const list = $("result-list");
  list.innerHTML = "";
  state.results.forEach((r, i) => {
    const f = films[i];
    const li = document.createElement("li");
    li.className = r.status;
    // Laid out like a Letterboxd review: dot and clue where the reviewer would be, then
    // the title and year, the star rating, and the time; poster on the right.
    const outcome = r.status === "correct" ? `Got it in ${formatTime(r.ms)}` : `Skipped after ${formatTime(r.ms)}`;
    li.innerHTML = `
      <div class="review">
        <p class="outcome"><span class="dot" aria-hidden="true"></span><span class="clue-small"></span></p>
        <p class="film"><a class="title" target="_blank" rel="noopener"></a> <span class="year">${f.year}</span></p>
        ${f.stars != null ? `<p class="rating" aria-label="Rated ${f.stars.toFixed(1)} out of 5 on TMDB"><span class="stars" style="--fill:${(f.stars / 5) * 100}%" aria-hidden="true">★★★★★</span>${f.stars.toFixed(1)}</p>` : ""}
        <p class="time">${outcome}</p>
      </div>
      <a class="poster" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"></a>`;
    li.querySelector(".clue-small").textContent = f.masked;
    const poster = li.querySelector(".poster");
    poster.href = filmUrl(f);
    if (f.poster) {
      const img = new Image();
      img.src = posterUrl(f, "w154");
      img.srcset = `${posterUrl(f, "w154")} 1x, ${posterUrl(f, "w342")} 2x`;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.onerror = () => img.remove(); // fall back to an empty poster-shaped frame
      poster.append(img);
    }
    const link = li.querySelector(".title");
    link.textContent = f.title;
    link.href = filmUrl(f);
    link.title = `${f.title} on Letterboxd`;
    list.append(li);
  });

  show("results");
  setTimeout(() => festive.celebrate($("score"), { big: true }), 250);
  startCountdown();
}

function shareText() {
  const score = state.results.filter((r) => r.status === "correct").length;
  const squares = state.results.map((r) => (r.status === "correct" ? "🟩" : "⬜"));
  const grid = `${squares.slice(0, 5).join("")}\n${squares.slice(5).join("")}`;
  return `MSSNG MV VWLS ${label} ${score}/10\n⏱ ${formatTime(completedMs())}\n${grid}\n${location.href.split(/[?#]/)[0]}`;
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

// ---- 9pm reset ----
function startCountdown() {
  const update = () => {
    const ms = msUntilNextPuzzle();
    const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
    $("countdown").textContent = h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
  };
  update();
  setInterval(update, 1000);
}
// If the page stays open past 9pm on the intro or results screen, load the new puzzle.
// (A game in progress is allowed to finish.)
setInterval(() => {
  if (puzzleDateKey() !== today && (state.results.length === 0 || state.results.length >= FILMS_PER_DAY) && !state.filmStart) {
    location.reload();
  }
}, 15000);

// ---- boot ----
if (state.results.length >= FILMS_PER_DAY) finish();
else if (state.results.length > 0 || state.filmStart) showFilm();
else show("intro");
