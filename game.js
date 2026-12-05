"use strict";
/* HWGame - secret particle physics sandbox. Sandbox Game Mode v2.
   Three views in one sandbox: Particle, Molecular, Macro. Each view
   keeps its own scene (particles/atoms/bodies are stored per view and
   restored on switch back, so flipping views never loses your work).
   Auth: shared Supabase project fafowzslfscgtahqokpu (same HaydenWorks
   account as HWHQ, Client Hub, Affiliate Hub). Journey, achievements,
   and profile persist server-side through the Edge Function `game`
   when signed in; signed-out demo play keeps progress on this device. */

/* ---------- Particle view data ---------- */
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

/* ---------- Molecular view data (CPK-ish colors, valence caps) ---------- */
const ATOMS = {
  H:  { sym: "H",  name: "Hydrogen", color: "#f4f7fd", r: 6,  mass: 1,  valence: 1 },
  C:  { sym: "C",  name: "Carbon",   color: "#9aa7b8", r: 8,  mass: 12, valence: 4 },
  N:  { sym: "N",  name: "Nitrogen", color: "#5b7fff", r: 8,  mass: 14, valence: 3 },
  O:  { sym: "O",  name: "Oxygen",   color: "#ff5252", r: 8,  mass: 16, valence: 2 },
  Na: { sym: "Na", name: "Sodium",   color: "#b388ff", r: 10, mass: 23, valence: 1 },
  Cl: { sym: "Cl", name: "Chlorine", color: "#3ddc84", r: 10, mass: 35, valence: 1 }
};
const MAXA = 500;
/* Known molecules keyed by composition signature (elements alphabetical
   with counts), because display order varies: salt is NaCl, not the
   Hill-ordered ClNa, and ammonia is NH3, not H3N. Value: [display, name]. */
function sigFor(counts) {
  return Object.keys(counts).sort().map(k => k + counts[k]).join("");
}
const KNOWN_MOLECULES = {
  "H2": ["H2", "Hydrogen gas"], "O2": ["O2", "Oxygen gas"], "N2": ["N2", "Nitrogen gas"],
  "H2O1": ["H2O", "Water"], "C1O2": ["CO2", "Carbon dioxide"], "C1H4": ["CH4", "Methane"],
  "Cl1Na1": ["NaCl", "Table salt"], "H3N1": ["NH3", "Ammonia"], "Cl1H1": ["HCl", "Hydrochloric acid"]
};
/* Hill system formula: C first, H second, then alphabetical. */
function formulaFor(counts) {
  const keys = Object.keys(counts);
  const order = [];
  if (counts.C) order.push("C");
  if (counts.H) order.push("H");
  keys.filter(k => k !== "C" && k !== "H").sort().forEach(k => order.push(k));
  return order.map(k => k + (counts[k] > 1 ? counts[k] : "")).join("");
}
/* Pure: find bonded clusters (size 2+) and name the known ones.
   atomList items need an index identity; bondList items are {a, b}
   holding references into atomList. Returns [{ids, formula, name}]. */
function detectMolecules(atomList, bondList) {
  const idx = new Map(); atomList.forEach((a, i) => idx.set(a, i));
  const adj = atomList.map(() => []);
  for (const b of bondList) {
    const i = idx.get(b.a), j = idx.get(b.b);
    if (i === undefined || j === undefined || i === j) continue;
    adj[i].push(j); adj[j].push(i);
  }
  const seen = new Array(atomList.length).fill(false), out = [];
  for (let s = 0; s < atomList.length; s++) {
    if (seen[s] || !adj[s].length) continue;
    const comp = [], stack = [s]; seen[s] = true;
    while (stack.length) { const i = stack.pop(); comp.push(i); for (const j of adj[i]) if (!seen[j]) { seen[j] = true; stack.push(j); } }
    if (comp.length < 2) continue;
    const counts = {};
    comp.forEach(i => { const e = atomList[i].elem; counts[e] = (counts[e] || 0) + 1; });
    const known = KNOWN_MOLECULES[sigFor(counts)];
    const formula = known ? known[0] : formulaFor(counts);
    out.push({ ids: comp.map(i => atomList[i].id).sort((x, y) => x - y), formula, name: known ? known[1] : formula, size: comp.length });
  }
  return out;
}

/* ---------- Macro view data ---------- */
const MATERIALS = {
  sand:   { name: "Sand",       glyph: "Sa", color: "#e0c084", r: 5,  mass: 0.6, rest: 0.05, fric: 0.55, gscale: 1 },
  water:  { name: "Water Drop", glyph: "~",  color: "#3fa7ff", r: 7,  mass: 0.8, rest: 0.35, fric: 0.08, gscale: 1 },
  rubber: { name: "Rubber Ball",glyph: "O",  color: "#ff5e8a", r: 11, mass: 1.2, rest: 0.92, fric: 0.25, gscale: 1 },
  metal:  { name: "Metal Ball", glyph: "M",  color: "#9aa7b8", r: 10, mass: 8,   rest: 0.25, fric: 0.3,  gscale: 1 },
  ice:    { name: "Ice Cube",   glyph: "Ic", color: "#bfe9ff", r: 11, mass: 1.5, rest: 0.15, fric: 0.06, gscale: 1, breakable: true, hp: 14 },
  wood:   { name: "Wood Block", glyph: "W",  color: "#b07a45", r: 12, mass: 0.7, rest: 0.3,  fric: 0.45, gscale: 0.35, breakable: true, hp: 20 },
  boulder:{ name: "Boulder",    glyph: "B",  color: "#6b7686", r: 16, mass: 20,  rest: 0.1,  fric: 0.4,  gscale: 1 }
};
const MAXB = 420;
/* Pure: one body against the floor. Returns impact speed (0 if none). */
function macroFloorHit(b, floorY) {
  if (b.y + b.r <= floorY) return 0;
  b.y = floorY - b.r;
  let impact = 0;
  if (b.vy > 0) {
    impact = b.vy;
    b.vy = -b.vy * b.rest;
    if (Math.abs(b.vy) < 0.4) b.vy = 0;
  }
  b.vx *= Math.max(0, 1 - b.fric * 0.45);
  if (Math.abs(b.vx) < 0.02) b.vx = 0;
  return impact;
}

/* ---------- Particle Bank catalog (per view) ---------- */
const BANK = {
  particle: [
    { id: "proton",      name: "Proton",       cat: "Matter",    glyph: "p+", color: "#ff6b5e", kind: "spawn", type: "proton" },
    { id: "neutron",     name: "Neutron",      cat: "Matter",    glyph: "n",  color: "#c9d4e3", kind: "spawn", type: "neutron" },
    { id: "electron",    name: "Electron",     cat: "Matter",    glyph: "e-", color: "#1fe2ff", kind: "spawn", type: "electron" },
    { id: "photon",      name: "Photon",       cat: "Matter",    glyph: "ph", color: "#ffe066", kind: "spawn", type: "photon" },
    { id: "antiproton",  name: "Anti-proton",  cat: "Antimatter",glyph: "p-", color: "#b388ff", kind: "spawn", type: "antiproton" },
    { id: "antielectron",name: "Anti-electron",cat: "Antimatter",glyph: "e+", color: "#ff8ae2", kind: "spawn", type: "antielectron" },
    { id: "strange",     name: "Strange",      cat: "Exotic",    glyph: "s",  color: "#3ddc84", kind: "spawn", type: "strange" },
    { id: "blackhole",   name: "Black Hole",   cat: "Tools",     glyph: "●",  color: "#d7b36a", kind: "tool", tool: "blackhole" },
    { id: "eraser",      name: "Eraser",       cat: "Tools",     glyph: "X",  color: "#ff5252", kind: "tool", tool: "eraser" }
  ],
  molecular: [
    { id: "H",  name: "Hydrogen", cat: "Atoms", glyph: "H",  color: "#f4f7fd", kind: "spawn", type: "H" },
    { id: "C",  name: "Carbon",   cat: "Atoms", glyph: "C",  color: "#9aa7b8", kind: "spawn", type: "C" },
    { id: "N",  name: "Nitrogen", cat: "Atoms", glyph: "N",  color: "#5b7fff", kind: "spawn", type: "N" },
    { id: "O",  name: "Oxygen",   cat: "Atoms", glyph: "O",  color: "#ff5252", kind: "spawn", type: "O" },
    { id: "Na", name: "Sodium",   cat: "Atoms", glyph: "Na", color: "#b388ff", kind: "spawn", type: "Na" },
    { id: "Cl", name: "Chlorine", cat: "Atoms", glyph: "Cl", color: "#3ddc84", kind: "spawn", type: "Cl" },
    { id: "breakbonds", name: "Break Bonds", cat: "Tools", glyph: "><", color: "#ffe066", kind: "tool", tool: "breakbonds" },
    { id: "eraser",     name: "Eraser",      cat: "Tools", glyph: "X",  color: "#ff5252", kind: "tool", tool: "eraser" }
  ],
  macro: [
    { id: "sand",    name: "Sand",        cat: "Materials", glyph: "Sa", color: "#e0c084", kind: "spawn", type: "sand" },
    { id: "water",   name: "Water Drop",  cat: "Materials", glyph: "~",  color: "#3fa7ff", kind: "spawn", type: "water" },
    { id: "rubber",  name: "Rubber Ball", cat: "Materials", glyph: "O",  color: "#ff5e8a", kind: "spawn", type: "rubber" },
    { id: "metal",   name: "Metal Ball",  cat: "Materials", glyph: "M",  color: "#9aa7b8", kind: "spawn", type: "metal" },
    { id: "ice",     name: "Ice Cube",    cat: "Materials", glyph: "Ic", color: "#bfe9ff", kind: "spawn", type: "ice" },
    { id: "wood",    name: "Wood Block",  cat: "Materials", glyph: "W",  color: "#b07a45", kind: "spawn", type: "wood" },
    { id: "boulder", name: "Boulder",     cat: "Materials", glyph: "B",  color: "#6b7686", kind: "spawn", type: "boulder" },
    { id: "gust",    name: "Gust Push",   cat: "Tools", glyph: ">>", color: "#1fe2ff", kind: "tool", tool: "gust" },
    { id: "eraser",  name: "Eraser",      cat: "Tools", glyph: "X",  color: "#ff5252", kind: "tool", tool: "eraser" }
  ]
};
const BANK_CATS = {
  particle: ["All", "Matter", "Antimatter", "Exotic", "Tools"],
  molecular: ["All", "Atoms", "Tools"],
  macro: ["All", "Materials", "Tools"]
};

/* ---------- Canvas ---------- */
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
["viewSel","preset","gravity","electro","temp","timescale","brush","trails","labels","pauseBtn","clearBtn","journeyBtn","profileBtn","hud","molHud","toast","gVal","eVal","tVal","tsVal","bVal","electroGrp","bankBtn","bankOverlay","bankClose","bankCat","bankSearch","bankGrid","curGlyph","curName"].forEach(id => ui[id] = document.getElementById(id));

/* ---------- State: one scene per view, restored on switch ---------- */
let view = "particle";
let particles = [], holes = [], flashes = [];
let atoms = [], bonds = [], countedMol = new Set();
let bodies = [];
let scenes = { particle: null, molecular: null, macro: null };
let paused = false, frame = 0, lastT = performance.now(), fps = 60;
let atomSeq = 1, bodySeq = 1;
let brush = { particle: "proton", molecular: "H", macro: "sand" };
function currentItem() { return BANK[view].find(i => i.id === brush[view]) || BANK[view][0]; }
function saveScene() {
  if (view === "particle") scenes.particle = { particles, holes, flashes };
  else if (view === "molecular") scenes.molecular = { atoms, bonds, flashes, countedMol };
  else scenes.macro = { bodies, flashes };
}
function loadScene(v) {
  const s = scenes[v];
  if (v === "particle") { particles = s ? s.particles : []; holes = s ? s.holes : []; flashes = s ? s.flashes : []; }
  else if (v === "molecular") { atoms = s ? s.atoms : []; bonds = s ? s.bonds : []; flashes = s ? s.flashes : []; countedMol = s ? s.countedMol : new Set(); }
  else { bodies = s ? s.bodies : []; flashes = s ? s.flashes : []; }
  return !!s;
}
let stats = freshStats();
let life = { spawned: 0, collisions: 0, annihilations: 0, eaten: 0, maxOnScreen: 0, maxPhotons: 0, maxHoleMass: 0, holesCreated: 0, slowSeconds: 0, coldSeconds: 0,
             moleculesBuilt: 0, waterBuilt: 0, bondsFormed: 0, bodiesBroken: 0, viewsVisited: 1 };
function freshStats() {
  return { spawned: 0, collisions: 0, annihilations: 0, eaten: 0, collisionTimes: [], burstStart: 0, burstCount: 0, slowTime: 0, maxTempSeen: false, orbitTime: 0 };
}

/* ---------- Journey / achievements ---------- */
/* The first 22 milestones are the canonical v1 set (ids and order match
   the server catalog). The last 5 are Sandbox Game Mode v2 additions,
   appended with new ids only; they unlock locally now and sync once the
   server catalog gains them (follow-up push, see README). */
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
  [6,"singularity","Singularity","Hold 1,000 particles on screen at once",100],
  // Sandbox Game Mode v2 additions (appended ids)
  [3,"first-molecule","First Molecule","Build your first bonded molecule in Molecular view",100],
  [4,"water-maker","Water Maker","Build a water molecule (H2O) in Molecular view",100],
  [5,"demolition","Demolition","Break 10 ice or wood bodies in Macro view",100],
  [6,"architect","Architect","Build 10 molecules in Molecular view",100],
  [6,"triple-threat","Triple Threat","Play in all three views: Particle, Molecular, and Macro",100]
];
const WORLDS = ["First Light","Forces at Play","Collision Course","Antimatter","Gravity Wells","Singularity"];
let ach = {};
try { ach = JSON.parse(localStorage.getItem("hwgame_ach_v1") || "{}"); } catch (e) { ach = {}; }
let presetsRun = new Set(JSON.parse(localStorage.getItem("hwgame_presets_v1") || "[]"));
let visitedViews = new Set(JSON.parse(localStorage.getItem("hwgame_views_v2") || "[\"particle\"]"));
life.viewsVisited = visitedViews.size;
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

/* ---------- Spawning: Particle view ---------- */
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

/* ---------- Spawning: Molecular view ---------- */
function spawnAtom(elem, x, y, vx, vy) {
  if (atoms.length >= MAXA) { const old = atoms.shift(); bonds = bonds.filter(b => b.a !== old && b.b !== old); }
  const t = ATOMS[elem];
  const a = { kind: "atom", elem, x, y, vx: vx || 0, vy: vy || 0, r: t.r, mass: t.mass, color: t.color, id: atomSeq++ };
  atoms.push(a);
  return a;
}
function bondCount(a) { let n = 0; for (const b of bonds) if (b.a === a || b.b === a) n++; return n; }
function alreadyBonded(a, b) { return bonds.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a)); }
function canBond(a, b) {
  return a !== b && !alreadyBonded(a, b) &&
    bondCount(a) < ATOMS[a.elem].valence && bondCount(b) < ATOMS[b.elem].valence;
}
function addBond(a, b) {
  bonds.push({ a, b, rest: a.r + b.r + 3 });
  life.bondsFormed++;
}

/* ---------- Spawning: Macro view ---------- */
function spawnBody(mat, x, y, vx, vy) {
  if (bodies.length >= MAXB) bodies.splice(0, bodies.length - MAXB + 1);
  const t = MATERIALS[mat];
  const b = { kind: "body", mat, x, y, vx: vx || 0, vy: vy || 0, r: t.r, mass: t.mass, rest: t.rest,
              fric: t.fric, gscale: t.gscale, color: t.color, hp: t.hp || Infinity, melt: 0,
              angle: Math.random() * 0.6 - 0.3, id: bodySeq++ };
  bodies.push(b);
  return b;
}
function breakBody(b, why) {
  bodies = bodies.filter(x => x !== b);
  flashes.push({ x: b.x, y: b.y, r: 6, life: 1 });
  life.bodiesBroken++;
  if (life.bodiesBroken >= 10) unlock("demolition");
}

/* ---------- Presets per view ---------- */
const PRESETS = {
  particle: {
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
  },
  molecular: {
    emptyLab() { atoms = []; bonds = []; countedMol = new Set(); },
    waterkit() {
      atoms = []; bonds = []; countedMol = new Set();
      for (let i = 0; i < 60; i++) spawnAtom("H", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6);
      for (let i = 0; i < 30; i++) spawnAtom("O", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6);
    },
    greenhouse() {
      atoms = []; bonds = []; countedMol = new Set();
      for (let i = 0; i < 18; i++) spawnAtom("C", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
      for (let i = 0; i < 44; i++) spawnAtom("O", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
      for (let i = 0; i < 16; i++) spawnAtom("H", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
    },
    saltacid() {
      atoms = []; bonds = []; countedMol = new Set();
      for (let i = 0; i < 25; i++) spawnAtom("Na", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
      for (let i = 0; i < 25; i++) spawnAtom("Cl", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
      for (let i = 0; i < 30; i++) spawnAtom("H", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
    },
    soup() {
      atoms = []; bonds = []; countedMol = new Set();
      const elems = ["H", "H", "C", "N", "O", "O", "Na", "Cl"];
      for (let i = 0; i < 110; i++) spawnAtom(elems[Math.floor(Math.random() * elems.length)], Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8);
      ui.temp.value = 55; syncLabels();
      showToast("Primordial Soup runs warm. Bonds form, heat breaks them.");
    }
  },
  macro: {
    emptyYard() { bodies = []; },
    rain() {
      bodies = [];
      for (let i = 0; i < 70; i++) spawnBody("water", Math.random() * W, Math.random() * H * 0.5, 0, 1 + Math.random() * 2);
      for (let i = 0; i < 22; i++) spawnBody("ice", Math.random() * W, Math.random() * H * 0.4, 0, 1 + Math.random());
      for (let i = 0; i < 10; i++) spawnBody("rubber", Math.random() * W, Math.random() * H * 0.3, (Math.random() - 0.5) * 2, 0);
    },
    demolition() {
      bodies = [];
      const cx = W / 2, floorY = H - 6;
      for (let row = 0; row < 4; row++) for (let colI = -2; colI <= 2; colI++) {
        const mat = (row + colI) % 2 ? "wood" : "ice";
        const t = MATERIALS[mat];
        spawnBody(mat, cx + colI * (t.r * 2 + 2), floorY - t.r - row * (t.r * 2 + 1), 0, 0);
      }
      spawnBody("boulder", cx - 190, floorY - 130, 1.6, 0);
      spawnBody("boulder", cx + 200, floorY - 200, -0.8, 0);
      spawnBody("metal", cx, 60, 0, 0);
    },
    beach() {
      bodies = [];
      for (let i = 0; i < 170; i++) spawnBody("sand", W * 0.15 + Math.random() * W * 0.5, H * 0.35 + Math.random() * H * 0.5, 0, 0.5);
      for (let i = 0; i < 45; i++) spawnBody("water", W * 0.62 + Math.random() * W * 0.3, H * 0.5 + Math.random() * H * 0.4, 0, 0.5);
      spawnBody("rubber", W * 0.8, H * 0.25, -1, 0);
    },
    zerog() {
      bodies = [];
      ui.gravity.value = 0; syncLabels();
      const mats = ["rubber", "metal", "rubber", "ice", "wood", "rubber", "metal", "boulder"];
      mats.forEach((m, i) => spawnBody(m, W * (0.15 + 0.1 * i), H * (0.25 + 0.35 * Math.random()), (Math.random() - 0.5) * 3.4, (Math.random() - 0.5) * 3.4));
      showToast("Zero-G Playground. Gravity is off, everything drifts and bounces.");
    }
  }
};
const VIEW_PRESETS = {
  particle: [["empty", "Empty Space"], ["nebula", "Nebula"], ["orbit", "Orbit"], ["collider", "Collider"], ["antimatter", "Antimatter Rain"], ["feast", "Black Hole Feast"]],
  molecular: [["emptyLab", "Empty Lab"], ["waterkit", "Water Kit"], ["greenhouse", "Greenhouse"], ["saltacid", "Salt and Acid"], ["soup", "Primordial Soup"]],
  macro: [["emptyYard", "Empty Yard"], ["rain", "Rain"], ["demolition", "Demolition"], ["beach", "Beach"], ["zerog", "Zero-G Playground"]]
};
const VIEW_DEFAULT_PRESET = { particle: "nebula", molecular: "waterkit", macro: "demolition" };
function buildPresetOptions() {
  ui.preset.innerHTML = "<option value=''>Choose a preset</option>" +
    VIEW_PRESETS[view].map(([k, label]) => "<option value='" + k + "'>" + label + "</option>").join("");
}
function runPreset(key, silent) {
  const fn = PRESETS[view] && PRESETS[view][key];
  if (!fn) return;
  fn();
  presetsRun.add(view + ":" + key);
  localStorage.setItem("hwgame_presets_v1", JSON.stringify([...presetsRun]));
  if (presetsRun.size >= 3) unlock("creator");
  if (!silent) {
    const opt = VIEW_PRESETS[view].find(([k]) => k === key);
    showToast("Preset loaded: " + (opt ? opt[1] : key));
  }
}

/* ---------- Shared physics helpers ---------- */
/* Impulse + positional separation for two round entities.
   Returns the closing speed if an impulse was applied, else 0. */
function bouncePair(p, q, rest) {
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01;
  const nx = dx / d, ny = dy / d, rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
  if (rel <= 0) return 0;
  const imp = rel * rest, tm = p.mass + q.mass;
  p.vx -= nx * imp * (2 * q.mass / tm); p.vy -= ny * imp * (2 * q.mass / tm);
  q.vx += nx * imp * (2 * p.mass / tm); q.vy += ny * imp * (2 * p.mass / tm);
  const sep = (p.r + q.r - d) / 2 + 0.1;
  if (sep > 0) { p.x -= nx * sep; p.y -= ny * sep; q.x += nx * sep; q.y += ny * sep; }
  return rel;
}
/* Ambient achievement checks shared by all three views. */
function checkAmbient(dt) {
  const temp = parseFloat(ui.temp.value), ts = parseFloat(ui.timescale.value);
  if (ts < 0.25 && !paused) { stats.slowTime += dt; life.slowSeconds += dt; if (stats.slowTime > 60) unlock("slow-mo"); }
  if (temp >= 99.9) unlock("hot-stuff");
  if (temp <= 0.1) { stats._cold = (stats._cold || 0) + dt; if (stats._cold > (life.coldSeconds || 0)) life.coldSeconds = stats._cold; if (stats._cold > 5) unlock("absolute-zero"); } else stats._cold = 0;
}

/* ---------- Physics: Particle view (v1 engine) ---------- */
function stepParticle(dt) {
  const G = parseFloat(ui.gravity.value), E = parseFloat(ui.electro.value);
  const temp = parseFloat(ui.temp.value), ts = parseFloat(ui.timescale.value);
  const cell = 28, grid = new Map();
  const key = (x, y) => Math.floor(x / cell) + ":" + Math.floor(y / cell);
  particles.forEach((p, i) => { const k = key(p.x, p.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });

  const dead = new Set();
  for (let i = 0; i < particles.length; i++) {
    if (dead.has(i)) continue;
    const p = particles[i];
    for (const h of holes) {
      const dx = h.x - p.x, dy = h.y - p.y, d2 = dx * dx + dy * dy + 40, d = Math.sqrt(d2);
      const f = (0.09 * h.mass * (0.4 + G)) / d2;
      p.vx += dx / d * f * 16 * dt; p.vy += dy / d * f * 16 * dt;
      if (d < h.r + p.r) { dead.add(i); h.mass += p.mass * 2; life.eaten++; if (h.mass > life.maxHoleMass) life.maxHoleMass = h.mass; h.r = Math.min(46, 8 + Math.sqrt(h.mass) * 1.15); stats.eaten++;
        if (stats.eaten >= 100) unlock("well-fed"); if (h.mass > 300) unlock("heavyweight"); break; }
      if (d < h.r * 7 && d > h.r + 4) { stats.orbitTime += dt / 60; if (stats.orbitTime > 5) unlock("stable-orbit"); }
    }
    if (dead.has(i)) continue;
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
    for (let gx = cx - 2; gx <= cx + 2; gx++) for (let gy = cy - 2; gy <= cy + 2; gy++) {
      const bucket = grid.get(gx + ":" + gy); if (!bucket) continue;
      for (const j of bucket) {
        if (j <= i || dead.has(j)) continue;
        const q = particles[j], dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 > 56 * 56 || d2 === 0) continue;
        const d = Math.sqrt(d2);
        if (E > 0 && p.charge && q.charge && !p.photon && !q.photon) {
          const f = -E * 0.012 * p.charge * q.charge / Math.max(d2, 36);
          const fx = dx / d * f, fy = dy / d * f;
          p.vx += fx / p.mass * 16 * dt; p.vy += fy / p.mass * 16 * dt;
          q.vx -= fx / q.mass * 16 * dt; q.vy -= fy / q.mass * 16 * dt;
        }
        if (G > 0 && d2 < 50 * 50 && !p.photon && !q.photon) {
          const f = G * 0.00035 * p.mass * q.mass / Math.max(d2, 25);
          p.vx += dx / d * f * 16 * dt; p.vy += dy / d * f * 16 * dt;
          q.vx -= dx / d * f * 16 * dt; q.vy -= dy / d * f * 16 * dt;
        }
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
          } else if (bouncePair(p, q, 0.92) > 0) {
            stats.collisions++; life.collisions++;
            stats.collisionTimes.push(performance.now());
            unlock("first-collision");
            if (stats.collisions >= 1000) unlock("kinetic");
          }
        }
      }
    }
    if (!p.photon) {
      const j = temp * 0.006;
      p.vx += (Math.random() - 0.5) * j * 16 * dt; p.vy += (Math.random() - 0.5) * j * 16 * dt;
      const damp = p.type === "electron" ? 0.999 : 0.9985;
      p.vx *= damp; p.vy *= damp;
    } else {
      const s = Math.hypot(p.vx, p.vy) || 1; p.vx = p.vx / s * 3.2; p.vy = p.vy / s * 3.2;
      if (Math.random() < 0.002) dead.add(i);
    }
    p.x += p.vx * dt * ts * 1.6; p.y += p.vy * dt * ts * 1.6;
    if (p.x < p.r) { p.x = p.r; p.vx = Math.abs(p.vx); } if (p.x > W - p.r) { p.x = W - p.r; p.vx = -Math.abs(p.vx); }
    if (p.y < p.r) { p.y = p.r; p.vy = Math.abs(p.vy); } if (p.y > H - p.r) { p.y = H - p.r; p.vy = -Math.abs(p.vy); }
    if (performance.now() - p.born > 60000) unlock("survivor");
  }
  if (dead.size) particles = particles.filter((_, i) => !dead.has(i));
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

/* ---------- Physics: Molecular view ---------- */
function breakBondsOf(a) { bonds = bonds.filter(b => b.a !== a && b.b !== a); }
function stepMolecular(dt) {
  const temp = parseFloat(ui.temp.value), G = parseFloat(ui.gravity.value), ts = parseFloat(ui.timescale.value);
  // Bond springs: pull bonded atoms toward rest length, damp stretch.
  for (const b of bonds) {
    const dx = b.b.x - b.a.x, dy = b.b.y - b.a.y, d = Math.hypot(dx, dy) || 0.01;
    const nx = dx / d, ny = dy / d, diff = d - b.rest;
    const f = diff * 0.012 * dt;
    b.a.vx += nx * f / Math.sqrt(b.a.mass) * 10; b.a.vy += ny * f / Math.sqrt(b.a.mass) * 10;
    b.b.vx -= nx * f / Math.sqrt(b.b.mass) * 10; b.b.vy -= ny * f / Math.sqrt(b.b.mass) * 10;
  }
  // Heat and over-stretch break bonds.
  if (bonds.length) bonds = bonds.filter(b => {
    const d = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y);
    if (d > b.rest * 2.3) return false;
    if (temp > 65 && Math.random() < (temp - 65) * 0.0007 * dt) return false;
    return true;
  });
  // Neighbour pairs: collisions and bond formation.
  const cell = 42, grid = new Map();
  const key = (x, y) => Math.floor(x / cell) + ":" + Math.floor(y / cell);
  atoms.forEach((a, i) => { const k = key(a.x, a.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i], cx = Math.floor(a.x / cell), cy = Math.floor(a.y / cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const bucket = grid.get(gx + ":" + gy); if (!bucket) continue;
      for (const j of bucket) {
        if (j <= i) continue;
        const b = atoms[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        const touch = a.r + b.r;
        if (d > touch + 14 || d === 0) continue;
        const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy);
        if (d < touch) {
          const closing = bouncePair(a, b, 0.9);
          if (closing > 5.5) { breakBondsOf(a); breakBondsOf(b); flashes.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: 4, life: 0.8 }); }
          else if (canBond(a, b) && relSpeed < 1.9) addBond(a, b);
        } else if (canBond(a, b) && relSpeed < 1.4) {
          addBond(a, b);
        }
      }
    }
  }
  // Drift: temperature jitter, a whisper of gravity, damping, walls.
  const jit = temp * 0.004;
  for (const a of atoms) {
    a.vx += (Math.random() - 0.5) * jit * 16 * dt;
    a.vy += (Math.random() - 0.5) * jit * 16 * dt + G * 0.004 * dt;
    a.vx *= 0.996; a.vy *= 0.996;
    a.x += a.vx * dt * ts * 1.6; a.y += a.vy * dt * ts * 1.6;
    if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx); } if (a.x > W - a.r) { a.x = W - a.r; a.vx = -Math.abs(a.vx); }
    if (a.y < a.r) { a.y = a.r; a.vy = Math.abs(a.vy); } if (a.y > H - a.r) { a.y = H - a.r; a.vy = -Math.abs(a.vy); }
  }
  if ((frame % 18) === 0) detectAndCount();
}
function detectAndCount() {
  const found = detectMolecules(atoms, bonds);
  const tally = {};
  for (const m of found) {
    tally[m.name] = (tally[m.name] || 0) + 1;
    const key = m.ids.join(",");
    if (!countedMol.has(key)) {
      countedMol.add(key);
      life.moleculesBuilt++;
      if (m.formula === "H2O") life.waterBuilt++;
    }
  }
  if (life.moleculesBuilt >= 1) unlock("first-molecule");
  if (life.waterBuilt >= 1) unlock("water-maker");
  if (life.moleculesBuilt >= 10) unlock("architect");
  ui.molHud.textContent = found.length
    ? "Molecules: " + Object.keys(tally).map(k => k + " x" + tally[k]).join("  -  ")
    : "Molecules: none yet. Drift compatible atoms together slowly to bond them.";
  // Name labels ride on the clusters themselves in drawMolecular via this cache.
  detectAndCount._found = found;
}

/* ---------- Physics: Macro view ---------- */
function damageBody(b, amount, byBoulder) {
  if (!MATERIALS[b.mat].breakable) return;
  b.hp -= amount;
  if (b.hp <= 0) breakBody(b, byBoulder ? "boulder" : "impact");
}
function stepMacro(dt) {
  const G = parseFloat(ui.gravity.value), temp = parseFloat(ui.temp.value), ts = parseFloat(ui.timescale.value);
  const floorY = H - 6, grav = G * 0.16;
  for (const b of [...bodies]) {
    // Ice melts at high temperature and becomes a water drop.
    if (b.mat === "ice" && temp > 55) {
      b.melt += dt;
      if (b.melt > 2.4) {
        b.melt = 0; b.r -= 1;
        if (b.r <= 5) {
          const w = MATERIALS.water;
          b.mat = "water"; b.r = w.r; b.mass = w.mass; b.rest = w.rest; b.fric = w.fric; b.color = w.color; b.hp = Infinity;
          flashes.push({ x: b.x, y: b.y, r: 5, life: 0.7 });
          continue;
        }
      }
    }
    b.vy += grav * b.gscale * dt * ts * 3.2;
    b.vx *= 0.999; b.vy *= 0.999;
    b.x += b.vx * dt * ts * 1.6; b.y += b.vy * dt * ts * 1.6;
    b.angle += b.vx * 0.008 * dt;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * b.rest; }
    if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * b.rest; }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * b.rest; }
    const impact = macroFloorHit(b, floorY);
    if (impact > 10) damageBody(b, impact - 7, false);
  }
  // Pair collisions, two relaxation passes so stacks settle and pile.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.r + b.r;
        if (d === 0 || d >= min) continue;
        const rest = Math.min(a.rest, b.rest);
        const closing = bouncePair(a, b, rest);
        // Tangential friction so piles grip instead of skating.
        const nx = dx / (d || 1), ny = dy / (d || 1);
        const tx = -ny, ty = nx, relT = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
        const fImp = relT * Math.min(a.fric, b.fric) * 0.12, tm = a.mass + b.mass;
        a.vx += tx * fImp * (2 * b.mass / tm); a.vy += ty * fImp * (2 * b.mass / tm);
        b.vx -= tx * fImp * (2 * a.mass / tm); b.vy -= ty * fImp * (2 * a.mass / tm);
        if (pass === 0 && closing > 6) {
          if (a.mat === "boulder") damageBody(b, (closing - 4.5) * 2.2, true);
          if (b.mat === "boulder") damageBody(a, (closing - 4.5) * 2.2, true);
        }
      }
    }
  }
}

/* ---------- Drawing ---------- */
function drawFlashes() {
  for (const f of flashes) {
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29);
    ctx.fillStyle = "rgba(255,224,102," + (f.life * 0.8) + ")"; ctx.fill();
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 2.4, 0, 6.29);
    ctx.strokeStyle = "rgba(179,136,255," + (f.life * 0.6) + ")"; ctx.stroke();
    f.r += 2.6; f.life -= 0.045;
  }
  flashes = flashes.filter(f => f.life > 0);
}
function drawBackground() {
  if (ui.trails.checked) { ctx.fillStyle = "rgba(8,13,24,0.22)"; ctx.fillRect(0, 0, W, H); }
  else { ctx.fillStyle = "#080d18"; ctx.fillRect(0, 0, W, H); }
}
function drawParticle() {
  drawBackground();
  drawFlashes();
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
function drawMolecular() {
  drawBackground();
  ctx.lineWidth = 3; ctx.strokeStyle = "rgba(201,212,227,0.75)";
  for (const b of bonds) { ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(b.b.x, b.b.y); ctx.stroke(); }
  drawFlashes();
  for (const a of atoms) {
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 6.29); ctx.fillStyle = a.color; ctx.fill();
    ctx.fillStyle = "rgba(4,10,20,0.8)"; ctx.font = "bold " + Math.max(8, a.r) + "px Inter,sans-serif";
    ctx.textAlign = "center"; ctx.fillText(a.elem, a.x, a.y + a.r * 0.38); ctx.textAlign = "left";
    if (ui.labels.checked) { ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif"; ctx.fillText(ATOMS[a.elem].name, a.x + a.r + 4, a.y - 4); }
  }
  // Molecule name labels near each detected cluster.
  const found = detectAndCount._found || [];
  ctx.font = "bold 12px Inter,sans-serif"; ctx.fillStyle = "#d7b36a"; ctx.textAlign = "center";
  for (const m of found) {
    let mx = 0, my = 0;
    const byId = new Map(atoms.map(a => [a.id, a]));
    m.ids.forEach(id => { const a = byId.get(id); if (a) { mx += a.x; my += a.y; } });
    mx /= m.ids.length; my /= m.ids.length;
    ctx.fillText(m.name, mx, my - 20);
  }
  ctx.textAlign = "left";
}
function drawMacro() {
  drawBackground();
  const floorY = H - 6;
  ctx.fillStyle = "rgba(120,160,190,0.16)"; ctx.fillRect(0, floorY, W, 6);
  ctx.strokeStyle = "rgba(120,160,190,0.5)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(W, floorY); ctx.stroke();
  drawFlashes();
  for (const b of bodies) {
    ctx.save(); ctx.translate(b.x, b.y);
    if (b.mat === "ice" || b.mat === "wood") {
      ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      const s = b.r * 1.55;
      ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, 3); ctx.fill();
      if (b.mat === "wood") { ctx.strokeStyle = "rgba(60,35,15,0.6)"; ctx.beginPath(); ctx.moveTo(-s / 2 + 3, 0); ctx.lineTo(s / 2 - 3, 0); ctx.stroke(); }
      else { ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.beginPath(); ctx.moveTo(-s / 4, -s / 4); ctx.lineTo(s / 5, s / 5); ctx.stroke(); }
    } else {
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 6.29);
      ctx.fillStyle = b.color; ctx.globalAlpha = b.mat === "water" ? 0.82 : 1; ctx.fill(); ctx.globalAlpha = 1;
      if (b.mat === "boulder") { ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.2, b.r * 0.28, 0, 6.29); ctx.fill(); ctx.beginPath(); ctx.arc(b.r * 0.35, b.r * 0.3, b.r * 0.2, 0, 6.29); ctx.fill(); }
      else if (b.mat !== "sand") { ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.beginPath(); ctx.arc(-b.r * 0.32, -b.r * 0.32, b.r * 0.2, 0, 6.29); ctx.fill(); }
    }
    ctx.restore();
    if (ui.labels.checked) { ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif"; ctx.fillText(MATERIALS[b.mat].name, b.x + b.r + 4, b.y - 4); }
  }
}
function loop(t) {
  const rawDt = Math.min((t - lastT) / 16.7, 3); lastT = t;
  fps = fps * 0.92 + (60 / Math.max(rawDt, 0.01)) * 0.08;
  if (!paused) {
    checkAmbient(Math.min(rawDt, 2));
    if (view === "particle") stepParticle(Math.min(rawDt, 2));
    else if (view === "molecular") stepMolecular(Math.min(rawDt, 2));
    else stepMacro(Math.min(rawDt, 2));
  }
  if (view === "particle") drawParticle();
  else if (view === "molecular") drawMolecular();
  else drawMacro();
  if ((frame++ & 7) === 0) {
    if (view === "particle") ui.hud.textContent = particles.length + " particles - " + Math.round(fps) + " fps - " +
      stats.collisions + " collisions - " + stats.annihilations + " annihilations - " + points() + " pts";
    else if (view === "molecular") ui.hud.textContent = atoms.length + " atoms - " + bonds.length + " bonds - " +
      life.moleculesBuilt + " molecules built - " + Math.round(fps) + " fps - " + points() + " pts";
    else ui.hud.textContent = bodies.length + " bodies - " + life.bodiesBroken + " broken - " +
      Math.round(fps) + " fps - " + points() + " pts";
  }
  requestAnimationFrame(loop);
}

/* ---------- Tools ---------- */
function eraseAt(p) {
  const R = parseFloat(ui.brush.value) * 1.6 + 12;
  if (view === "particle") {
    particles = particles.filter(q => Math.hypot(q.x - p.x, q.y - p.y) > R);
  } else if (view === "molecular") {
    const gone = new Set(atoms.filter(a => Math.hypot(a.x - p.x, a.y - p.y) <= R));
    atoms = atoms.filter(a => !gone.has(a));
    bonds = bonds.filter(b => !gone.has(b.a) && !gone.has(b.b));
  } else {
    bodies = bodies.filter(b => Math.hypot(b.x - p.x, b.y - p.y) > R + b.r * 0.4);
  }
}
function breakBondsAt(p) {
  const R = parseFloat(ui.brush.value) * 1.6 + 12;
  bonds = bonds.filter(b => Math.hypot((b.a.x + b.b.x) / 2 - p.x, (b.a.y + b.b.y) / 2 - p.y) > R);
}
function gustAt(p, dvx, dvy) {
  const R = parseFloat(ui.brush.value) * 4 + 30;
  for (const b of bodies) {
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < R) { const f = (1 - d / R) * 0.09 / Math.sqrt(b.mass); b.vx += dvx * f * 10; b.vy += dvy * f * 10; }
  }
}

/* ---------- Input: spawn, drag, fling, tools ---------- */
let drag = null;
function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function spawnDragAt(p, item, vx, vy, force) {
  const brushR = parseFloat(ui.brush.value);
  if (view === "particle") {
    const n = Math.max(1, Math.round(brushR / 3));
    for (let i = 0; i < n; i++) spawn(item.type, p.x + (Math.random() - 0.5) * brushR, p.y + (Math.random() - 0.5) * brushR, vx * 0.15, vy * 0.15);
  } else if (view === "molecular") {
    if (!force && drag && drag.lastSpawn && Math.hypot(p.x - drag.lastSpawn.x, p.y - drag.lastSpawn.y) < 15) return;
    spawnAtom(item.type, p.x + (Math.random() - 0.5) * 6, p.y + (Math.random() - 0.5) * 6, vx * 0.2, vy * 0.2);
    if (drag) drag.lastSpawn = p;
  } else {
    const t = MATERIALS[item.type];
    if (!force && drag && drag.lastSpawn && Math.hypot(p.x - drag.lastSpawn.x, p.y - drag.lastSpawn.y) < t.r * 1.7) return;
    spawnBody(item.type, p.x, p.y, vx * 0.25, vy * 0.25);
    if (drag) drag.lastSpawn = p;
  }
}
canvas.addEventListener("pointerdown", e => {
  const p = pos(e), item = currentItem();
  if (item.kind === "tool" && item.tool === "blackhole") {
    holes.push({ x: p.x, y: p.y, mass: 160, r: 13 }); life.holesCreated++;
    if (160 > life.maxHoleMass) life.maxHoleMass = 160;
    unlock("event-horizon"); showToast("Black hole placed. Pick another item in the bank when you are done.");
    return;
  }
  drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode: item.kind === "tool" ? item.tool : "spawn", lastSpawn: null };
  canvas.setPointerCapture(e.pointerId);
  if (drag.mode === "eraser") eraseAt(p);
  else if (drag.mode === "breakbonds") breakBondsAt(p);
  else if (drag.mode === "spawn") spawnDragAt(p, item, 0, 0, true);
});
canvas.addEventListener("pointermove", e => {
  if (!drag) return;
  const p = pos(e), now = performance.now(), dtm = Math.max(now - drag.t, 1);
  drag.vx = (p.x - drag.last.x) / dtm * 16; drag.vy = (p.y - drag.last.y) / dtm * 16;
  if (drag.mode === "spawn") spawnDragAt(p, currentItem(), drag.vx, drag.vy, false);
  else if (drag.mode === "eraser") eraseAt(p);
  else if (drag.mode === "breakbonds") breakBondsAt(p);
  else if (drag.mode === "gust") gustAt(p, drag.vx, drag.vy);
  drag.last = p; drag.t = now;
});
canvas.addEventListener("pointerup", e => {
  if (!drag) return;
  if (drag.mode === "spawn" && view === "particle") {
    for (let i = 0; i < 6; i++) spawn(currentItem().type, drag.last.x, drag.last.y, drag.vx * (0.5 + Math.random() * 0.4), drag.vy * (0.5 + Math.random() * 0.4));
  }
  drag = null;
});

/* ---------- Particle Bank popup ---------- */
function updateReadout() {
  const item = currentItem();
  ui.curGlyph.textContent = item.glyph; ui.curGlyph.style.color = item.color;
  ui.curName.textContent = item.name;
}
function buildBankCats() {
  const cur = ui.bankCat.value;
  ui.bankCat.innerHTML = BANK_CATS[view].map(c => "<option value='" + c + "'>" + c + "</option>").join("");
  ui.bankCat.value = BANK_CATS[view].includes(cur) ? cur : "All";
}
function renderBank() {
  const cat = ui.bankCat.value || "All", q = (ui.bankSearch.value || "").trim().toLowerCase();
  const items = BANK[view].filter(i => (cat === "All" || i.cat === cat) && (!q || i.name.toLowerCase().includes(q)));
  ui.bankGrid.innerHTML = items.map(i =>
    "<button type='button' class='tile" + (brush[view] === i.id ? " sel" : "") + "' data-item='" + i.id + "'>" +
    "<span class='tg' style='color:" + i.color + "'>" + i.glyph + "</span><span class='tn'>" + i.name + "</span></button>").join("") ||
    "<p style='color:var(--muted);font-size:13px'>Nothing in the bank matches that search.</p>";
}
function openBank() { buildBankCats(); renderBank(); ui.bankOverlay.classList.add("open"); }
function closeBank() { ui.bankOverlay.classList.remove("open"); }
ui.bankBtn.addEventListener("click", openBank);
ui.bankClose.addEventListener("click", closeBank);
ui.bankCat.addEventListener("change", renderBank);
ui.bankSearch.addEventListener("input", renderBank);
ui.bankGrid.addEventListener("click", e => {
  const tile = e.target.closest("[data-item]"); if (!tile) return;
  brush[view] = tile.dataset.item;
  updateReadout(); closeBank();
  const item = currentItem();
  showToast(item.kind === "tool" ? item.name + " tool selected" : item.name + " brush selected");
});
ui.bankOverlay.addEventListener("click", e => { if (e.target === ui.bankOverlay) closeBank(); });
document.addEventListener("keydown", e => {
  const tag = (e.target && e.target.tagName) || "";
  if (e.key === "Escape") { closeBank(); return; }
  if ((e.key === "b" || e.key === "B") && !/INPUT|TEXTAREA|SELECT/.test(tag)) {
    ui.bankOverlay.classList.contains("open") ? closeBank() : openBank();
  }
});

/* ---------- View switching ---------- */
function switchView(v, silent) {
  if (!BANK[v]) return;
  if (v !== view) saveScene();
  view = v;
  ui.viewSel.value = v;
  const had = loadScene(v);
  visitedViews.add(v);
  localStorage.setItem("hwgame_views_v2", JSON.stringify([...visitedViews]));
  life.viewsVisited = visitedViews.size;
  if (visitedViews.size >= 3) unlock("triple-threat");
  ui.electroGrp.style.display = v === "particle" ? "" : "none";
  ui.molHud.style.display = v === "molecular" ? "block" : "none";
  buildPresetOptions(); buildBankCats(); updateReadout(); closeBank();
  if (!had) runPreset(VIEW_DEFAULT_PRESET[v], true);
  if (v === "molecular") detectAndCount();
  if (!silent) showToast("View: " + v[0].toUpperCase() + v.slice(1) + ". Your other scenes are saved and waiting.");
}
ui.viewSel.addEventListener("change", () => switchView(ui.viewSel.value));

/* ---------- Controls ---------- */
function syncLabels() {
  ui.gVal.textContent = ui.gravity.value; ui.eVal.textContent = ui.electro.value;
  ui.tVal.textContent = ui.temp.value; ui.tsVal.textContent = ui.timescale.value + "x"; ui.bVal.textContent = ui.brush.value;
}
["gravity","electro","temp","timescale","brush"].forEach(id => ui[id].addEventListener("input", syncLabels));
ui.preset.addEventListener("change", () => { const v = ui.preset.value; if (v) runPreset(v); });
ui.pauseBtn.addEventListener("click", () => { paused = !paused; ui.pauseBtn.textContent = paused ? "Resume" : "Pause"; });
ui.clearBtn.addEventListener("click", () => {
  if (view === "particle") { particles = []; holes = []; }
  else if (view === "molecular") { atoms = []; bonds = []; countedMol = new Set(); detectAndCount._found = []; ui.molHud.textContent = ""; }
  else bodies = [];
  flashes = []; stats = freshStats(); showToast("Sandbox cleared");
});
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
    flag_hot_stuff: ach["hot-stuff"] ? 1 : 0, flag_survivor: ach["survivor"] ? 1 : 0,
    // Sandbox Game Mode v2 counters (additive keys, default 0 server-side
    // until the follow-up server push whitelists them; see README).
    moleculesBuilt: life.moleculesBuilt, waterBuilt: life.waterBuilt,
    bondsFormed: life.bondsFormed, bodiesBroken: life.bodiesBroken,
    viewsVisited: life.viewsVisited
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
  resize(); runPreset("nebula", true);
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

/* Node smoke-test exports (no effect in the browser). */
if (typeof module !== "undefined" && module.exports) {
  module.exports = { TYPES, ATOMS, MATERIALS, BANK, BANK_CATS, MILESTONES, WORLDS,
    formulaFor, sigFor, detectMolecules, macroFloorHit, serverCounters,
    spawnAtom, spawnBody, stepMolecular, stepMacro,
    getState: () => ({ atoms, bonds, bodies, life }),
    countersShape: () => serverCounters() };
}

buildPresetOptions(); buildBankCats(); updateReadout();
syncLabels(); renderJourney(); resize(); requestAnimationFrame(loop);
