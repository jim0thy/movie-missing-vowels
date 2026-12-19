// Christmas Day decorations: a string of fairy lights along the top and gentle snow.
// Purely visual, nothing is clickable, and the snow stays still for people who ask
// their device for reduced motion. The same file is used by every game and the home page.
//
// Add ?festive to a page's address to see the decorations on any day.

/** Whether a "YYYY-MM-DD" date is Christmas Day. */
export const isChristmas = (key) => key.slice(5) === "12-25";

/** Whether the page asked to preview the decorations (?festive). */
export const previewing = () => new URLSearchParams(location.search).has("festive");

const BULBS = ["#e8475f", "#f5c451", "#3fbf7f", "#7cc8ff"];

const CSS = `
.festive-lights { position: fixed; inset: 0 0 auto 0; height: 34px; z-index: 50; pointer-events: none; overflow: hidden; }
.festive-lights svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.festive-lights .wire { fill: none; stroke: #0f2a1c; stroke-width: 2; }
.festive-lights .bulb { transform-box: fill-box; transform-origin: 50% 0; animation: festive-twinkle 2.4s ease-in-out infinite; }
.festive-lights .cap { fill: #3b3f45; }
@keyframes festive-twinkle { 0%, 100% { opacity: 1; filter: drop-shadow(0 0 5px currentColor); } 50% { opacity: .45; filter: none; } }
.festive-snow { position: fixed; inset: 0; z-index: 40; pointer-events: none; }
.festive-badge { display: inline-block; margin: 0 0 14px; padding: 5px 12px; border-radius: 999px; background: #1f6b45; color: #fff; font: 600 13px/1.2 var(--ui-font, system-ui, sans-serif); letter-spacing: .02em; }
@media (prefers-reduced-motion: reduce) { .festive-lights .bulb { animation: none; } }
`;

function lights() {
  const box = document.createElement("div");
  box.className = "festive-lights";
  box.setAttribute("aria-hidden", "true");
  const draw = () => {
    const w = window.innerWidth;
    const span = 46; // one dip of the wire per bulb
    const n = Math.ceil(w / span) + 1;
    let wire = "M0 4";
    let bulbs = "";
    for (let i = 0; i < n; i++) {
      const x0 = i * span, x1 = x0 + span, mid = x0 + span / 2;
      wire += ` Q${mid} 22 ${x1} 4`;
      const c = BULBS[i % BULBS.length];
      bulbs += `<g class="bulb" style="color:${c};animation-delay:${(-(i * 0.37) % 2.4).toFixed(2)}s">`
        + `<rect class="cap" x="${mid - 3}" y="12" width="6" height="5" rx="1"/>`
        + `<ellipse cx="${mid}" cy="23" rx="5" ry="7" fill="${c}"/></g>`;
    }
    box.innerHTML = `<svg viewBox="0 0 ${w} 34" preserveAspectRatio="none"><path class="wire" d="${wire}"/>${bulbs}</svg>`;
  };
  draw();
  window.addEventListener("resize", draw);
  return box;
}

function snow() {
  const canvas = document.createElement("canvas");
  canvas.className = "festive-snow";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let flakes = [];
  let w = 0, h = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = Math.round(Math.min(90, (w * h) / 12000));
    while (flakes.length < want) flakes.push(flake(true));
    flakes.length = want;
  };
  const flake = (anywhere) => ({
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -8,
    r: 1 + Math.random() * 2.4,
    vy: 0.35 + Math.random() * 0.75,
    sway: Math.random() * Math.PI * 2,
    a: 0.35 + Math.random() * 0.5,
  });
  const paint = () => {
    ctx.clearRect(0, 0, w, h);
    // A faint shadow keeps the flakes visible on light pages too.
    ctx.shadowColor = "rgba(30, 45, 70, .35)";
    ctx.shadowBlur = 3;
    for (const f of flakes) {
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
    }
  };
  const tick = () => {
    for (const f of flakes) {
      f.sway += 0.012;
      f.y += f.vy;
      f.x += Math.sin(f.sway) * 0.35;
      if (f.y > h + 8) Object.assign(f, flake(false));
    }
    paint();
    requestAnimationFrame(tick);
  };
  resize();
  window.addEventListener("resize", () => { resize(); if (still) paint(); });
  if (still) paint(); else requestAnimationFrame(tick);
  return canvas;
}

/** Put up the decorations (once). */
export function decorate() {
  if (document.documentElement.classList.contains("festive")) return;
  document.documentElement.classList.add("festive");
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);
  document.body.append(snow(), lights());
}

/** A small "Christmas Day special" badge to put above an intro's text. */
export function badge(text) {
  const b = document.createElement("p");
  b.className = "festive-badge";
  b.textContent = text;
  return b;
}
