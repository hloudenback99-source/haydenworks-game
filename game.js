"use strict";
/* HWGame - secret particle physics sandbox. Ship build.
   Auth: shared Supabase project fafowzslfscgtahqokpu (same HaydenWorks
   account as HWHQ, Client Hub, Affiliate Hub). Journey, achievements, and
   profile persist server-side through the Edge Function `game` when
   signed in; signed-out demo play keeps progress on this device only. */

const TYPES = {
  proton:      { label: "Proton",       charge:  1, mass: 1.67, r: 5,   color: "#ff6b5e", anti: "antiproton" },
  neutron:     { label: "Neutron",      charge:  0, mass: 1.67, r: 5,   color: "#c9d4e3", anti: null },
  electron:    { label: "Electron",     charge: -1, mass: 0.35, r: 3,   color: "#1fe2ff", anti: "antielectron" },
  photon:      { label: "Photon",       charge:  0, mass: 0.05, r: 2,   color: "#ffe066", anti: null, photon: true },
  antiproton:  { label: "Anti-proton",  charge: -1, mass: 1.67, r: 5,   color: "#b388ff", anti: "proton" },
  antielectron:{ label: "Anti-electron",charge:  1, mass: 0.35, r: 3,   color: "#ff8ae2", anti: "electron" },
  strange:     { label: "Strange",      charge: -0.34, mass: 1.1, r: 4, color: "#3ddc84", anti: null }
};
const MAXP = 1200;

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
let W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  W = Math.max(320, r.width); H = Math.max(320, r.height);
  canvas.width = W * DPR; canvas.height = H * DPR;
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener("resize", resize);

const ui = {};
["particleType","preset","gravity","electro","temp","timescale","brush","trails","labels","pauseBtn","clearBtn","bhBtn","journeyBtn","profileBtn","hud","toast","gVal","eVal","tVal","tsVal","bVal"].forEach(id => ui[id] = document.getElementById(id));

let particles = [], holes = [], flashes = [];
let paused = false, bhMode = false, frame = 0, lastT = performance.now(), fps = 60;
let stats = freshStats();
let life = { spawned: 0, collisions: 0, annihilations: 0, eaten: 0, maxOnScreen: 0, maxPhotons: 0, maxHoleMass: 0, holesCreated: 0, slowSeconds: 0, coldSeconds: 0 };
function freshStats() {
  return { spawned: 0, collisions: 0, annihilations: 0, eaten: 0, collisionTimes: [], burstStart: 0, burstCount: 0, slowTime: 0, maxTempSeen: false, orbitTime: 0 };
}

/* ---------- Journey / achievements (localStorage in prototype) ---------- */
const MILESTONES = [
  // world, id, name, desc, points
  [1,"first-particle","First Particle","Spawn your first particle",100],
  [1,"first-collision","First Collision","Collide two particles",100],
  [1,"brushwork","Brushwork","Spawn 100 particles total",100],
  [1,"big-bang","Big Bang","Spawn 200 particles inside 3 seconds",100],
  [2,"chain-reaction","Chain Reaction","10 collisions inside 10 seconds",100],
  [2,"hot-stuff","Hot Stuff","Push Temperature to the max",100],
  [2,"absolute-zero","Absolute Zero","Drop Temperature to the min for 5 seconds",100],
  [2,"slow-mo","Slow-Mo Artist","Spend 60 seconds under 0.25x time",100],
  [3,"crowded","Crowded Universe","Hold 500 particles on screen at once",100],
  [3,"stable-orbit","Stable Orbit","Keep a particle orbiting a black hole for 5 seconds",100],
  [3,"photon-flood","Photon Flood","Have 50 photons alive at once",100],
  [3,"kinetic","Kinetic Sculptor","Reach 1,000 collisions",100],
  [4,"first-annihilation","First Annihilation","Annihilate matter with antimatter",100],
  [4,"annihilation-10","Chain Annihilation","Reach 10 annihilations",100],
  [4,"annihilation-50","Antimatter Master","Reach 50 annihilations",100],
  [4,"strange-bedfellows","Strange Bedfellows","Spawn a strange particle",100],
  [5,"event-horizon","Event Horizon","Create your first black hole",100],
  [5,"well-fed","Well Fed","A black hole eats 100 particles",100],
  [5,"heavyweight","Heavyweight","Grow a black hole past mass 300",100],
  [5,"survivor","Survivor","Keep 1 particle alive for 60 seconds",100],
  [6,"creator","Creator","Run 3 different presets",100],
  [6,"singularity","Singularity","Hold 1,000 particles on screen at once",100]
];
const WORLDS = ["First Light","Forces at Play","Collision Course","Antimatter","Gravity Wells","Singularity"];
let ach = {};
try { ach = JSON.parse(localStorage.getItem("hwgame_ach_v1") || "{}"); } catch (e) { ach = {}; }
let presetsRun = new Set(JSON.parse(localStorage.getItem("hwgame_presets_v1") || "[]"));
function unlock(id) {
  if (ach[id]) return;
  ach[id] = Date.now();
  localStorage.setItem("hwgame_ach_v1", JSON.stringify(ach));
  const m = MILESTONES.find(x => x[1] === id);
  if (m) showToast("Achievement: " + m[2] + " (+" + m[4] + " pts)");
  renderJourney();
  if (typeof syncProgress === "function") syncProgress();
}
function points() { return MILESTONES.filter(m => ach[m[1]]).length * 100; }
function showToast(msg) {
  ui.toast.textContent = msg; ui.toast.classList.add("show");
  clearTimeout(showToast._t); showToast._t = setTimeout(() => ui.toast.classList.remove("show"), 3200);
}
function renderJourney() {
  const el = document.getElementById("journeyList"); if (!el) return;
  document.getElementById("pointsLine").textContent = points() + " points - " +
    MILESTONES.filter(m => ach[m[1]]).length + " of " + MILESTONES.length + " milestones";
  el.innerHTML = WORLDS.map((w, wi) => {
    const ms = MILESTONES.filter(m => m[0] === wi + 1);
    const done = ms.filter(m => ach[m[1]]).length;
    return "<section class='world'><h3>World " + (wi + 1) + ": " + w + " <span>" + done + "/" + ms.length + "</span></h3>" +
      ms.map(m => "<div class='ms " + (ach[m[1]] ? "done" : "") + "'><b>" + (ach[m[1]] ? "Done" : "Locked") + "</b> " + m[2] + " - " + m[3] + " <i>+" + m[4] + "</i></div>").join("") + "</section>";
  }).join("");
}

/* ---------- Spawning ---------- */
function spawn(type, x, y, vx, vy) {
  if (particles.length >= MAXP) particles.splice(0, particles.length - MAXP + 1);
  const t = TYPES[type];
  const p = { type, x, y, vx: vx || 0, vy: vy || 0, charge: t.charge, mass: t.mass, r: t.r,
              color: t.color, photon: !!t.photon, born: performance.now(), id: Math.random() };
  particles.push(p); stats.spawned++; life.spawned++;
  const now = performance.now();
  if (now - stats.burstStart > 3000) { stats.burstStart = now; stats.burstCount = 0; }
  if (++stats.burstCount >= 200) unlock("big-bang");
  unlock("first-particle");
  if (stats.spawned >= 100) unlock("brushwork");
  if (type === "strange") unlock("strange-bedfellows");
  return p;
}
function burst(n, type, cx, cy, spread, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * spread;
    spawn(type || pickType(), cx + Math.cos(a) * d, cy + Math.sin(a) * d,
          Math.cos(a) * speed * Math.random(), Math.sin(a) * speed * Math.random());
  }
}
function pickType() { const k = Object.keys(TYPES); return k[Math.floor(Math.random() * 4)]; }

const PRESETS = {
  empty() { particles = []; holes = []; },
  nebula() { particles = []; burst(260, null, W / 2, H / 2, Math.min(W, H) * 0.42, 0.4); },
  orbit() {
    particles = []; holes = [{ x: W / 2, y: H / 2, mass: 220, r: 16 }]; life.holesCreated++; if (220 > life.maxHoleMass) life.maxHoleMass = 220;
    unlock("event-horizon");
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 160;
      const x = W / 2 + Math.cos(a) * d, y = H / 2 + Math.sin(a) * d;
      const sp = Math.sqrt(0.055 * 220 / d) * 8;
      spawn(pickType(), x, y, -Math.sin(a) * sp, Math.cos(a) * sp);
    }
  },
  collider() {
    particles = [];
    for (let i = 0; i < 70; i++) { spawn("proton", 40, Math.random() * H, 3.4 + Math.random(), (Math.random() - 0.5) * 0.4); spawn("proton", W - 40, Math.random() * H, -3.4 - Math.random(), (Math.random() - 0.5) * 0.4); }
  },
  antimatter() {
    particles = [];
    for (let i = 0; i < 120; i++) burst(1, i % 2 ? "proton" : "antiproton", Math.random() * W, Math.random() * H, 4, 1.2);
    for (let i = 0; i < 60; i++) burst(1, i % 2 ? "electron" : "antielectron", Math.random() * W, Math.random() * H, 4, 1.6);
  },
  feast() {
    particles = []; holes = [{ x: W / 2, y: H / 2, mass: 160, r: 13 }]; life.holesCreated++; if (160 > life.maxHoleMass) life.maxHoleMass = 160; unlock("event-horizon");
    burst(320, null, W / 2, H / 2, Math.min(W, H) * 0.5, 0.8);
  }
};

/* ---------- Physics ---------- */
function step(dt) {
  const G = parseFloat(ui.gravity.value), E = parseFloat(ui.electro.value);
  const temp = parseFloat(ui.temp.value), ts = parseFloat(ui.timescale.value);
  if (ts < 0.25 && !paused) { stats.slowTime += dt; life.slowSeconds += dt; if (stats.slowTime > 60) unlock("slow-mo"); }
  if (temp >= 99.9) unlock("hot-stuff");
  if (temp <= 0.1) { stats._cold = (stats._cold || 0) + dt; if (stats._cold > (life.coldSeconds || 0)) life.coldSeconds = stats._cold; if (stats._cold > 5) unlock("absolute-zero"); } else stats._cold = 0;

  // Spatial hash for collisions and short range EM
  const cell = 28, grid = new Map();
  const key = (x, y) => Math.floor(x / cell) + ":" + Math.floor(y / cell);
  particles.forEach((p, i) => { const k = key(p.x, p.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });

  const dead = new Set();
  for (let i = 0; i < particles.length; i++) {
    if (dead.has(i)) continue;
    const p = particles[i];
    // Black hole gravity and eating
    for (const h of holes) {
      const dx = h.x - p.x, dy = h.y - p.y, d2 = dx * dx + dy * dy + 40, d = Math.sqrt(d2);
      const f = (0.09 * h.mass * (0.4 + G)) / d2;
      p.vx += dx / d * f * 16 * dt; p.vy += dy / d * f * 16 * dt;
      if (d < h.r + p.r) { dead.add(i); h.mass += p.mass * 2; life.eaten++; if (h.mass > life.maxHoleMass) life.maxHoleMass = h.mass; h.r = Math.min(46, 8 + Math.sqrt(h.mass) * 1.15); stats.eaten++;
        if (stats.eaten >= 100) unlock("well-fed"); if (h.mass > 300) unlock("heavyweight"); break; }
      if (d < h.r * 7 && d > h.r + 4) { stats.orbitTime += dt / 60; if (stats.orbitTime > 5) unlock("stable-orbit"); }
    }
    if (dead.has(i)) continue;
    // Neighbour interactions
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
    for (let gx = cx - 2; gx <= cx + 2; gx++) for (let gy = cy - 2; gy <= cy + 2; gy++) {
      const bucket = grid.get(gx + ":" + gy); if (!bucket) continue;
      for (const j of bucket) {
        if (j <= i || dead.has(j)) continue;
        const q = particles[j], dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 > 56 * 56 || d2 === 0) continue;
        const d = Math.sqrt(d2);
        // EM: like charges repel, opposite attract
        if (E > 0 && p.charge && q.charge && !p.photon && !q.photon) {
          const f = -E * 0.012 * p.charge * q.charge / Math.max(d2, 36);
          const fx = dx / d * f, fy = dy / d * f;
          p.vx += fx / p.mass * 16 * dt; p.vy += fy / p.mass * 16 * dt;
          q.vx -= fx / q.mass * 16 * dt; q.vy -= fy / q.mass * 16 * dt;
        }
        // Local gravity when global slider is on
        if (G > 0 && d2 < 50 * 50 && !p.photon && !q.photon) {
          const f = G * 0.00035 * p.mass * q.mass / Math.max(d2, 25);
          p.vx += dx / d * f * 16 * dt; p.vy += dy / d * f * 16 * dt;
          q.vx -= dx / d * f * 16 * dt; q.vy -= dy / d * f * 16 * dt;
        }
        // Collision
        if (d < p.r + q.r) {
          const antiPair = TYPES[p.type].anti === q.type;
          if (antiPair) {
            dead.add(i); dead.add(j);
            flashes.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, r: 4, life: 1 });
            stats.annihilations++; life.annihilations++;
            for (let k = 0; k < 3; k++) { const a = Math.random() * 6.28; const s = spawn("photon", p.x, p.y, Math.cos(a) * 3.2, Math.sin(a) * 3.2); s.r = 2; }
            unlock("first-annihilation");
            if (stats.annihilations >= 10) unlock("annihilation-10");
            if (stats.annihilations >= 50) unlock("annihilation-50");
          } else {
            // Elastic-ish bounce
            const nx = dx / d, ny = dy / d, rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
            if (rel > 0) {
              const imp = rel * 0.92, tm = p.mass + q.mass;
              p.vx -= nx * imp * (2 * q.mass / tm); p.vy -= ny * imp * (2 * q.mass / tm);
              q.vx += nx * imp * (2 * p.mass / tm); q.vy += ny * imp * (2 * p.mass / tm);
              const sep = (p.r + q.r - d) / 2 + 0.1;
              p.x -= nx * sep; p.y -= ny * sep; q.x += nx * sep; q.y += ny * sep;
              stats.collisions++; life.collisions++; stats.collisionTimes.push(performance.now());
              unlock("first-collision");
              if (stats.collisions >= 1000) unlock("kinetic");
            }
          }
        }
      }
    }
    // Temperature jitter and motion
    if (!p.photon) {
      const j = temp * 0.006;
      p.vx += (Math.random() - 0.5) * j * 16 * dt; p.vy += (Math.random() - 0.5) * j * 16 * dt;
      const damp = p.type === "electron" ? 0.999 : 0.9985;
      p.vx *= damp; p.vy *= damp;
    } else { // photons keep constant speed
      const s = Math.hypot(p.vx, p.vy) || 1; p.vx = p.vx / s * 3.2; p.vy = p.vy / s * 3.2;
      if (Math.random() < 0.002) dead.add(i);
    }
    p.x += p.vx * dt * ts * 1.6; p.y += p.vy * dt * ts * 1.6;
    if (p.x < p.r) { p.x = p.r; p.vx = Math.abs(p.vx); } if (p.x > W - p.r) { p.x = W - p.r; p.vx = -Math.abs(p.vx); }
    if (p.y < p.r) { p.y = p.r; p.vy = Math.abs(p.vy); } if (p.y > H - p.r) { p.y = H - p.r; p.vy = -Math.abs(p.vy); }
    if (performance.now() - p.born > 60000) unlock("survivor");
  }
  if (dead.size) particles = particles.filter((_, i) => !dead.has(i));
  // Chain reaction window
  const now = performance.now();
  stats.collisionTimes = stats.collisionTimes.filter(t => now - t < 10000);
  if (stats.collisionTimes.length >= 10) unlock("chain-reaction");
  if (particles.length >= 500) unlock("crowded");
  if (particles.length >= 1000) unlock("singularity");
  const photonsNow = particles.filter(p => p.photon).length;
  if (particles.length > life.maxOnScreen) life.maxOnScreen = particles.length;
  if (photonsNow > life.maxPhotons) life.maxPhotons = photonsNow;
  if (photonsNow >= 50) unlock("photon-flood");
}

function draw() {
  if (ui.trails.checked) { ctx.fillStyle = "rgba(8,13,24,0.22)"; ctx.fillRect(0, 0, W, H); }
  else { ctx.fillStyle = "#080d18"; ctx.fillRect(0, 0, W, H); }
  for (const f of flashes) {
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29);
    ctx.fillStyle = "rgba(255,224,102," + (f.life * 0.8) + ")"; ctx.fill();
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 2.4, 0, 6.29);
    ctx.strokeStyle = "rgba(179,136,255," + (f.life * 0.6) + ")"; ctx.stroke();
    f.r += 2.6; f.life -= 0.045;
  }
  flashes = flashes.filter(f => f.life > 0);
  for (const h of holes) {
    const g = ctx.createRadialGradient(h.x, h.y, h.r * 0.4, h.x, h.y, h.r * 3.4);
    g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.35, "rgba(20,8,40,0.9)"); g.addColorStop(1, "rgba(31,226,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, h.r * 3.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#d7b36a"; ctx.lineWidth = 2; ctx.stroke();
    if (ui.labels.checked) { ctx.fillStyle = "#9db0c6"; ctx.font = "11px Inter,sans-serif"; ctx.fillText("black hole", h.x + h.r + 6, h.y); }
  }
  for (const p of particles) {
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fillStyle = p.color; ctx.fill();
    if (p.charge > 0) { ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.font = "bold 8px Inter"; ctx.fillText("+", p.x - 2, p.y + 3); }
    if (p.charge < 0) { ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.font = "bold 8px Inter"; ctx.fillText("-", p.x - 2, p.y + 3); }
    if (ui.labels.checked && p.r >= 5) { ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif"; ctx.fillText(p.type, p.x + 7, p.y - 6); }
  }
}
function loop(t) {
  const rawDt = Math.min((t - lastT) / 16.7, 3); lastT = t;
  fps = fps * 0.92 + (60 / Math.max(rawDt, 0.01)) * 0.08;
  if (!paused) { const ts = parseFloat(ui.timescale.value); step(Math.min(rawDt, 2)); }
  draw();
  if ((frame++ & 7) === 0) ui.hud.textContent = particles.length + " particles - " + Math.round(fps) + " fps - " +
    stats.collisions + " collisions - " + stats.annihilations + " annihilations - " + points() + " pts";
  requestAnimationFrame(loop);
}

/* ---------- Input: spawn, drag, fling ---------- */
let drag = null;
function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
canvas.addEventListener("pointerdown", e => {
  const p = pos(e);
  if (bhMode) { holes.push({ x: p.x, y: p.y, mass: 160, r: 13 }); life.holesCreated++; if (160 > life.maxHoleMass) life.maxHoleMass = 160; unlock("event-horizon"); bhMode = false; ui.bhBtn.classList.remove("active"); return; }
  drag = { last: p, vx: 0, vy: 0, t: performance.now() };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", e => {
  if (!drag) return;
  const p = pos(e), now = performance.now(), dtm = Math.max(now - drag.t, 1);
  drag.vx = (p.x - drag.last.x) / dtm * 16; drag.vy = (p.y - drag.last.y) / dtm * 16;
  const n = Math.max(1, Math.round(parseFloat(ui.brush.value) / 3));
  for (let i = 0; i < n; i++) spawn(ui.particleType.value, p.x + (Math.random() - 0.5) * ui.brush.value, p.y + (Math.random() - 0.5) * ui.brush.value, drag.vx * 0.15, drag.vy * 0.15);
  drag.last = p; drag.t = now;
});
canvas.addEventListener("pointerup", e => {
  if (!drag) return;
  for (let i = 0; i < 6; i++) spawn(ui.particleType.value, drag.last.x, drag.last.y, drag.vx * (0.5 + Math.random() * 0.4), drag.vy * (0.5 + Math.random() * 0.4));
  drag = null;
});

/* ---------- Controls ---------- */
function syncLabels() {
  ui.gVal.textContent = ui.gravity.value; ui.eVal.textContent = ui.electro.value;
  ui.tVal.textContent = ui.temp.value; ui.tsVal.textContent = ui.timescale.value + "x"; ui.bVal.textContent = ui.brush.value;
}
["gravity","electro","temp","timescale","brush"].forEach(id => ui[id].addEventListener("input", syncLabels));
ui.preset.addEventListener("change", () => {
  const v = ui.preset.value; if (!v || !PRESETS[v]) return;
  PRESETS[v](); presetsRun.add(v); localStorage.setItem("hwgame_presets_v1", JSON.stringify([...presetsRun]));
  if (presetsRun.size >= 3) unlock("creator");
  showToast("Preset loaded: " + ui.preset.options[ui.preset.selectedIndex].text);
});
ui.pauseBtn.addEventListener("click", () => { paused = !paused; ui.pauseBtn.textContent = paused ? "Resume" : "Pause"; });
ui.clearBtn.addEventListener("click", () => { particles = []; holes = []; flashes = []; stats = freshStats(); showToast("Sandbox cleared"); });
ui.bhBtn.addEventListener("click", () => { bhMode = !bhMode; ui.bhBtn.classList.toggle("active", bhMode); showToast(bhMode ? "Click the canvas to place a black hole" : "Black hole mode off"); });
ui.journeyBtn.addEventListener("click", () => { renderJourney(); document.getElementById("journeyPanel").classList.toggle("open"); document.getElementById("profilePanel").classList.remove("open"); });
ui.profileBtn.addEventListener("click", () => { document.getElementById("profilePanel").classList.toggle("open"); document.getElementById("journeyPanel").classList.remove("open"); });
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => document.getElementById(b.dataset.close).classList.remove("open")));

/* ---------- Views: live Supabase Auth, demo entry, profile ---------- */
// DEPLOY block is filled in index.html (window.HWGAME_DEPLOY) with the
// shared project URL, the game function URL, and the public publishable
// key (public by design, same key the sibling shells ship). If DEPLOY is
// missing or live is false, the shell runs in demo mode and says so.
const DEPLOY = window.HWGAME_DEPLOY || { live: false };
const SUPABASE_URL = DEPLOY.supabaseUrl || "";
const API = DEPLOY.api || "";
const PUBLISHABLE_KEY = DEPLOY.publishableKey || "";
let session = null;
try { session = JSON.parse(sessionStorage.getItem("hwgame-session") || "null"); } catch (e) { session = null; }
function saveSession(x) { session = x; try { x ? sessionStorage.setItem("hwgame-session", JSON.stringify(x)) : sessionStorage.removeItem("hwgame-session"); } catch (e) {} }
function authFetch(path, body) {
  const headers = { "apikey": PUBLISHABLE_KEY, "Content-Type": "application/json" };
  return fetch(SUPABASE_URL + "/auth/v1" + path, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined })
    .then(r => r.json().then(j => ({ ok: r.ok, status: r.status, body: j })));
}
function apiFetch(path, method, body) {
  return fetch(API + path, { method: method || "GET", headers: { "Authorization": "Bearer " + (session && session.access_token), "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
    .then(r => r.json().then(j => ({ ok: r.ok, status: r.status, body: j })).catch(() => ({ ok: r.ok, status: r.status, body: {} })));
}
function serverCounters() {
  return {
    spawned: life.spawned, collisions: life.collisions, annihilations: life.annihilations,
    eaten: life.eaten, maxOnScreen: life.maxOnScreen, maxPhotons: life.maxPhotons,
    maxHoleMass: life.maxHoleMass, holesCreated: life.holesCreated,
    strangeSpawned: ach["strange-bedfellows"] ? 1 : 0,
    slowSeconds: Math.round(life.slowSeconds), coldSeconds: Math.round(life.coldSeconds),
    orbitSeconds: ach["stable-orbit"] ? 5 : 0, presetsRun: presetsRun.size,
    flag_big_bang: ach["big-bang"] ? 1 : 0, flag_chain_reaction: ach["chain-reaction"] ? 1 : 0,
    flag_hot_stuff: ach["hot-stuff"] ? 1 : 0, flag_survivor: ach["survivor"] ? 1 : 0
  };
}
let syncTimer = null, syncBusy = false;
function applyServerJourney(data) {
  if (!data || !Array.isArray(data.achievements)) return;
  let changed = false;
  for (const a of data.achievements) if (a.earned && !ach[a.id]) { ach[a.id] = a.earnedAt ? Date.parse(a.earnedAt) : Date.now(); changed = true; }
  if (changed) { localStorage.setItem("hwgame_ach_v1", JSON.stringify(ach)); renderJourney(); }
}
function syncProgress() {
  if (!session || syncBusy || !DEPLOY.live) return;
  syncBusy = true;
  apiFetch("/api/progress", "POST", { counters: serverCounters() })
    .then(res => { if (res.ok) applyServerJourney(res.body); })
    .catch(() => {})
    .finally(() => { syncBusy = false; });
}
const loginView = document.getElementById("loginView"), gameView = document.getElementById("gameView");
function enterGame(name, email) {
  loginView.style.display = "none"; gameView.style.display = "flex";
  document.getElementById("profName").textContent = name || "Hayden";
  document.getElementById("profEmail").textContent = email || "";
  document.getElementById("profAvatar").textContent = (name || "H").trim().split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase();
  const inp = document.getElementById("profNameInput"); if (name && !name.includes("(demo)")) inp.value = name;
  resize(); PRESETS.nebula();
  if (session && DEPLOY.live) {
    apiFetch("/api/journey").then(res => { if (res.ok) applyServerJourney(res.body); }).catch(() => {});
    syncProgress();
    clearInterval(syncTimer); syncTimer = setInterval(syncProgress, 20000);
  }
}
function loadProfileAndEnter(sess) {
  apiFetch("/api/profile").then(res => {
    if (res.ok) enterGame(res.body.displayName || (sess.user && sess.user.email) || "Hayden", res.body.email || (sess.user && sess.user.email) || "");
    else if (res.status === 503) { enterGame((sess.user && sess.user.email) || "Hayden", sess.user && sess.user.email); showToast("Signed in. Server progress storage is still deploying, progress saves on this device for now."); }
    else enterGame((sess.user && sess.user.email) || "Hayden", sess.user && sess.user.email);
  }).catch(() => enterGame((sess.user && sess.user.email) || "Hayden", sess.user && sess.user.email));
}
document.getElementById("demoBtn").addEventListener("click", () => { saveSession(null); enterGame("Hayden (demo)", "Demo mode - progress saves on this device only"); });
document.getElementById("loginForm").addEventListener("submit", e => {
  e.preventDefault();
  const msg = document.getElementById("loginMsg");
  if (!DEPLOY.live) { msg.textContent = "Live sign-in is not configured in this copy. Use Play demo below."; return; }
  msg.textContent = "Signing in...";
  authFetch("/token?grant_type=password", { email: document.getElementById("email").value.trim(), password: document.getElementById("password").value })
    .then(res => {
      if (res.ok && res.body.access_token) { saveSession(res.body); msg.textContent = ""; loadProfileAndEnter(res.body); }
      else msg.textContent = "Sign-in failed: " + ((res.body && (res.body.error_description || res.body.msg || res.body.error)) || "check your email and password.");
    })
    .catch(() => { msg.textContent = "Sign-in could not reach the HaydenWorks account service. Demo play still works below."; });
});
document.getElementById("forgotBtn").addEventListener("click", () => {
  const msg = document.getElementById("loginMsg");
  const email = document.getElementById("email").value.trim();
  if (!DEPLOY.live) { msg.textContent = "Live sign-in is not configured in this copy."; return; }
  if (!email) { msg.textContent = "Enter your email above first, then tap Forgot password."; return; }
  authFetch("/recover", { email, redirect_to: window.location.origin + window.location.pathname })
    .then(res => { msg.textContent = res.ok ? "Password reset email sent. It sets the password for every HaydenWorks app on this account." : "Reset failed: " + ((res.body && (res.body.msg || res.body.error)) || "try again."); })
    .catch(() => { msg.textContent = "Reset could not reach the account service."; });
});
document.querySelectorAll(".pw-toggle").forEach(btn => btn.addEventListener("click", () => {
  const f = document.getElementById(btn.dataset.target);
  f.type = f.type === "password" ? "text" : "password";
  btn.textContent = f.type === "password" ? "Show" : "Hide";
}));
document.getElementById("saveProfileBtn").addEventListener("click", () => {
  const n = document.getElementById("profNameInput").value.trim();
  if (!n) return;
  localStorage.setItem("hwgame_name", n); document.getElementById("profName").textContent = n;
  if (session && DEPLOY.live) {
    apiFetch("/api/profile", "PATCH", { displayName: n }).then(res => showToast(res.ok ? "Profile saved" : "Saved on this device. Server profile storage is still deploying.")).catch(() => showToast("Saved on this device"));
  } else showToast("Profile saved on this device");
});
const signOutBtn = document.getElementById("signOutBtn");
if (signOutBtn) signOutBtn.addEventListener("click", () => {
  if (session && DEPLOY.live) authFetch("/logout", {}).catch(() => {});
  saveSession(null); clearInterval(syncTimer); window.location.reload();
});
const savedName = localStorage.getItem("hwgame_name"); if (savedName) document.getElementById("profNameInput").value = savedName;
// Live-services check through the shell itself: if the game function does
// not answer /api/config, the login card says so plainly instead of
// silently behaving like a demo (SuiterStays DEPLOY lesson, 2026-12-04).
if (DEPLOY.live) {
  fetch(API + "/api/config").then(r => r.json()).then(j => {
    if (!j || j.surface !== "game") document.getElementById("loginMsg").textContent = "Live game services are still deploying. Demo play works now, sign-in opens when deployment lands.";
  }).catch(() => { document.getElementById("loginMsg").textContent = "Live game services are still deploying. Demo play works now, sign-in opens when deployment lands."; });
  if (session && session.access_token) loadProfileAndEnter(session);
} else {
  document.getElementById("loginMsg").textContent = "This copy is not connected to live services. Demo play works, progress saves on this device only.";
}

syncLabels(); renderJourney(); resize(); requestAnimationFrame(loop);
