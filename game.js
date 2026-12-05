"use strict";
/* HWGame - secret particle physics sandbox. Sandbox Game Mode v2.
   Three views in one sandbox: Atomic, Molecular, Macro. Each view
   keeps its own scene (particles/atoms/bodies are stored per view and
   restored on switch back, so flipping views never loses your work).
   Auth: shared Supabase project fafowzslfscgtahqokpu (same HaydenWorks
   account as HWHQ, Client Hub, Affiliate Hub). Journey, achievements,
   and profile persist server-side through the Edge Function `game`
   when signed in; signed-out demo play keeps progress on this device. */

/* ---------- Atomic view data (internal view id "particle") ---------- */
const TYPES = {
  proton:      { label: "Proton",       charge:  1, mass: 1.67, r: 5,   color: "#ff6b5e", anti: "antiproton" },
  neutron:     { label: "Neutron",      charge:  0, mass: 1.67, r: 5,   color: "#c9d4e3", anti: null },
  electron:    { label: "Electron",     charge: -1, mass: 0.35, r: 3,   color: "#1fe2ff", anti: "antielectron" },
  photon:      { label: "Photon",       charge:  0, mass: 0.05, r: 2,   color: "#ffe066", anti: null, photon: true },
  antiproton:  { label: "Anti-proton",  charge: -1, mass: 1.67, r: 5,   color: "#b388ff", anti: "proton" },
  antielectron:{ label: "Anti-electron",charge:  1, mass: 0.35, r: 3,   color: "#ff8ae2", anti: "electron" },
  strange:     { label: "Strange",      charge: -0.34, mass: 1.1, r: 4, color: "#3ddc84", anti: null },
  hydrogen:    { label: "Hydrogen",     charge:  0, mass: 2.02, r: 6, color: "#d7b36a", anti: null }
};
const MAXP = 1200;


/* ---------- Quantum view data (Story Phase 1, story-only at first) ---------- */
const QCOMPONENTS = {
  up:        { name: "Up Quark", glyph: "u",  color: "#ff6b5e", r: 4, mass: 0.6 },
  down:      { name: "Down Quark", glyph: "d", color: "#5b7fff", r: 4, mass: 0.7 },
  qelectron: { name: "Electron", glyph: "e-", color: "#1fe2ff", r: 3, mass: 0.35 },
  qphoton:   { name: "Photon",   glyph: "ph", color: "#ffe066", r: 2, mass: 0.05 },
  gluon:     { name: "Gluon",    glyph: "g",  color: "#3ddc84", r: 3, mass: 0.1 }
};
const QPRODUCTS = {
  proton:   { name: "Proton",          glyph: "p+", color: "#ff6b5e", r: 7, mass: 1.67 },
  neutron:  { name: "Neutron",         glyph: "n",  color: "#c9d4e3", r: 7, mass: 1.67 },
  hydrogen: { name: "Hydrogen (atom)", glyph: "H",  color: "#d7b36a", r: 9, mass: 2.02 }
};
const MAXQ = 400;
function qRecipe(counts) {
  if (counts.up === 2 && counts.down === 1) return "proton";
  if (counts.up === 1 && counts.down === 2) return "neutron";
  return null;
}
/* Pure: find one valid combine in a quantum entity list. Entities are
   {id, kind: "comp"|"product", type, x, y, vx, vy}. Triples of quarks at
   low relative speed combine into a proton or neutron; a free electron
   close and slow next to a proton is captured into hydrogen. A gluon
   nearby widens the combine radius and the allowed speed (stickiness).
   The plan carries a gluon flag: whether a gluon sat inside the
   binding radius of this combine. Binding itself does not require the
   gluon, but a DISCOVERY (Atomic gate, v11) counts only for a
   gluon-bound proton or neutron: the proper particles under the
   proper quantum force.
   Returns {consumed: [ids], product, x, y, vx, vy, gluon} or null. */
function findCombine(list) {
  const comps = list.filter(e => e.kind === "comp");
  const gluonNear = (x, y) => list.some(e => e.kind === "comp" && e.type === "gluon" && Math.hypot(e.x - x, e.y - y) < 95);
  for (const a of comps) {
    if (a.type !== "up" && a.type !== "down") continue;
    const boost = gluonNear(a.x, a.y), R = boost ? 44 : 27, lim = boost ? 2.8 : 1.7;
    const near = comps.filter(b => b !== a && (b.type === "up" || b.type === "down") && Math.hypot(b.x - a.x, b.y - a.y) <= R).slice(0, 7);
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const trio = [a, near[i], near[j]];
      const counts = {};
      trio.forEach(e => { counts[e.type] = (counts[e.type] || 0) + 1; });
      const prod = qRecipe(counts);
      if (!prod) continue;
      const vx = (trio[0].vx + trio[1].vx + trio[2].vx) / 3, vy = (trio[0].vy + trio[1].vy + trio[2].vy) / 3;
      if (trio.some(e => Math.hypot(e.vx - vx, e.vy - vy) >= lim)) continue;
      return { consumed: trio.map(e => e.id), product: prod, gluon: boost,
               x: (trio[0].x + trio[1].x + trio[2].x) / 3, y: (trio[0].y + trio[1].y + trio[2].y) / 3, vx, vy };
    }
  }
  for (const pr of list) {
    if (pr.kind !== "product" || pr.type !== "proton") continue;
    const boost = gluonNear(pr.x, pr.y), R = boost ? 48 : 30, lim = boost ? 2.8 : 1.7;
    for (const e of comps) {
      if (e.type !== "qelectron") continue;
      if (Math.hypot(e.x - pr.x, e.y - pr.y) <= R && Math.hypot(e.vx - pr.vx, e.vy - pr.vy) < lim) {
        return { consumed: [pr.id, e.id], product: "hydrogen", gluon: boost,
                 x: (pr.x + e.x) / 2, y: (pr.y + e.y) / 2, vx: (pr.vx + e.vx) / 2, vy: (pr.vy + e.vy) / 2 };
      }
    }
  }
  return null;
}
function makeQProduct(type, x, y, vx, vy, id) {
  const t = QPRODUCTS[type];
  return { kind: "product", type, x, y, vx: vx || 0, vy: vy || 0, r: t.r, mass: t.mass, color: t.color, id: id || ("qp" + Math.random()) };
}
/* Pure: apply a combine plan, returning a new list. */
function applyCombine(list, plan) {
  const rest = list.filter(e => plan.consumed.indexOf(e.id) === -1);
  rest.push(makeQProduct(plan.product, plan.x, plan.y, plan.vx, plan.vy));
  return rest;
}

/* ---------- Atomic discovery gate (v11) ----------
   The Atomic view (internal id "particle") is PRELUDED by the
   Quantum view: it starts locked in Sandbox, Story and Freeplay
   alike, and opens only when the player has DISCOVERED the first
   basic atomic particles in Quantum view: a Proton and a Neutron,
   each combined under the strong force (a gluon inside the binding
   radius, tracked on the combine plan), and Hydrogen, a proton
   capturing an electron. Discoveries persist on this device under
   hwgame_discoveries_v1, shared across Freeplay and Story (signed-in
   server sync is not required). The gate itself lives at the
   player-input layer: the View dropdown, the zoom slider, the zoom
   keys, and Sandbox entry. switchView and stepZoom stay ungated
   machinery on purpose: the Story phase system drives them too,
   and Story gates Atomic behind Checkpoint 1 itself, which IS the
   same three discoveries (onQuantumProduct feeds both). A veteran
   is never locked out: loading a story at Checkpoint 1 or beyond
   (or a save from there) grandfathers the discoveries, below. */
const DISCOVERIES_KEY = "hwgame_discoveries_v1";
const DISCOVERY_NAMES = { proton: "Proton", neutron: "Neutron", hydrogen: "Hydrogen" };
const ATOMIC_LOCK_MSG = "Atomic is undiscovered. Combine quantum particles in Quantum view.";
let discoveries = { proton: false, neutron: false, hydrogen: false };
try {
  const savedDisc = JSON.parse(localStorage.getItem(DISCOVERIES_KEY) || "null");
  if (savedDisc) discoveries = { proton: !!savedDisc.proton, neutron: !!savedDisc.neutron, hydrogen: !!savedDisc.hydrogen };
} catch (e) { discoveries = { proton: false, neutron: false, hydrogen: false }; }
function persistDiscoveries() { try { localStorage.setItem(DISCOVERIES_KEY, JSON.stringify(discoveries)); } catch (e) {} }
function atomicUnlocked() { return !!(discoveries.proton && discoveries.neutron && discoveries.hydrogen); }
/* Record one discovery. Idempotent: only the first qualifying
   combine celebrates, with a toast (the combine flash in the
   Quantum view is the visual half of the moment). When the third
   lands, the toast says the door is open and the dropdown label
   drops its lock note. Returns true when newly discovered. */
function noteDiscovery(type) {
  if (!Object.prototype.hasOwnProperty.call(discoveries, type) || discoveries[type]) return false;
  discoveries[type] = true;
  persistDiscoveries();
  if (atomicUnlocked()) {
    showToast("Discovered: " + DISCOVERY_NAMES[type] + ". The Atomic view is open.");
    if (typeof refreshViewOptions === "function") refreshViewOptions();
  } else {
    showToast("Discovered: " + DISCOVERY_NAMES[type]);
  }
  return true;
}
function resetDiscoveriesForTest() {
  discoveries = { proton: false, neutron: false, hydrogen: false };
  persistDiscoveries();
}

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
  rock:   { name: "Rock",       glyph: "R",  color: "#7d8794", r: 10, mass: 6,   rest: 0.2,  fric: 0.45, gscale: 1 },
  boulder:{ name: "Boulder",    glyph: "B",  color: "#6b7686", r: 16, mass: 20,  rest: 0.1,  fric: 0.4,  gscale: 1 },
  // First Life materials (v6): soil holds seeds and burrows, seeds
  // plant in soil, logs come from uprooted trees, and leaf / meat /
  // sinew / fertilizer are the ecosystem's food and waste bodies.
  soil:   { name: "Soil",       glyph: "So", color: "#6d4c2f", r: 11, mass: 2.2, rest: 0.02, fric: 0.95, gscale: 1 },
  snow:   { name: "Snow",       glyph: "Sn", color: "#eef7ff", r: 6,  mass: 0.35, rest: 0.08, fric: 0.65, gscale: 0.8 },
  vapor:  { name: "Vapor",      glyph: "Va", color: "#cfe8ff", r: 6,  mass: 0.2, rest: 0.05, fric: 0.05, gscale: -0.15 },
  seed:   { name: "Seed",       glyph: "Se", color: "#c9a227", r: 4,  mass: 0.3, rest: 0.2,  fric: 0.6,  gscale: 1 },
  log:    { name: "Log",        glyph: "Lg", color: "#8a5a30", r: 11, mass: 1.6, rest: 0.15, fric: 0.5,  gscale: 0.8 },
  leaf:   { name: "Leaf",       glyph: "Lf", color: "#58a34c", r: 5,  mass: 0.15, rest: 0.3, fric: 0.5,  gscale: 0.25 },
  meat:   { name: "Meat",       glyph: "Mt", color: "#c25e6e", r: 5,  mass: 0.5, rest: 0.2,  fric: 0.5,  gscale: 1 },
  sinew:  { name: "Sinew",      glyph: "Sn", color: "#d8cfc0", r: 4,  mass: 0.3, rest: 0.25, fric: 0.5,  gscale: 1 },
  fertilizer: { name: "Fertilizer", glyph: "Fe", color: "#5a4028", r: 5, mass: 0.4, rest: 0.1, fric: 0.7, gscale: 1 },
  berry:  { name: "Berry", glyph: "Be", color: "#d6455b", r: 5,  mass: 0.3, rest: 0.3,  fric: 0.6,  gscale: 1 },
  fruit:  { name: "Fruit of Life", glyph: "Fr", color: "#ffd94d", r: 6, mass: 0.4, rest: 0.25, fric: 0.6, gscale: 1 }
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

/* ---------- Macro Combine: material states (v4) ----------
   Every macro body carries a state layer on top of its base material:
   volume (how many original bodies it holds), form (null, "pool",
   "dune", "wet", "mud", "fused"), cohesion, and reaction timers.
   Materials combine the way they do in real life, and combined states
   change the physics. Rubber, metal, and wood never combine.
   Time thresholds are in stepMacro dt units (about 60 per second). */
const MACRO_RULES = {
  waterMergeMaxVol: 6,     // a pool holds at most this many drops
  waterMergeSpeed: 2.2,    // water merges only below this relative speed
  splashSpeed: 7.5,        // a pool breaks apart above this impact speed
  duneSettleTime: 30,      // resting time before loose sand locks into a dune
  duneMinCluster: 6,       // grains that count as one formed dune
  duneBreakSpeed: 2.6,     // LOW impact that frees dune grains (dunes crumble easily)
  duneSlopeRatio: 0.8,     // steeper than this, a perched dune grain avalanches
  wetContactTime: 6,       // a few frames of sand touching water soaks it
  wetMassFactor: 1.7,      // wet sand is heavier than dry sand
  wetBreakSpeed: 5.5,      // MEDIUM impact that breaks a wet sand clump
  dryTemp: 60,             // heat that dries wet sand back out
  dryTime: 60,
  mudDryTemp: 35,          // moderate heat dries mud back to wet sand
  mudDryTime: 90,
  freezeTemp: 8,           // cold that freezes water into ice
  freezeTime: 90,
  fuseImpactSpeed: 9.5,    // HIGH closing speed that welds rock on impact
  fuseHeatTemp: 75,        // heat that fuses resting rock
  fuseHeatTime: 90,
  fractureSpeed: 13        // EXTREME impact that fractures fused rock
};
const FORM_LABELS = { pool: "Pool", dune: "Dune", wet: "Wet Sand", mud: "Mud", fused: "Fused Rock" };
const WET_SAND_COLOR = "#b0824a", MUD_COLOR = "#77572f", DUNE_COLOR = "#c9a05e";
function isRockFamily(b) { return !!b && (b.mat === "rock" || b.mat === "boulder"); }
function macroBodyVolume(b) { return b.volume || 1; }

/* ---------- States of Matter (v16) ----------
   Matter is no longer just a material name. Every macro body has
   a state, and every state carries the substate that decides how
   it moves: liquids carry viscosity, granular matter carries
   cohesion and a repose angle, solids carry rigidity and
   elasticity, and gases carry dispersion. Forms are states too:
   a pool is liquid water in a cluster, wet sand is granular
   matter with its cohesion turned up, and mud is a liquid whose
   viscosity is so high it only pretends to hold a shape. */
const MATTER_STATES = {
  water:  { state: "liquid",   viscosity: 0.12, cohesion: 0.15, reposeAngle: 0,  rigidity: 0,    elasticity: 0.35, dispersion: 0 },
  sand:   { state: "granular", viscosity: 0,    cohesion: 0.25, reposeAngle: 32, rigidity: 0.05, elasticity: 0.05, dispersion: 0 },
  soil:   { state: "granular", viscosity: 0,    cohesion: 0.55, reposeAngle: 55, rigidity: 0.10, elasticity: 0.02, dispersion: 0 },
  snow:   { state: "granular", viscosity: 0,    cohesion: 0.35, reposeAngle: 38, rigidity: 0.03, elasticity: 0.08, dispersion: 0 },
  fertilizer: { state: "granular", viscosity: 0, cohesion: 0.45, reposeAngle: 40, rigidity: 0.05, elasticity: 0.10, dispersion: 0 },
  seed:   { state: "granular", viscosity: 0,    cohesion: 0.10, reposeAngle: 25, rigidity: 0.15, elasticity: 0.20, dispersion: 0 },
  ice:    { state: "solid",    viscosity: 0,    cohesion: 0.80, reposeAngle: 0,  rigidity: 0.75, elasticity: 0.15, dispersion: 0 },
  rock:   { state: "solid",    viscosity: 0,    cohesion: 0.90, reposeAngle: 0,  rigidity: 0.95, elasticity: 0.20, dispersion: 0 },
  boulder:{ state: "solid",    viscosity: 0,    cohesion: 0.90, reposeAngle: 0,  rigidity: 0.95, elasticity: 0.10, dispersion: 0 },
  wood:   { state: "solid",    viscosity: 0,    cohesion: 0.70, reposeAngle: 0,  rigidity: 0.55, elasticity: 0.30, dispersion: 0 },
  log:    { state: "solid",    viscosity: 0,    cohesion: 0.70, reposeAngle: 0,  rigidity: 0.50, elasticity: 0.15, dispersion: 0 },
  metal:  { state: "solid",    viscosity: 0,    cohesion: 0.85, reposeAngle: 0,  rigidity: 0.90, elasticity: 0.25, dispersion: 0 },
  rubber: { state: "solid",    viscosity: 0,    cohesion: 0.40, reposeAngle: 0,  rigidity: 0.35, elasticity: 0.92, dispersion: 0 },
  leaf:   { state: "solid",    viscosity: 0,    cohesion: 0.05, reposeAngle: 0,  rigidity: 0.05, elasticity: 0.30, dispersion: 0.15 },
  meat:   { state: "solid",    viscosity: 0,    cohesion: 0.30, reposeAngle: 0,  rigidity: 0.15, elasticity: 0.20, dispersion: 0 },
  sinew:  { state: "solid",    viscosity: 0,    cohesion: 0.45, reposeAngle: 0,  rigidity: 0.25, elasticity: 0.50, dispersion: 0 },
  berry:  { state: "solid",    viscosity: 0,    cohesion: 0.20, reposeAngle: 0,  rigidity: 0.12, elasticity: 0.30, dispersion: 0 },
  fruit:  { state: "solid",    viscosity: 0,    cohesion: 0.20, reposeAngle: 0,  rigidity: 0.12, elasticity: 0.25, dispersion: 0 },
  vapor:  { state: "gas",      viscosity: 0,    cohesion: 0,    reposeAngle: 0,  rigidity: 0,    elasticity: 0,    dispersion: 0.90 }
};
function matterStateFor(b) {
  if (!b) return Object.assign({ name: "unknown" }, MATTER_STATES.vapor);
  if (b.plasma) return { name: "plasma", state: "plasma", viscosity: 0, cohesion: 0, reposeAngle: 0, rigidity: 0, elasticity: 0, dispersion: 1 };
  if (b.mudFrozen) return { name: "frozen mud", state: "solid", viscosity: 0, cohesion: 0.85, reposeAngle: 0, rigidity: 0.8, elasticity: 0.08, dispersion: 0 };
  if (b.form === "mud") return { name: "mud", state: "liquid",
    // Mud under overburden thickens (addition 2, option b): its
    // viscosity rises with the pressure on it instead of
    // expressing water at the pile edge.
    viscosity: Math.min(0.97, 0.82 + (b.pressure || 0) * 0.02), cohesion: 0.20, reposeAngle: 8, rigidity: 0.02, elasticity: 0.30, dispersion: 0 };
  if (b.compacted && b.mat === "soil") return { name: "compacted soil", state: "granular", viscosity: 0, cohesion: 0.9, reposeAngle: 58, rigidity: 0.3, elasticity: 0.01, dispersion: 0 };
  if (b.form === "wet") return { name: "wet sand", state: "granular", viscosity: 0, cohesion: 0.90, reposeAngle: 48, rigidity: 0.08, elasticity: 0.02, dispersion: 0 };
  if (b.form === "dune") return { name: "settled sand", state: "granular", viscosity: 0, cohesion: 1, reposeAngle: 32, rigidity: 0.12, elasticity: 0.05, dispersion: 0, settled: true };
  if (b.form === "fused") return { name: "fused rock", state: "solid", viscosity: 0, cohesion: 1, reposeAngle: 0, rigidity: 0.98, elasticity: 0.18, dispersion: 0 };
  const base = MATTER_STATES[b.mat] || MATTER_STATES.vapor;
  return Object.assign({ name: b.mat || "matter" }, base);
}
function refreshMatterState(b) {
  if (!b) return null;
  const s = matterStateFor(b);
  b.stateKind = s.state; b.viscosity = s.viscosity; b.stateCohesion = s.cohesion;
  b.reposeAngle = s.reposeAngle; b.rigidity = s.rigidity; b.stateElasticity = s.elasticity;
  b.dispersion = s.dispersion;
  return s;
}
function matterFlowSpeed(b) {
  const s = matterStateFor(b);
  return s.state === "liquid" ? Math.max(0.05, 0.95 * (1 - s.viscosity) + 0.08) : 0;
}
/* Pure: Story Phase 4 body count. A combined body counts as the volume
   it holds, so merging never makes the 25-body goal harder mid-play. */
function macroWeightedCount(list) { return list.reduce((s, b) => s + macroBodyVolume(b), 0); }
function waterRadius(vol) { return MATERIALS.water.r * Math.sqrt(vol); }

/* ----- Matter clusters (v16) -----
   Same-state particles no longer collapse into one larger
   sphere. They stay themselves, overlap, and link. A cluster is
   the connected set of those links: its count is the sum of its
   members' volumes, its center is their mass center, and its
   freshness is the volume-weighted age of its water. The old
   pool and dune words survive as cluster KINDS, and every old
   consumer reads clusters through these accessors. A crafted
   legacy body with volume > 1 still reads as one cluster of
   that volume, so saved worlds and older tests keep meaning. */
function wrappedBodyDx(a, b, worldW) {
  let dx = b.x - a.x;
  const w = worldW || macroWorldW();
  if (dx > w / 2) dx -= w; else if (dx < -w / 2) dx += w;
  return dx;
}
function matterClusterGroup(b) {
  if (!b) return null;
  if (b.mat === "water") return "water";
  if (b.form === "dune") return "dune";
  // Loose and wet sand are granular clusters in their own right:
  // a pile of grains is a mass with weight, settling, and
  // pressure, not a scatter of loners. Mud is a liquid and
  // stays out of the granular groups.
  if (b.mat === "sand" && b.form !== "mud") return "sand";
  if (b.mat === "soil") return "soil";
  if (b.mat === "snow") return "snow";
  if (b.mat === "ice") return "ice";
  return null;
}
function matterLinkDistance(a, b, group) {
  const pad = group === "water" ? 8 : (group === "soil" || group === "snow" ? 4 : 3);
  return a.r + b.r + pad;
}
/* Proximity flood fill: who is linked to whom RIGHT NOW. Only
   updateMatterClusters uses this, to assign the stored cluster
   fields; every reader goes through computeMatterClusters. */
function floodFillClusters(list, group) {
  const src = (list || []).filter(b => matterClusterGroup(b) === group);
  const seen = new Set(), out = [];
  for (const start of src) {
    if (seen.has(start)) continue;
    const members = [], stack = [start]; seen.add(start);
    while (stack.length) {
      const cur = stack.pop(); members.push(cur);
      for (const other of src) {
        if (seen.has(other)) continue;
        const dx = wrappedBodyDx(cur, other), dy = other.y - cur.y;
        if (Math.hypot(dx, dy) <= matterLinkDistance(cur, other, group)) { seen.add(other); stack.push(other); }
      }
    }
    let count = 0, mass = 0, x = 0, y = 0, freshAge = 0;
    for (const m of members) {
      const v = macroBodyVolume(m); count += v; mass += m.mass || 1;
      x += m.x * (m.mass || 1); y += m.y * (m.mass || 1);
      freshAge += (m.clusterFreshAge !== undefined && m.clusterSize >= 2 ? m.clusterFreshAge : (m.freshAge || 0)) * v;
    }
    const rep = members.slice().sort((a, b) => (macroBodyVolume(b) - macroBodyVolume(a)) || (a.id - b.id))[0];
    out.push({ id: group + ":" + Math.min(...members.map(m => m.id)), group, members,
               count, volume: count, x: mass ? x / mass : rep.x, y: mass ? y / mass : rep.y,
               freshAge: count ? freshAge / count : 0, representative: rep });
  }
  return out;
}
function summarizeCluster(id, group, members) {
  let count = 0, mass = 0, x = 0, y = 0, freshAge = 0;
  for (const m of members) {
    const v = macroBodyVolume(m); count += v; mass += m.mass || 1;
    x += m.x * (m.mass || 1); y += m.y * (m.mass || 1);
    freshAge += (m.clusterFreshAge !== undefined && m.clusterSize >= 2 ? m.clusterFreshAge : (m.freshAge || 0)) * v;
  }
  const rep = members.slice().sort((a, b) => (macroBodyVolume(b) - macroBodyVolume(a)) || (a.id - b.id))[0];
  return { id, group, members, count, volume: count,
           x: mass ? x / mass : rep.x, y: mass ? y / mass : rep.y,
           freshAge: count ? freshAge / count : 0, representative: rep };
}
/* The accessor every consumer reads: clusters are the STORED
   links (assigned by updateMatterClusters in the live sim),
   plus each legacy volume body standing as its own cluster.
   Two loose drops that were never linked are not a pool, no
   matter how close a crafted list parks them. */
function computeMatterClusters(list, group) {
  const src = (list || []).filter(b => matterClusterGroup(b) === group);
  const byId = new Map(), out = [];
  for (const b of src) {
    if (macroBodyVolume(b) > 1) { out.push(summarizeCluster(group + ":legacy:" + b.id, group, [b])); continue; }
    if (b.clusterId) {
      if (!byId.has(b.clusterId)) byId.set(b.clusterId, []);
      byId.get(b.clusterId).push(b);
    }
  }
  for (const [id, members] of byId) out.push(summarizeCluster(id, group, members));
  return out;
}
function poolClusters(list) { return computeMatterClusters(list || bodies, "water").filter(c => c.count >= 2); }
function poolRepresentatives(list) { return poolClusters(list).map(c => c.representative); }
function poolClusterFor(b, list) {
  if (!b) return null;
  return poolClusters(list || bodies).find(c => c.members.includes(b)) || null;
}
function poolBodyCount(b) {
  if (!b) return 0;
  if (b.clusterId && b.clusterSize >= 2) return b.clusterSize;
  return macroBodyVolume(b);
}
function poolFreshAge(b) {
  if (!b) return 0;
  if (b.clusterId && b.clusterSize >= 2 && typeof b.clusterFreshAge === "number") return b.clusterFreshAge;
  return b.freshAge || 0;
}
function setPoolFreshAge(b, age) {
  if (!b) return 0;
  const next = Math.max(0, age || 0);
  if (b.clusterId && b.clusterSize >= 2) {
    for (const m of bodies) if (m.clusterId === b.clusterId) { m.freshAge = next; m.clusterFreshAge = next; }
  } else { b.freshAge = next; b.clusterFreshAge = next; }
  return next;
}
function adjustPoolFreshAge(b, delta) { return setPoolFreshAge(b, poolFreshAge(b) + (delta || 0)); }
/* Assign the live cluster fields. Water members keep their own
   radius forever: the cluster, not the particle, is what grew. */
function updateMatterClusters(list) {
  const src = list || bodies;
  for (const b of src) {
    if (b.mat === "water" && macroBodyVolume(b) <= 1) {
      b.clusterId = null; b.clusterSize = 1; b.clusterFreshAge = b.freshAge || 0;
      if (b.form === "pool") b.form = null;
    }
    refreshMatterState(b);
  }
  for (const group of ["water", "dune", "sand", "soil", "snow", "ice"]) {
    for (const c of floodFillClusters(src, group)) {
      if (c.count < 2 && group !== "soil") continue;
      // Weight and settling (addition 2): the cluster weighs
      // the sum of its members; past its state's threshold it
      // settles. A settled cluster STAYS settled until something
      // breaks the settle (impact, erosion, state change,
      // terrain edit), so the flag is only ever SET here, never
      // cleared by a quiet recount.
      const cm = clusterMassOf(c.members);
      const settles = c.count >= 2 && clusterSettles(c.members);
      for (const m of c.members) {
        if (macroBodyVolume(m) > 1) continue;
        m.clusterId = c.id; m.clusterSize = c.count; m.clusterMass = cm;
        if (settles) m.settled = true;
        // Surface tension (addition 3): small liquid clusters bead.
        m.beaded = group === "water" && c.count < FLUID_RULES.beadMax;
        if (group === "water") {
          m.clusterFreshAge = c.freshAge; m.freshAge = c.freshAge; m.form = "pool";
        }
      }
    }
  }
  return { water: poolClusters(src), dune: computeMatterClusters(src, "dune"),
           sand: computeMatterClusters(src, "sand"),
           soil: computeMatterClusters(src, "soil"), snow: computeMatterClusters(src, "snow"),
           ice: computeMatterClusters(src, "ice") };
}
/* Cohesion springs between linked members, capped at four links
   per particle. The spring rest length is INSIDE the sum of the
   radii: linked matter superimposes. A push on one member
   becomes a wave because each link answers in turn. */
function applyMatterSprings(list, dt) {
  const src = list || bodies;
  const step = Math.max(0.1, Math.min(3, dt || 1));
  for (const group of ["water", "dune", "sand", "soil", "snow", "ice"]) {
    const members = src.filter(b => matterClusterGroup(b) === group && macroBodyVolume(b) <= 1);
    for (const a of members) {
      const near = members.filter(b => b !== a)
        .map(b => ({ b, d: Math.hypot(wrappedBodyDx(a, b), b.y - a.y) }))
        .filter(x => x.d <= matterLinkDistance(a, x.b, group))
        .sort((x, y) => x.d - y.d).slice(0, 4);
      for (const { b, d } of near) {
        if (a.id > b.id) continue;   // each link answers once
        const overlap = group === "water" ? 0.38 : (group === "ice" ? 0.82 : 0.74);
        const rest = (a.r + b.r) * overlap;
        const dx = wrappedBodyDx(a, b), dy = b.y - a.y;
        const dist = Math.max(0.001, d || Math.hypot(dx, dy));
        const nx = dx / dist, ny = dy / dist;
        const k = group === "water" ? 0.014 : (group === "dune" ? 0.005 : 0.004);
        const pull = (dist - rest) * k * step;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        const damp = rel * (group === "water" ? 0.045 : 0.02) * step;
        const imp = pull + damp, tm = (a.mass || 1) + (b.mass || 1);
        a.vx += nx * imp * (2 * (b.mass || 1) / tm); a.vy += ny * imp * (2 * (b.mass || 1) / tm);
        b.vx -= nx * imp * (2 * (a.mass || 1) / tm); b.vy -= ny * imp * (2 * (a.mass || 1) / tm);
      }
    }
  }
}
/* A hard impact tears a cluster along its links: the members
   keep themselves and fly apart from the cluster's center. */
function tearMatterCluster(clusterId, impact, kind) {
  const members = bodies.filter(b => b.clusterId === clusterId);
  if (members.length < 2) return [];
  const cx = members.reduce((s, b) => s + b.x, 0) / members.length;
  const cy = members.reduce((s, b) => s + b.y, 0) / members.length;
  for (const m of members) {
    const dx = m.x - cx, dy = m.y - cy, d = Math.max(4, Math.hypot(dx, dy));
    const push = kind === "splash" ? 2.4 : 1.8;
    m.vx += (dx / d) * push; m.vy += (dy / d) * push - (kind === "splash" ? 0.9 : 0.3);
    m.clusterId = null; m.clusterSize = 1; m.clusterFreshAge = m.freshAge || 0;
    if (kind === "splash" && m.mat === "water") m.form = null;
    refreshMatterState(m);
  }
  if (kind === "splash") { life.splashes++; life.combinedBreaks++; checkCombinedBreaks(); unlock("make-waves"); }
  else { life.combinedBreaks++; checkCombinedBreaks(); }
  flashes.push({ x: cx, y: cy, r: 8, life: 0.9 });
  return members;
}

/* ---------- Weight, settling, pressure (v16, addition 2) ----------
   A cluster weighs the SUM of its particles, and weight is
   physics: impulse response scales inversely with cluster mass,
   heavy clusters displace lighter media, and piles press on
   what is under them. A cluster whose weight crosses its
   state's settle threshold SETTLES: its inertia roughly
   quadruples until a hard impact, erosion, a state change, or
   a terrain edit breaks the settle. Pressure accumulates down
   a stack through contacts; it compacts soil, slows buried
   grains, feeds the avalanche rule, and squeezes mud. */
const SETTLE_RULES = {
  granularMass: 3.5,   // about six sand grains: a pile with presence
  solidMass: 30,       // solids settle only when truly massive
  inertiaFactor: 0.25, // settled impulse response multiplier (4x inertia)
  breakBase: 6,        // impact that can break a settle...
  breakPerMass: 0.12,  // ...scaled up by the cluster's own weight
  erodeTime: 240,      // sustained water contact that washes a settle loose
  rainErodeTime: 600   // weather erosion is slower than flowing contact
};
function clusterMassOf(members) {
  return (members || []).reduce((s, m) => s + (m.mass || 1) * macroBodyVolume(m), 0);
}
function settleThresholdFor(stateKind) {
  if (stateKind === "granular") return SETTLE_RULES.granularMass;
  if (stateKind === "solid") return SETTLE_RULES.solidMass;
  return Infinity;   // liquids and gases never settle
}
/* Pure: does this cluster settle? Weight against its state's
   threshold, nothing else. */
function clusterSettles(members) {
  if (!members || !members.length) return false;
  const st = matterStateFor(members[0]).state;
  return clusterMassOf(members) >= settleThresholdFor(st);
}
function setClusterSettled(members, on) {
  for (const m of members || []) { m.settled = !!on; if (!on) m.erodeT = 0; }
  return !!on;
}
/* Break a body's settle (and its cluster's) if it is settled. */
function breakSettle(b) {
  if (!b || !b.settled) return false;
  if (b.clusterId) for (const m of bodies) if (m.clusterId === b.clusterId) { m.settled = false; m.erodeT = 0; }
  b.settled = false; b.erodeT = 0;
  return true;
}
/* The impulse law, kept pure so it can be tested without a
   world: a cluster answers an impulse with delta-v = impulse /
   mass, and a settled cluster answers at a quarter of that. */
function clusterImpulseResponse(members, impulse) {
  const mass = Math.max(0.05, clusterMassOf(members));
  const settled = !!(members && members[0] && members[0].settled);
  return (impulse / mass) * (settled ? SETTLE_RULES.inertiaFactor : 1);
}
function applyClusterImpulse(members, ix, iy) {
  if (!members || !members.length) return 0;
  const mass = Math.max(0.05, clusterMassOf(members));
  const settled = !!members[0].settled;
  const f = (settled ? SETTLE_RULES.inertiaFactor : 1) / mass;
  for (const m of members) { m.vx += ix * f * (m.mass || 1); m.vy += iy * f * (m.mass || 1); }
  return f;
}
/* Mobility of one body under overburden: pressure pins. A grain
   at the bottom of a dune barely answers a nudge; the surface
   grain rolls free. Settled bodies answer at the settled rate. */
function bodyMobility(b) {
  let m = 1 / (1 + (b.pressure || 0) * 0.15);
  if (b.settled) m *= SETTLE_RULES.inertiaFactor;
  if (b.compacted) m *= 0.5;
  return m;
}
/* Overburden: each body's pressure is the weight resting on it,
   accumulated top-down through contacts (a body above within
   reach passes its own mass plus a share of the pressure IT
   carries). Liquid columns count too: depth in a pool is
   pressure, which the fluid rules read. Runs on the reaction
   pass's contact set; O(n^2) like the pass it rides. */
function computePressures(list) {
  const src = (list || bodies).slice().sort((a, b) => a.y - b.y);
  for (const b of src) b.pressure = 0;
  // Top-down accumulation (y grows downward, so the list is
  // sorted top first): each body hands its load to the bodies
  // directly beneath it.
  for (const b of src) {
    const load = (b.mass || 1) * macroBodyVolume(b) + (b.pressure || 0) * 0.6;
    for (const o of src) {
      if (o === b || o.y <= b.y) continue;
      const dx = Math.abs(wrappedBodyDx(b, o)), dy = o.y - b.y;
      if (dx <= (b.r + o.r) * 0.75 && dy <= b.r + o.r + 3) o.pressure = (o.pressure || 0) + load;
    }
  }
  return src;
}
/* Soil under sustained load compacts: cohesion up, mobility
   down, texture darker, and (granular past its elastic limit)
   it does not spring back when the load lifts. */
const COMPACT_RULES = { pressure: 6, time: 180 };
function stepCompaction(dt) {
  for (const b of bodies) {
    if (b.mat !== "soil" || b.compacted) continue;
    if ((b.pressure || 0) >= COMPACT_RULES.pressure) {
      b.compactT = (b.compactT || 0) + dt;
      if (b.compactT >= COMPACT_RULES.time) { b.compacted = true; refreshMatterState(b); }
    } else b.compactT = Math.max(0, (b.compactT || 0) - dt);
  }
}

/* ---------- Compression (v16, addition 3) ----------
   Compressibility by state: gas gives a lot, granular gives by
   void collapse (the compaction path above), liquid barely,
   solid negligibly. Within the elastic limit the squeeze is
   reversible; granular matter pushed past it keeps the
   collapse. Squeezing a gas heats it (adiabatic); releasing it
   cools it back. */
const COMPRESSIBILITY = { gas: 0.06, granular: 0.03, liquid: 0.004, solid: 0.001, plasma: 0.06 };
const COMPRESSION_FLOOR = { gas: 0.35, granular: 0.55, liquid: 0.9, solid: 0.98, plasma: 0.35 };
function compressionFactorFor(b) {
  const st = b.plasma ? "plasma" : matterStateFor(b).state;
  const k = COMPRESSIBILITY[st] || 0.001, floor = COMPRESSION_FLOOR[st] || 0.98;
  return Math.max(floor, Math.min(1, 1 - (b.pressure || 0) * k));
}
function bodyDensity(b) {
  const f = b.compressionF || 1;
  return ((b.mass || 1) * macroBodyVolume(b)) / Math.max(0.05, (b.r * b.r) * f);
}
function stepCompression(dt) {
  for (const b of bodies) {
    const prev = b.compressionF === undefined ? 1 : b.compressionF;
    const next = compressionFactorFor(b);
    b.compressionF = next;
    const st = matterStateFor(b).state;
    if (st === "gas" || b.plasma) {
      // Adiabatic: compression warms, expansion cools.
      if (Math.abs(next - prev) > 0.0005) b.localTemp = bodyTemp(b) + (prev - next) * 260;
    }
  }
}

/* ---------- Friction pairs + frictional heating (v16, addition 3) ----------
   Friction is a property of a PAIR, not a body: ice is slick
   against everything, rubber grips everything, sand on rock is
   medium-high. Static runs about 1.3x kinetic. A melt film on
   ice (below) drops the pair's friction further still. Sliding
   under load turns motion into heat at the contact. */
const FRICTION_PAIRS = {
  "ice:ice": 0.03, "ice:metal": 0.04, "ice:rock": 0.06, "ice:boulder": 0.06,
  "rock:sand": 0.65, "boulder:sand": 0.65, "sand:soil": 0.7, "rock:soil": 0.6
};
function frictionPairKey(a, b) { return [a, b].sort().join(":"); }
function frictionBetween(a, b, kind) {
  const ma = typeof a === "string" ? a : a.mat, mb = typeof b === "string" ? b : b.mat;
  let mu;
  const film = Math.max((a && a.meltFilm) || 0, (b && b.meltFilm) || 0);
  if (ma === "ice" || mb === "ice") mu = 0.06 - film * 0.035;
  else if (ma === "rubber" || mb === "rubber") mu = 0.78;
  else {
    const key = frictionPairKey(ma, mb);
    if (FRICTION_PAIRS[key] !== undefined) mu = FRICTION_PAIRS[key];
    else {
      const fa = (MATERIALS[ma] || {}).fric || 0.4, fb = (MATERIALS[mb] || {}).fric || 0.4;
      mu = (fa + fb) / 2;
    }
  }
  mu = Math.max(0.02, mu);
  return kind === "static" ? mu * 1.3 : mu;
}
/* Heat made by one sliding contact this step: friction x load
   x slide speed, scaled into degrees. */
function frictionHeat(mu, load, slideSpeed) {
  return mu * Math.max(0, load) * Math.max(0, slideSpeed) * 0.012;
}

/* ---------- Local heat + plasma (v16, addition 3) ----------
   Temperature is a FIELD now, not a slider reading: every body
   carries localTemp, born at the ambient and afterwards moved
   by conduction between touching bodies, sol on exposed
   surfaces, friction, impacts, lightning, and plasma, and
   relaxed back toward the ambient baseline (the slider, read
   through the altitude lapse) by radiation. State transitions
   read the LOCAL temperature: a sun-baked rock stays hot in a
   cold scene; a shaded pool stays liquid longer. Gas pushed
   past the plasma threshold becomes PLASMA: it glows, conducts
   violently, ionizes its neighbors by heating them, burns what
   it touches, and decays back to gas as it cools. */
const HEAT_RULES = {
  conduct: 0.02,        // per-step equalization rate at conductivity 1
  radiate: 0.008,       // relaxation toward ambient per step
  solGain: 0.05,        // exposed-surface heating at sol 100
  impactHeat: 0.0022,   // fraction of impact energy becoming heat
  plasmaThreshold: 300, // local temp where gas ionizes
  plasmaConduct: 22,    // plasma's conductivity multiplier
  plasmaRadiate: 5,     // plasma sheds heat fast: that is its lifetime
  plasmaDamage: 0.9     // per-step hurt to creatures in contact
};
const CONDUCTIVITY = { metal: 2.6, rock: 1.1, boulder: 1.1, water: 1.6, ice: 1.2, soil: 0.7,
                       sand: 0.6, snow: 0.5, wood: 0.4, log: 0.4, rubber: 0.25, vapor: 0.5,
                       leaf: 0.3, meat: 0.8, sinew: 0.8, seed: 0.5, fertilizer: 0.6, berry: 0.8, fruit: 0.8 };
function conductivityOf(b) { return b.plasma ? HEAT_RULES.plasmaConduct : (CONDUCTIVITY[b.mat] || 0.6); }
function ambientTempAt(x) {
  const t = parseFloat(ui.temp.value);
  return localTempAt(x, isNaN(t) ? 25 : t);
}
function bodyTemp(b) { return typeof b.localTemp === "number" ? b.localTemp : ambientTempAt(b.x); }
/* One conduction exchange between a touching pair: heat flows
   from the hotter to the colder at the pair's conductivity. */
function conductPair(a, b, dt) {
  const ta = bodyTemp(a), tb = bodyTemp(b);
  if (ta === tb) return 0;
  const k = Math.min(conductivityOf(a), conductivityOf(b)) * HEAT_RULES.conduct * Math.max(0.1, Math.min(3, dt || 1));
  const flow = (ta - tb) * Math.min(0.45, k);
  a.localTemp = ta - flow * ((b.mass || 1) / ((a.mass || 1) + (b.mass || 1))) * 2 * 0.5;
  b.localTemp = tb + flow * ((a.mass || 1) / ((a.mass || 1) + (b.mass || 1))) * 2 * 0.5;
  // Simpler symmetric settle for equal masses; the weighted form
  // above reduces to it. Keep temps finite and ordered.
  if (!isFinite(a.localTemp)) a.localTemp = ta;
  if (!isFinite(b.localTemp)) b.localTemp = tb;
  return Math.abs(flow);
}
/* Deposit heat into a body (lightning, impacts, plasma events):
   the direct route past the plasma threshold. */
function depositHeat(b, degrees) {
  if (!b) return 0;
  b.localTemp = bodyTemp(b) + (degrees || 0);
  if (matterStateFor(b).state === "gas" && b.localTemp >= HEAT_RULES.plasmaThreshold) b.plasma = true;
  return b.localTemp;
}
function stepHeat(dt) {
  const step = Math.max(0.1, Math.min(3, dt || 1));
  for (const b of bodies) {
    if (typeof b.localTemp !== "number") b.localTemp = ambientTempAt(b.x);
    // Radiation: relax toward the ambient baseline. Plasma
    // radiates far faster, which is what ends it.
    const rate = HEAT_RULES.radiate * (b.plasma ? HEAT_RULES.plasmaRadiate : 1) * step;
    b.localTemp += (ambientTempAt(b.x) - b.localTemp) * Math.min(0.5, rate);
    // Sol on exposed surfaces: nothing above within reach.
    const exposed = !bodies.some(o => o !== b && o.y < b.y && Math.abs(o.x - b.x) < b.r + o.r && (b.y - o.y) < b.r + o.r + 4);
    if (exposed) b.localTemp += solFactor("dry", getSol()) * HEAT_RULES.solGain * step * (getSol() / 50);
    // Plasma lives only while it is hot.
    if (b.plasma && b.localTemp < HEAT_RULES.plasmaThreshold * 0.8) b.plasma = false;
    if (!b.plasma && matterStateFor(b).state === "gas" && b.localTemp >= HEAT_RULES.plasmaThreshold) b.plasma = true;
  }
  // Plasma contact damage: creatures (and sentients, who are
  // creatures with kind "sentient") burn on the existing path.
  for (const b of bodies) {
    if (!b.plasma) continue;
    const deaths = [];
    for (const c of creatures) {
      if (c.burrowed) continue;
      if (Math.hypot(c.x - b.x, c.y - b.y) <= b.r + c.r + 8) hurtCreature(c, HEAT_RULES.plasmaDamage * step, deaths);
    }
    for (const d of deaths) killCreature(d, "plasma");
  }
}

/* ---------- Fluid mechanics (v16, addition 3) ----------
   Buoyancy by density: a body immersed in a liquid cluster
   feels lift by the density difference. Wood (lighter than
   water) floats at the surface; rock (denser) sinks; ice
   floats mostly submerged. Viscosity resists motion inside
   the liquid. Small clusters (under 4) BEAD: surface tension
   holds them rounder, their springs stiffen, and they cling. */
const FLUID_RULES = { dragInLiquid: 0.03, beadMax: 4 };
function bodyImmersed(b, list) {
  if (!b || b.mat === "water") return false;
  for (const w of list || bodies) {
    if (w.mat !== "water" || poolBodyCount(w) < 2) continue;
    if (Math.hypot(wrappedBodyDx(b, w), w.y - b.y) <= b.r + w.r + 2) return true;
  }
  return false;
}
function stepBuoyancy(dt) {
  const step = Math.max(0.1, Math.min(3, dt || 1));
  const waterDensity = bodyDensity({ mat: "water", mass: MATERIALS.water.mass, r: MATERIALS.water.r, volume: 1, compressionF: 1 });
  const G = parseFloat(ui.gravity.value) || 0;
  for (const b of bodies) {
    b.immersed = bodyImmersed(b);
    if (!b.immersed) continue;
    const ratio = bodyDensity(b) / waterDensity;
    // Archimedes, in the world's own gravity units: the lift
    // per unit of the body's gravity is 1/ratio, so the term
    // added here is -gravity/ratio. Wood (ratio ~0.3) nets
    // upward, ice (~0.76) rises gently, rock (~3.7) still sinks
    // but slower than in air.
    const gravAccel = G * 0.16 * 3.2 * (b.gscale || 1);
    b.vy += -gravAccel * (1 / Math.max(0.05, ratio)) * 0.85 * step;
    b.vx *= Math.max(0, 1 - FLUID_RULES.dragInLiquid * step);
    b.vy *= Math.max(0, 1 - FLUID_RULES.dragInLiquid * step * 0.5);
  }
}

/* ---------- Connected texture (v16, addition 2) ----------
   A connected cluster renders as ONE material mass: the
   texture pattern is sampled in WORLD SPACE (with a phase
   offset from the cluster id), so the grain that leaves one
   particle's edge enters its neighbor's at the same world
   point: no restarts, no gaps. patternValueAt is the pure
   sampler the renderer and the tests both read. */
function patternValueAt(x, y, phase) {
  const gx = Math.floor((x + (phase || 0)) / 7), gy = Math.floor(y / 7);
  let h = (gx * 374761393 + gy * 668265263) ^ ((phase || 0) * 974634);
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}
function patternPhaseFor(b) {
  if (!b || !b.clusterId) return (b ? b.id : 0) % 13;
  let h = 0;
  for (let i = 0; i < b.clusterId.length; i++) h = (h * 31 + b.clusterId.charCodeAt(i)) % 997;
  return h % 13;
}
/* Pure: two water bodies merge when they touch slowly and the combined
   volume stays under the cap. Fast water just bounces off. */
function planWaterMerge(a, b) {
  if (!a || !b || a.mat !== "water" || b.mat !== "water") return false;
  if (macroBodyVolume(a) + macroBodyVolume(b) > MACRO_RULES.waterMergeMaxVol) return false;
  if (Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 2.5) return false;
  return Math.hypot(a.vx - b.vx, a.vy - b.vy) < MACRO_RULES.waterMergeSpeed;
}
/* Pure: build the merged pool body for two water bodies. */
function mergedWaterBody(a, b) {
  const vol = macroBodyVolume(a) + macroBodyVolume(b), tm = a.mass + b.mass;
  const m = makeMacroBody("water",
    (a.x * a.mass + b.x * b.mass) / tm, (a.y * a.mass + b.y * b.mass) / tm,
    (a.vx * a.mass + b.vx * b.mass) / tm, (a.vy * a.mass + b.vy * b.mass) / tm);
  m.volume = vol;
  m.form = vol >= 2 ? "pool" : null;
  m.r = waterRadius(vol);
  m.mass = MATERIALS.water.mass * vol;
  m.rest = 0.15; m.fric = 0.03;   // pools slip and flow, barely bounce
  m.wobbleAmp = 1;
  // Freshness is volume-weighted: a fresh drop merged into an old
  // pool pulls the whole pool back toward fresh (First Life, v6).
  m.freshAge = ((a.freshAge || 0) * macroBodyVolume(a) + (b.freshAge || 0) * macroBodyVolume(b)) / vol;
  return m;
}
/* Pure: apply a water merge to a body list, returning a new list. */
function applyWaterMerge(list, a, b) {
  const m = mergedWaterBody(a, b);
  return list.filter(x => x !== a && x !== b).concat([m]);
}
/* Pure: a combined pool splashes apart only on a hard impact. A single
   drop is already minimal and never splash-splits. */
function planSplash(b, impact) {
  return !!b && b.mat === "water" && poolBodyCount(b) >= 2 && impact > MACRO_RULES.splashSpeed;
}
function planClusterShatter(b, impact) {
  return !!b && b.mat === "ice" && (b.clusterSize || 1) >= 2 && impact > 10;
}
/* Pure: the drops a splashing pool breaks into, fanned radially with an
   upward bias so some of the splash flies up. */
function splashBodies(b) {
  const n = Math.max(2, macroBodyVolume(b)), out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push(makeMacroBody("water",
      b.x + Math.cos(a) * b.r * 0.45, b.y + Math.sin(a) * b.r * 0.45,
      b.vx * 0.3 + Math.cos(a) * 2.6, b.vy * 0.2 + Math.sin(a) * 2.6 - 1.2));
  }
  return out;
}
/* Pure: rock fuses ONLY on a hard impact (compaction welding). Gentle
   contact never fuses rock. Heat fusion is a timer rule in the
   reaction pass, not here. */
function planRockFuse(a, b, closing) {
  return !!a && !!b && isRockFamily(a) && isRockFamily(b) && closing > MACRO_RULES.fuseImpactSpeed;
}
/* Pure: build the fused rock body for two rock-family bodies. Volume
   sums, area sums (radius from combined area), with a darker tone. */
function fuseRocks(a, b) {
  const tm = a.mass + b.mass, big = a.r >= b.r ? a : b;
  const m = makeMacroBody(big.mat,
    (a.x * a.mass + b.x * b.mass) / tm, (a.y * a.mass + b.y * b.mass) / tm,
    (a.vx * a.mass + b.vx * b.mass) / tm, (a.vy * a.mass + b.vy * b.mass) / tm);
  m.volume = macroBodyVolume(a) + macroBodyVolume(b);
  m.form = "fused";
  m.cohesion = 3;
  m.r = Math.min(34, Math.sqrt(a.r * a.r + b.r * b.r));
  m.mass = a.mass + b.mass;
  m.fric = Math.max(a.fric, b.fric);
  m.color = big.mat === "boulder" ? "#525b68" : "#5d6672";
  return m;
}
/* Pure: fused rock fractures ONLY under an extreme impact. Ordinary
   play impacts never split it, and a single rock never splits at all. */
function planFracture(b, impact) {
  return !!b && b.form === "fused" && impact > MACRO_RULES.fractureSpeed;
}
/* Pure: the 2 to 3 smaller rocks a fractured fused rock breaks into. */
function fractureBodies(b) {
  const n = macroBodyVolume(b) >= 3 ? 3 : 2, out = [];
  const pieceR = Math.max(8, b.r / Math.sqrt(n));
  let remaining = macroBodyVolume(b);
  for (let i = 0; i < n; i++) {
    const vol = i === n - 1 ? remaining : Math.max(1, Math.round(macroBodyVolume(b) / n));
    remaining -= vol;
    const a = (i / n) * Math.PI * 2 + 0.5;
    const p = makeMacroBody(pieceR >= 14 ? "boulder" : "rock",
      b.x + Math.cos(a) * b.r * 0.4, b.y + Math.sin(a) * b.r * 0.4,
      b.vx * 0.4 + Math.cos(a) * 2.4, b.vy * 0.3 + Math.sin(a) * 2.4 - 0.6);
    p.volume = vol; p.r = pieceR; p.mass = b.mass / n;
    out.push(p);
  }
  return out;
}

/* ---------- Particle Bank catalog (per view) ---------- */
const BANK = {
  quantum: [
    { id: "up",        name: "Up Quark", cat: "Components", glyph: "u",  color: "#ff6b5e", kind: "spawn", type: "up" },
    { id: "down",      name: "Down Quark", cat: "Components", glyph: "d", color: "#5b7fff", kind: "spawn", type: "down" },
    { id: "qelectron", name: "Electron", cat: "Components", glyph: "e-", color: "#1fe2ff", kind: "spawn", type: "qelectron" },
    { id: "qphoton",   name: "Photon",   cat: "Components", glyph: "ph", color: "#ffe066", kind: "spawn", type: "qphoton" },
    { id: "gluon",     name: "Gluon",    cat: "Components", glyph: "g",  color: "#3ddc84", kind: "spawn", type: "gluon" },
    { id: "eraser",    name: "Eraser",   cat: "Tools",      glyph: "X",  color: "#ff5252", kind: "tool", tool: "eraser" }
  ],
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
    { id: "rock",    name: "Rock",        cat: "Materials", glyph: "R",  color: "#7d8794", kind: "spawn", type: "rock" },
    { id: "soil",    name: "Soil",        cat: "Life", glyph: "So", color: "#6d4c2f", kind: "spawn", type: "soil" },
    { id: "seed",    name: "Seed",        cat: "Life", glyph: "Se", color: "#c9a227", kind: "spawn", type: "seed" },
    { id: "log",     name: "Log",         cat: "Life", glyph: "Lg", color: "#8a5a30", kind: "spawn", type: "log" },
    { id: "creature", name: "Creature",   cat: "Life", glyph: "Cr", color: "#e08a5e", kind: "spawn", type: "creature" },
    { id: "raiseland", name: "Raise Land", cat: "Terrain", glyph: "^^", color: "#c9a05e", kind: "tool", tool: "raiseland" },
    { id: "lowerland", name: "Lower Land", cat: "Terrain", glyph: "vv", color: "#7a9cc4", kind: "tool", tool: "lowerland" },
    { id: "gust",    name: "Gust Push",   cat: "Tools", glyph: ">>", color: "#1fe2ff", kind: "tool", tool: "gust" },
    { id: "uproot",  name: "Uproot",      cat: "Tools", glyph: "Up", color: "#d7b36a", kind: "tool", tool: "uproot" },
    { id: "eraser",  name: "Eraser",      cat: "Tools", glyph: "X",  color: "#ff5252", kind: "tool", tool: "eraser" }
  ]
};
const BANK_CATS = {
  quantum: ["All", "Components", "Tools"],
  particle: ["All", "Matter", "Antimatter", "Exotic", "Tools"],
  molecular: ["All", "Atoms", "Tools"],
  macro: ["All", "Materials", "Life", "Terrain", "Tools"]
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
["viewSel","gravity","electro","temp","sol","timescale","brush","trails","labels","pauseBtn","clearBtn","journeyBtn","profileBtn","hud","molHud","toast","gVal","eVal","tVal","solVal","tsVal","bVal","electroGrp","bankBtn","bankOverlay","bankClose","bankCat","bankSearch","bankGrid","curGlyph","curName","menuBtn","solLock","density","densityGrp","densityVal","modeTag","toolReadout","worldMoreBtn","qualitySel","manualSel","captionMirror","srViewSummary","battlePanel","battleTitle","battleInfluence","battlePressBtn","battleWithdrawBtn","battleStatus","enterSurfaceBtn","planetOpenSel","ecoScoreLine","ecoWarnFlag","ecoWarnings","ecoCard","grpView","grpItem","grpTool","grpClear","grpGravity","grpTemp","grpSol","grpTimescale","grpBrush","grpWorldMore","grpTrails","grpLabels","grpCamera","grpQuality","stripWorld","openFarm"].forEach(id => ui[id] = document.getElementById(id));

/* ---------- True camera + the Macro Plane (v15) ----------
   The zoom ladder switches SCALE (which view you are in); the
   camera is a separate, honest zoom INSIDE a view: a per-view
   scale from CAM_MIN to CAM_MAX, remembered per view for the
   session, anchored on a focus point (the world point sitting
   at screen center). The wheel zooms toward the pointer, the
   + and - buttons zoom on center, and a double-click on empty
   space resets to 100%. Every pointer interaction converts
   through screenToWorld at the input boundary, so spawning,
   tools, terrain brushes, anomaly scrubbing, comet swatting,
   planet selection, and seed placement all land where the
   player actually points, at any magnification.
   Macro is the special case: its world is a PLANE, wider than
   the stage (macroWorldW), and the camera there is a viewport:
   horizontally it is positioned by macroScrollX (the plane
   loops, world x wraps modulo the world width), vertically it
   zooms around the stage center like the other views. */
const CAM_MIN = 0.5, CAM_MAX = 3;
const cameras = {
  quantum:   { scale: 1, fx: null, fy: null, px: 0, py: 0, pvx: 0, pvy: 0 },
  particle:  { scale: 1, fx: null, fy: null, px: 0, py: 0, pvx: 0, pvy: 0 },
  molecular: { scale: 1, fx: null, fy: null, px: 0, py: 0, pvx: 0, pvy: 0 },
  cellular:  { scale: 1, fx: null, fy: null, px: 0, py: 0, pvx: 0, pvy: 0 },
  macro:     { scale: 1, fx: null, fy: null, px: 0, py: 0, pvx: 0, pvy: 0 },
  planetary: { scale: 1, fx: null, fy: null, px: 0, py: 0, pvx: 0, pvy: 0 }
};
function camOf(v) { return cameras[v] || cameras.particle; }

/* ---------- Density: a visual focus lens (v16) ----------
   In the three small-scale views, the Density slider ghosts a
   share of the particles: rendered faded and soft, so the eye
   can follow the rest. It is a RENDERING lens only, with hard
   rules: the simulation never reads it (counts, physics,
   collisions, combining, and counters are identical at any
   setting), the ghosted subset is chosen by a STABLE rank
   hashed from the particle's own id (the same particles stay
   ghosted as the slider moves, and the ghosted set only grows
   as density falls: the set at 40% is a subset of the set at
   20%), and tools keep acting on the real particles under the
   pointer, ghosted or not. Per-view, remembered in-session,
   exactly like the camera. */
const DENSITY_VIEWS = ["quantum", "particle", "molecular", "cellular"];
const viewDensity = { quantum: 1, particle: 1, molecular: 1, cellular: 1 };
function densityRank(id) {
  const s = String(id);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}
function getDensity(v) {
  const d = viewDensity[v || view];
  return typeof d === "number" ? d : 1;
}
function setDensity(v, val) {
  const next = Math.max(0.1, Math.min(1, val));
  viewDensity[v] = next;
  if (v === view) syncDensityUI();
  return next;
}
function densityGhosted(obj, v) {
  const d = getDensity(v || view);
  return d < 1 && !!obj && densityRank(obj.id) >= d;
}
/* The Density wash (v19): ghosting is no longer a flat fade.
   A surrendered particle WASHES OUT toward the view's own
   current background color, read live from the dynamic
   background module (v17), so the wash target moves with the
   scene: a hot Atomic field washes toward ember-dark, a busy
   Quantum field toward violet-black. The deeper a particle
   sits in the surrendered tail (its stable rank past the
   density line), the stronger the wash, the softer and wider
   its halo (the blur treatment), and the lower its opacity,
   down to a floor of ten percent for the deepest ghosts. The
   assignment is a pure function of the particle's id, the
   density setting, and the background spec: the same pieces
   surrender first, in the same order, every frame, and at
   100 percent density nothing is ghosted at all. Simulation
   is untouched, exactly as before: only the light changes. */
function densityBgColor(v) {
  const spec = backgroundSpec(v || view);
  return (spec && spec.stops && spec.stops[1]) || "#080d18";
}
function densityWash(obj, v) {
  const vv = v || view;
  const d = getDensity(vv);
  if (!obj || d >= 1) return { ghosted: false, alpha: 1, wash: 0, depth: 0, color: obj ? obj.color : null, bg: null };
  const rank = densityRank(obj.id);
  if (rank < d) return { ghosted: false, alpha: 1, wash: 0, depth: 0, color: obj.color, bg: null };
  const depth = Math.min(1, (rank - d) / Math.max(0.0001, 1 - d));
  const bg = densityBgColor(vv);
  const wash = 0.35 + depth * 0.6;
  return { ghosted: true, depth, wash,
           alpha: Math.max(0.10, 0.55 - depth * 0.45),
           haloAlpha: Math.max(0.10, 0.34 - depth * 0.24),
           haloScale: 2.2 + depth * 1.6,
           bg, color: obj.color ? hexLerp(obj.color, bg, wash) : bg };
}
function syncDensityUI() {
  if (!ui.densityGrp) return;
  const show = DENSITY_VIEWS.includes(view);
  ui.densityGrp.style.display = show ? "" : "none";
  if (show && ui.density) {
    ui.density.value = String(Math.round(getDensity(view) * 100));
    if (ui.densityVal) ui.densityVal.textContent = Math.round(getDensity(view) * 100) + "%";
  }
}
if (ui.density) ui.density.addEventListener("input", () => {
  if (!DENSITY_VIEWS.includes(view)) return;
  setDensity(view, parseFloat(ui.density.value) / 100);
  if (ui.densityVal) ui.densityVal.textContent = Math.round(getDensity(view) * 100) + "%";
});
function getCamScale(v) { return camOf(v || view).scale; }
function camFocus(v) {
  const c = camOf(v);
  return { x: c.fx == null ? W / 2 : c.fx, y: c.fy == null ? H / 2 : c.fy };
}
/* The focus the render actually uses (v20): the zoom focus,
   shifted by the view's drag-navigation pan. Panning drags the
   world with the pointer, so the effective focus moves AGAINST
   the accumulated pan. Every mapping (screenToWorld,
   worldToScreen, beginCamera, setCamScale) reads this, so
   tools land where the cursor is at any pan, exactly as they
   do at any zoom. At zero pan this is camFocus itself. */
function camEffFocus(v) {
  const c = camOf(v), f = camFocus(v);
  return { x: f.x - (c.px || 0), y: f.y - (c.py || 0) };
}
/* The macro plane's scroll: world px at the viewport's left
   edge. Rides the macro scene like the terrain does. */
let macroScrollX = 0;
/* Macro's vertical pan (v20): drag navigation moves the plane
   sideways through macroScrollX itself, and gives the viewport
   a modest vertical offset of its own, clamped hard. */
let macroPanY = 0, macroPanVelX = 0, macroPanVelY = 0;
function macroViewportW() { return (Math.max(W || 320, 320)) / camOf("macro").scale; }
function macroMaxScroll() { return Math.max(0, macroWorldW() - macroViewportW()); }
function clampMacroScroll() {
  macroScrollX = Math.max(0, Math.min(macroMaxScroll(), macroScrollX || 0));
  return macroScrollX;
}
function wrapWorldX(x) {
  const ww = macroWorldW();
  if (!(ww > 0)) return x;
  return ((x % ww) + ww) % ww;
}
/* Screen (stage) point to world point, per view. Macro returns
   an UNWRAPPED plane x (callers wrap when they need to); the
   y of every view zooms around the stage center. */
function screenToWorld(p, v) {
  v = v || view;
  const s = camOf(v).scale;
  if (v === "macro") return { x: macroScrollX + p.x / s, y: H / 2 + (p.y - H / 2) / s - macroPanY };
  const f = camEffFocus(v);
  return { x: f.x + (p.x - W / 2) / s, y: f.y + (p.y - H / 2) / s };
}
function worldToScreen(p, v) {
  v = v || view;
  const s = camOf(v).scale;
  if (v === "macro") return { x: (p.x - macroScrollX) * s, y: H / 2 + (p.y - H / 2 + macroPanY) * s };
  const f = camEffFocus(v);
  return { x: W / 2 + (p.x - f.x) * s, y: H / 2 + (p.y - f.y) * s };
}
/* Set a view's camera scale, keeping the world point under the
   anchor screen point (default: screen center) fixed. In Macro
   the anchor is honored horizontally by moving the scroll. */
function setCamScale(v, scale, anchorScreen) {
  const c = camOf(v);
  const next = Math.max(CAM_MIN, Math.min(CAM_MAX, scale));
  const anchor = anchorScreen || { x: W / 2, y: H / 2 };
  const before = screenToWorld(anchor, v);
  c.scale = next;
  if (v === "macro") {
    macroScrollX = before.x - anchor.x / next;
    clampMacroScroll();
  } else {
    // The anchor's world point is stated against the EFFECTIVE
    // focus; the stored focus sits the pan's width away from it.
    c.fx = before.x - (anchor.x - W / 2) / next + (c.px || 0);
    c.fy = before.y - (anchor.y - H / 2) / next + (c.py || 0);
  }
  if (v === view) updateCamUI();
  return c.scale;
}
function resetCamera(v) {
  const c = camOf(v || view);
  c.scale = 1; c.fx = null; c.fy = null;
  // Coming home means the pan comes home too (v20): the
  // double-click reset is how a player who has wandered off
  // finds the world again.
  c.px = 0; c.py = 0; c.pvx = 0; c.pvy = 0;
  if ((v || view) === "macro") { macroPanY = 0; macroPanVelX = 0; macroPanVelY = 0; clampMacroScroll(); }
  if ((v || view) === view) updateCamUI();
}
/* Apply the view's camera on top of the DPR transform, and the
   companion reset back to plain DPR space for screen-space
   drawing (backgrounds, banners, overlays). */
function beginCamera(v) {
  v = v || view;
  const s = camOf(v).scale;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (v === "macro") {
    ctx.translate(0, H / 2); ctx.scale(s, s); ctx.translate(-macroScrollX, -H / 2 + macroPanY);
  } else {
    const f = camEffFocus(v);
    ctx.translate(W / 2, H / 2); ctx.scale(s, s); ctx.translate(-f.x, -f.y);
  }
}
function endCamera() { ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }
function updateCamUI() {
  const pct = document.getElementById("camPct");
  if (pct) pct.textContent = Math.round(camOf(view).scale * 100) + "%";
  syncPlaneSlider();
}
/* The bottom slider is Macro's plane scroll, and only Macro's:
   its range is the world width minus the viewport's world
   width, and it disables when the viewport swallows the whole
   plane (zoomed all the way out on a small world). */
function syncPlaneSlider() {
  const bar = document.getElementById("planeBar");
  const slider = document.getElementById("planeSlider");
  if (!bar || !slider) return;
  // The plane bar is a Sandbox fixture, like the ladder: Story
  // keeps its own chrome (and its world is one stage wide, so
  // there is nothing to scroll until the camera zooms).
  bar.style.display = view === "macro" && !storyMode ? "flex" : "none";
  if (view !== "macro") return;
  clampMacroScroll();
  const max = Math.round(macroMaxScroll());
  slider.max = String(Math.max(0, max));
  slider.value = String(Math.round(macroScrollX));
  slider.disabled = max <= 0;
  const pos = document.getElementById("planePos");
  if (pos) pos.textContent = "Plane " + Math.round(macroScrollX).toLocaleString("en-US") + " m";
}

/* ---------- State: one scene per view, restored on switch ---------- */
let view = "particle";
let particles = [], holes = [], flashes = [];
let qparts = [];
let qSeq = 1;
let atoms = [], bonds = [], countedMol = new Set();
let bodies = [];
/* Cellular view state (v20): the living medium's cells, its
   drifting food and toxins, and the scene's meta record (the
   player's evolution points and the medium's own seed). */
let cells = [], cellFood = [], cellToxins = [];
/* Possession (v22): declared early because the cell and creature
   steppers consult it mid-file. The system itself lives in the
   v22 block at the end of this file. */
let possession = null, selectedEntity = null;
let cellMeta = freshCellMeta();
let cellPointer = null, cellSeq = 1;
let scenes = { quantum: null, particle: null, molecular: null, cellular: null, macro: null };
let paused = false, frame = 0, lastT = performance.now(), fps = 60;
let atomSeq = 1, bodySeq = 1;
let brush = { quantum: "up", particle: "proton", molecular: "H", cellular: "cellplant", macro: "sand" };
function currentItem() {
  const items = storyBankItems(view);
  return items.find(i => i.id === brush[view]) || BANK[view].find(i => i.id === brush[view]) || items[0] || BANK[view][0];
}
function setBrushForTest(v, id) { brush[v] = id; }
function saveScene() {
  if (view === "quantum") scenes.quantum = { qparts, flashes };
  else if (view === "particle") scenes.particle = { particles, holes, flashes };
  else if (view === "molecular") scenes.molecular = { atoms, bonds, flashes, countedMol };
  else if (view === "cellular") scenes.cellular = { cells, cellFood, cellToxins, cellMeta, flashes };
  else if (view === "planetary") { /* the space scene derives from planets state; nothing to stash */ }
  else if (view === "accelerator") { /* the ring keeps no scene (v17) */ }
  else if (view === "workshop") { /* the bench keeps its own session (v18) */ }
  else scenes.macro = { bodies, flashes, trees, creatures, mutate: mutateActive, treeEaten: ecoTreeEaten, weather, terrain, worldMult, sentience, scrollX: macroScrollX };
  if (view === "macro" && typeof persistMacroScene === "function") persistMacroScene(currentMacroPlanetId);
}
function loadScene(v) {
  if (v === "planetary") return true;   // derived from planets state; never seeds an opening scene
  const s = scenes[v];
  if (v === "quantum") { qparts = s ? s.qparts : []; flashes = s ? s.flashes : []; }
  else if (v === "particle") { particles = s ? s.particles : []; holes = s ? s.holes : []; flashes = s ? s.flashes : []; resetQPTransient(); }
  else if (v === "molecular") { atoms = s ? s.atoms : []; bonds = s ? s.bonds : []; flashes = s ? s.flashes : []; countedMol = s ? s.countedMol : new Set(); }
  else if (v === "cellular") { cells = s ? s.cells : []; cellFood = s ? s.cellFood : []; cellToxins = s ? s.cellToxins : [];
         cellMeta = s && s.cellMeta ? s.cellMeta : freshCellMeta(); flashes = s ? s.flashes : []; cellPointer = null; }
  else { bodies = s ? s.bodies : []; flashes = s ? s.flashes : []; trees = s ? (s.trees || []) : []; creatures = s ? (s.creatures || []) : [];
         mutateActive = s ? !!s.mutate : false; ecoTreeEaten = s ? !!s.treeEaten : false;
         sentience = s && s.sentience ? s.sentience : freshSentience();
         weather = s && s.weather ? s.weather : freshWeather();
         terrain = s && s.terrain ? normalizeTerrain(s.terrain) : freshTerrain();
         // The plane scroll (v15) rides the scene like the terrain.
         macroScrollX = s && typeof s.scrollX === "number" ? s.scrollX : 0;
         // The scene's world width (v12): a stamped scene keeps its
         // width; Story always runs at the standard width; a fresh
         // scene keeps whatever setMacroPlanet just chose.
         if (storyMode) worldMult = 1;
         else if (s && s.worldMult) worldMult = s.worldMult; }
  return !!s;
}
let stats = freshStats();
let life = { spawned: 0, collisions: 0, annihilations: 0, eaten: 0, maxOnScreen: 0, maxPhotons: 0, maxHoleMass: 0, holesCreated: 0, slowSeconds: 0, coldSeconds: 0,
             moleculesBuilt: 0, waterBuilt: 0, bondsFormed: 0, bodiesBroken: 0, viewsVisited: 1,
             quantumBuilt: 0, atomsBuilt: 0, co2Built: 0,
             waterMerges: 0, splashes: 0, dunesFormed: 0, duneBreaks: 0,
             wetSandMade: 0, wetSandDried: 0, rocksFused: 0, rocksFractured: 0, combinedBreaks: 0,
             planetsCreated: 0, terraforms: 0, flag_system_five: 0,
             treesGrown: 0, logsMade: 0, creaturesBorn: 0, creaturesDied: 0,
             extinctions: 0, generations: 1,
             nichesFilled: 0, flag_full_chain: 0, flag_world_whole: 0,
             plantsMutated: 0, fruitsEaten: 0,
             flag_mutate: 0, flag_full_garden: 0, flag_fruit_bearer: 0, flag_fruit_of_life: 0,
             evaporations: 0, cloudsFormed: 0, weatherEvents: 0,
             flag_first_cloud: 0, flag_first_rain: 0, flag_storm_witness: 0, flag_blizzard: 0,
             terrainEdits: 0, altitudeReached: 0, flag_three_climates: 0, flag_celebration: 0,
             quantumEvents: 0, flag_tunnel: 0, flag_entangled: 0, flag_vacuum_witness: 0,
             seedsPlanted: 0, seedsBurned: 0, moonsFormed: 0, planetsFormed: 0,
             flag_moon: 0, flag_world_forged: 0, flag_seed_burned: 0,
             // Sentience counters (v13, additive): births and plantings by
             // sentients anywhere, the player's total dawn count across all
             // worlds, and the three achievement flags.
             sentientsBorn: 0, sentientsPlanted: 0, dawnCount: 0,
             flag_dawn: 0, flag_second_dawn: 0, flag_flourishing: 0,
             // Drake's Equation counters (v14, additive): civilizations
             // founded, colonies planted, ships and sky-losses, and the
             // six achievement flags of the final questline.
             civsFounded: 0, coloniesFounded: 0, shipsLost: 0,
             cometsStopped: 0, anomaliesScrubbed: 0, revolutionsSurvived: 0,
             flag_first_signals: 0, flag_first_colony: 0, flag_trade_web: 0,
             flag_rogue: 0, flag_first_contact: 0, flag_long_watch: 0 };
function freshStats() {
  return { spawned: 0, collisions: 0, annihilations: 0, eaten: 0, collisionTimes: [], burstStart: 0, burstCount: 0, slowTime: 0, maxTempSeen: false, orbitTime: 0 };
}

/* ---------- Journey / achievements ---------- */
/* The first 22 milestones are the canonical v1 set (ids and order match
   the server catalog). Later sets (v2 Sandbox Game Mode, v3 Story, v4
   Macro Combine) are appended with new ids only, originals untouched;
   they unlock locally now and sync once the server catalog gains them
   (follow-up push, see README). */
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
  [6,"triple-threat","Triple Threat","Play in all three views: Atomic, Molecular, and Macro",100],
  // Story mode additions (appended ids, client-side until the server catalog gains them)
  [1,"awakening","Awakening","Begin Story mode in the void",100],
  [2,"first-matter","First Matter","Story: build a Proton, a Neutron, and Hydrogen",100],
  [3,"first-atom","First Atom","Story: hold a stable atom together for 3 seconds",100],
  [4,"first-molecules","First Molecules","Story: build H2O and CO2",100],
  [6,"first-world","First World","Story: shape a first world in Macro view",100],
  // Macro Combine v4 additions (appended ids, client-side until the server catalog gains them)
  [3,"make-waves","Make Waves","Splash a combined water pool apart on a hard landing in Macro view",100],
  [4,"wet-sand","Wet Sand","Soak a sand grain into wet sand in Macro view",100],
  [5,"dune-builder","Dune Builder","Grow a sand dune of 10 or more grains in Macro view",100],
  [5,"rock-solid","Rock Solid","Fuse two rocks with a hard impact or strong heat in Macro view",100],
  [6,"break-it-down","Break It Down","Break apart 10 combined things in Macro view: splashes, dune breaks, and fractures",100],
  // Zoom Ladder + Planetary v5 additions (appended ids, client-side until the server catalog gains them)
  [4,"world-builder","World Builder","Create a second planet in Planetary view",100],
  [5,"terraform","Terraform","Push any planet property to 90 percent or more in Planetary view",100],
  [6,"system-of-five","System of Five","Grow your system to five planets",100],
  // First Life v6 additions (appended ids, client-side until the server catalog gains them)
  [3,"green-thumb","Green Thumb","Grow 3 trees to maturity in Macro view",100],
  [4,"first-born","First Born","A creature is born in Macro view",100],
  [5,"first-shelter","First Shelter","Raise a shelter of logs: two walls and a roof",100],
  [5,"circle-of-life","Circle of Life","Have 6 creatures alive at once in Macro view",100],
  [6,"anomaly","The Anomaly","Story: witness the anomaly give rise to an autonomous mind",100],
  [6,"extinction-event","Extinction Event","Witness a creature population die out completely",100],
  // Chain of Life v7 additions (appended ids, client-side until the server catalog gains them)
  [3,"niche-filler","Niche Filler","A creature claims the first environmental niche of the Chain of Life",100],
  [5,"full-chain","Full Chain","Fill all six niches of the Chain of Life at the same time",100],
  [6,"world-whole","World Whole","Story: zoom out and see your world as one planet",100],
  // Fruits of Life v8 additions (appended ids, client-side until the server catalog gains them)
  [3,"first-mutation","First Mutation","A seed mutates into a new kind of plant in Macro view",100],
  [4,"fruit-bearer","Fruit Bearer","A berry bush fills the first niche of the Fruits of Life",100],
  [5,"full-garden","Full Garden","Fill all six niches of the Fruits of Life at the same time",100],
  [6,"fruit-of-life","Fruit of Life","Grow the luminous bloom that bears the Fruit of Life",100],
  // Sol + Weather Phenomena v9 additions (appended ids, client-side until the server catalog gains them)
  [3,"first-cloud","First Cloud","Raise vapor off warm water into the first cloud in Macro view",100],
  [4,"first-rain","First Rain","Feel the first rain fall in Macro view",100],
  [5,"storm-witness","Storm Witness","Witness a thunderstorm, lightning storm, tornado, or hurricane in Macro view",100],
  [6,"deep-freeze","Deep Freeze","Witness a blizzard scour the world in Macro view",100],
  // Terrain, Climate, Pattern Weather + Achievement Weather v10 additions (appended ids, client-side until the server catalog gains them)
  [4,"high-ground","High Ground","Raise the land ten times, or stand something above 60 meters in Macro view",100],
  [5,"three-climates","Three Climates","Hold three different climates in one Macro world at once",100],
  [6,"world-marks-it","World Marks It","An achievement moves the sky: celebration weather breaks over Macro view",100],
  // Quantum Phenomena v11 additions (appended ids, client-side until the server catalog gains them)
  [4,"tunnel-runner","Tunnel Runner","Witness a particle tunnel through what should have stopped it in Atomic view",100],
  [5,"entangled","Entangled","Feel two particles answer each other across the field in Atomic view",100],
  [6,"vacuum-witness","Vacuum Witness","Witness three different quantum phenomena in Atomic view",100],
  // Orbital Mechanics + Planet Seeds v12 additions (appended ids, client-side until the server catalog gains them)
  [3,"seed-planter","Seed Planter","Drop a Planet Seed into orbit in Planetary view",100],
  [5,"moon-maker","Moon Maker","Capture a seed as a moon around a planet in Planetary view",100],
  [5,"world-forged","World Forged","Form a planet from five or more Planet Seeds in Planetary view",100],
  [6,"casualty-of-the-star","Casualty of the Star","Lose a Planet Seed to the star's glare in Planetary view",100],
  // Sentience v13 additions (appended ids, client-side until the server catalog gains them)
  [5,"the-dawn","The Dawn","A sentient species dawns in a locked ecosphere",100],
  [6,"second-dawn","Second Dawn","After an extinction, sentience dawns again in the same locked world",100],
  [6,"flourishing-minds","Flourishing Minds","A sentient species of six or more whose cultivation matches its consumption",100],
  // Drake's Equation v14 additions (appended ids, client-side until the server catalog gains them)
  [5,"first-signals","First Signals","A civilization's voice carries between worlds",100],
  [5,"first-colony","First Colony","Raise a banner on another world",100],
  [5,"trade-web","Trade Web","Sustain interplanetary trade for a full revolution",100],
  [6,"rogue-world","Rogue World","A far colony breaks away and goes rogue",100],
  [6,"first-contact","First Contact","Meet another sentient species among the stars",100],
  [6,"the-long-watch","The Long Watch","Hold a civilization together through The Long Watch",100]
];
const WORLDS = ["First Light","Forces at Play","Collision Course","Antimatter","Gravity Wells","Singularity"];
let ach = {};
try { ach = JSON.parse(localStorage.getItem("hwgame_ach_v1") || "{}"); } catch (e) { ach = {}; }
/* The last server journey snapshot (v22): the Achievement
   Explorer's profile layer reads the account record from here. */
let serverJourneySeen = null;
let presetsRun = new Set(JSON.parse(localStorage.getItem("hwgame_presets_v1") || "[]"));
let visitedViews = new Set(JSON.parse(localStorage.getItem("hwgame_views_v2") || "[\"particle\"]"));
life.viewsVisited = visitedViews.size;
function unlock(id) {
  if (ach[id]) return;
  ach[id] = Date.now();
  // The Achievement Explorer's instance layer (v22): an unlock
  // is earned inside THIS save, and the save remembers it.
  if (typeof noteInstanceEarn === "function") noteInstanceEarn(id);
  localStorage.setItem("hwgame_ach_v1", JSON.stringify(ach));
  const m = MILESTONES.find(x => x[1] === id);
  if (m) showToast("Achievement: " + m[2] + " (+" + m[4] + " pts)");
  renderJourney();
  if (typeof syncProgress === "function") syncProgress();
  // Achievement Weather (v10): the world marks the moment. Every
  // genuinely new unlock, this one included, offers the sky a
  // celebration; celebrate() itself decides whether it fires now
  // or waits as the one pending celebration.
  if (typeof celebrate === "function") celebrate();
}
function points() { return MILESTONES.filter(m => ach[m[1]]).length * 100; }
/* ---------- Caption queue (v15) ----------
   The yellow event line at the bottom of the stage used to be
   overwritten by the next message the moment it landed, so a
   burst of news (a discovery and a phenomenon in the same
   breath) flashed past unread. Now the line is a QUEUE: every
   message holds the stage for a minimum of TOAST_HOLD_MS, the
   ones behind it wait their turn in FIFO order, and the last
   two shown stay stacked above the current one at fading
   opacity as a short memory. A message that repeats the one
   showing (or the one last in line) coalesces into it with a
   count instead of queueing a copy. The queue is capped: past
   TOAST_QUEUE_MAX waiting messages the OLDEST waiting one is
   dropped; the one on stage is never dropped. Callers still
   just call showToast(msg); the game loop drives the clock
   through toastAdvance, which the smoke suites also drive. */
const TOAST_HOLD_MS = 2800, TOAST_QUEUE_MAX = 8;
let toastCurrent = null;         // { msg, count, elapsed, expired }
const toastQueue = [];           // waiting entries, FIFO
const toastHistory = [];         // last two shown, oldest first
function toastLabel(e) { return e && e.count > 1 ? e.msg + " (x" + e.count + ")" : (e ? e.msg : ""); }
function renderToast() {
  if (!ui.toast) return;
  ui.toast.textContent = toastCurrent ? toastLabel(toastCurrent) : "";
  // The caption mirror (v21): the same caption, in a polite
  // live region, for anyone not watching the stage.
  if (ui.captionMirror) ui.captionMirror.textContent = toastCurrent && !toastCurrent.expired ? toastCurrent.msg : "";
  ui.toast.classList.toggle("show", !!toastCurrent && !toastCurrent.expired);
  const p1 = document.getElementById("toastPrev1"), p2 = document.getElementById("toastPrev2");
  if (p1) p1.textContent = toastHistory.length ? toastLabel(toastHistory[toastHistory.length - 1]) : "";
  if (p2) p2.textContent = toastHistory.length > 1 ? toastLabel(toastHistory[toastHistory.length - 2]) : "";
}
function showToast(msg) {
  if (!msg) return;
  msg = String(msg);
  if (toastCurrent && !toastCurrent.expired && toastCurrent.msg === msg) { toastCurrent.count++; renderToast(); return; }
  const tail = toastQueue[toastQueue.length - 1];
  if (tail && tail.msg === msg) { tail.count++; return; }
  if (!toastCurrent) {
    toastCurrent = { msg, count: 1, elapsed: 0, expired: false };
    renderToast();
    return;
  }
  toastQueue.push({ msg, count: 1, elapsed: 0, expired: false });
  while (toastQueue.length > TOAST_QUEUE_MAX) toastQueue.shift();   // oldest waiting drops, never the stage
}
function toastAdvance(ms) {
  let budget = Math.max(0, ms || 0), changed = false;
  while (toastCurrent && budget > 0) {
    const remain = TOAST_HOLD_MS - toastCurrent.elapsed;
    if (budget < remain) { toastCurrent.elapsed += budget; budget = 0; break; }
    budget -= remain;
    toastCurrent.elapsed = TOAST_HOLD_MS;
    if (toastQueue.length) {
      toastHistory.push(toastCurrent);
      if (toastHistory.length > 2) toastHistory.shift();
      toastCurrent = toastQueue.shift();
      toastCurrent.elapsed = 0;
      changed = true;
    } else { toastCurrent.expired = true; changed = true; break; }
  }
  if (changed) renderToast();
}
function toastState() {
  return { current: toastCurrent ? toastLabel(toastCurrent) : null,
           queue: toastQueue.map(toastLabel),
           history: toastHistory.map(toastLabel) };
}
function resetToastForTest() {
  toastCurrent = null; toastQueue.length = 0; toastHistory.length = 0;
  renderToast();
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


/* ---------- Story mode: state, checkpoints, progression tree ---------- */
/* Story state lives on this device under its own keys. A story SAVE is
   written only inside reachCheckpoint (through writeStorySave); nothing
   else in the game writes story saves. Freeplay never reads this state
   except to unlock the Quantum view in the view dropdown after
   Checkpoint 1, and never gates on the tree. */
const STORY_KEY = "hwgame_story_v1", STORY_SAVES_KEY = "hwgame_story_saves_v1";
const PHASE_NAMES = { 1: "Quantum", 2: "Atomic", 3: "Molecular", 4: "Macro", 5: "First Life", 6: "Chain of Life", 7: "Fruits of Life", 8: "Sentience", 9: "Drake's Equation" };
const PHASE_VIEWS = { 1: "quantum", 2: "particle", 3: "molecular", 4: "macro", 5: "macro", 6: "macro", 7: "macro", 8: "macro", 9: "planetary" };
const ELEMENT_NAMES = { 1: "Hydrogen", 2: "Helium", 3: "Lithium", 4: "Beryllium", 5: "Boron", 6: "Carbon", 7: "Nitrogen", 8: "Oxygen" };
/* Phase 5 (First Life) objective progress, in spec order: soil,
   seeds, trees, uproot, shelter (Checkpoint 5), then the anomaly and
   the sustain goals (Checkpoint 6). */
function freshLife5() {
  return { soil: 0, seeds: 0, trees: 0, uprooted: 0, shelterX: 0,
           anomaly: false, anomalySpawned: false, born: false, fert: false, pop3: false };
}
function freshStory() {
  return { started: false, phase: 1, checkpoints: 0, complete: false, atomName: "",
           built: { proton: false, neutron: false, hydrogen: false, water: false, co2: false },
           life: freshLife5(),
           // Chain of Life epilogue (v7): Checkpoint 7 fills the Chain
           // and unlocks Planetary inside Story; the story completes
           // only when the player zooms out and witnesses the epilogue.
           planetaryUnlocked: false, epilogueDone: false,
           // Fruits of Life (v8): story-level witnesses for the tree.
           // The mutate latch itself is per-scene ecosystem state;
           // these flags only record that Story saw it happen.
           mutateSeen: false, mutationSeen: false,
           // Sentience (v13): Phase 8 objectives witnessed by Story.
           // The lock itself lives on Home's planet record and the
           // species state lives in Home's macro scene; these flags
           // only record that Story saw each step happen.
           sent: { locked: false, dawned: false, settled: false },
           // Drake's Equation (v14): Phase 9 objectives witnessed
           // by Story. The civilization itself lives in the civs
           // store; these flags only record that Story saw each
           // step happen.
           drake: { founded: false, signals: false, colony: false, trade: false, watch: false },
           // The Tech Phase (v18): between Sentience and Drake.
           // No checkpoint of its own: completion is a marker in
           // the story record (tech.complete), which rides into
           // the Checkpoint 10 save when Drake's Equation closes.
           tech: { curious: false, wheel: false, engine: false, power: false, complete: false },
           // The Dyson Accord epilogue (v19): past Checkpoint 10,
           // a marker and nothing more. The sphere closing is
           // the whole of it.
           dyson: { complete: false },
           // The Cellular chapter (v20): inside Phase 4, between
           // the molecules and the world, the way the Tech Phase
           // sits inside Phase 9. No checkpoint of its own: the
           // emergence is recorded here, legacy and all, and the
           // marker rides into the Checkpoint 4 save when the
           // First World is shaped. The legacy fields (diet,
           // organelles, photosynthesis) are what the Macro life
           // systems read when the organism emerges.
           cellular: { complete: false, emerged: false, diet: null, organelles: 0, photosynthesis: false } };
}
let story = freshStory();
try {
  const savedStory = JSON.parse(localStorage.getItem(STORY_KEY) || "null");
  if (savedStory && savedStory.built) story = Object.assign(freshStory(), savedStory,
    { built: Object.assign(freshStory().built, savedStory.built),
      life: Object.assign(freshLife5(), savedStory.life || {}),
      sent: Object.assign(freshStory().sent, savedStory.sent || {}),
      drake: Object.assign(freshStory().drake, savedStory.drake || {}),
      tech: Object.assign(freshStory().tech, savedStory.tech || {}),
      dyson: Object.assign(freshStory().dyson, savedStory.dyson || {}),
      cellular: Object.assign(freshStory().cellular, savedStory.cellular || {}) });
} catch (e) { story = freshStory(); }
let storySaves = [];
try { storySaves = JSON.parse(localStorage.getItem(STORY_SAVES_KEY) || "[]"); if (!Array.isArray(storySaves)) storySaves = []; } catch (e) { storySaves = []; }
/* Atomic discovery gate (v11): grandfathering. Anyone whose story
   already reached Checkpoint 1 (First Matter) discovered the
   proton, the neutron, and hydrogen to get there, so a story in
   progress at that point, a completed story, or any save written
   from there (saves carry the phase AFTER the checkpoint, so
   phase 2 or beyond is the same proof) marks all three discoveries
   on load. A veteran is never locked out of Atomic. */
if (!atomicUnlocked() &&
    (story.checkpoints >= 1 || story.complete ||
     storySaves.some(s => s && ((s.story && (s.story.checkpoints >= 1 || s.story.complete)) || s.phase >= 2)))) {
  discoveries.proton = discoveries.neutron = discoveries.hydrogen = true;
  persistDiscoveries();
}
let storyMode = false, storyAtomTimer = 0, storyWorldTimer = 0;
let storyWorldInfo = { bodies: 0, stack: 0 };
function persistStory() { try { localStorage.setItem(STORY_KEY, JSON.stringify(story)); } catch (e) {} }
function persistStorySaves() { try { localStorage.setItem(STORY_SAVES_KEY, JSON.stringify(storySaves)); } catch (e) {} }
/* The ONLY writer of story saves. Called from reachCheckpoint and nowhere else. */
function writeStorySave(checkpointName) {
  storySaves.unshift({ id: Date.now(), checkpoint: checkpointName, phase: story.phase, complete: !!story.complete, at: Date.now(), story: JSON.parse(JSON.stringify(story)) });
  persistStorySaves();
}
function storyMarkBuilt(kind) {
  if (!Object.prototype.hasOwnProperty.call(story.built, kind)) return null;
  if (story.built[kind]) return null;
  story.built[kind] = true;
  persistStory();
  if (typeof updateStoryCard === "function") updateStoryCard();
  if (story.phase === 1 && (kind === "proton" || kind === "neutron" || kind === "hydrogen")) {
    if (story.built.proton && story.built.neutron && story.built.hydrogen) return reachCheckpoint(1, "First Matter");
  }
  if (story.phase === 3 && (kind === "water" || kind === "co2")) {
    if (story.built.water && story.built.co2) return reachCheckpoint(3, "First Molecules");
  }
  return null;
}
function reachCheckpoint(n, name) {
  if (story.checkpoints >= n) return null;
  story.checkpoints = n;
  // Phase map: Checkpoints 1 to 3 advance one phase each; 4 and 5
  // sit in Phase 5 (First Life); 6 opens Phase 6 (Chain of Life);
  // 7 fills the Chain and unlocks the Planetary epilogue. The story
  // completes at the epilogue, not at a checkpoint (completeEpilogue
  // sets story.complete), so Checkpoint 7 leaves it open.
  // Checkpoint 8 (Fruits of Life, v8) is the exception: it closes
  // the final chapter, so it completes the story itself.
  // Checkpoint 9 (Sentience, v13) closes the post-completion
  // chapter the same way: it completes the story at Phase 8.
  // Checkpoint 10 (Drake's Equation, v14) closes the final
  // chapter the same way again, at Phase 9.
  if (n <= 3) story.phase = n + 1;
  else if (n === 4 || n === 5) story.phase = 5;
  else if (n === 6 || n === 7) story.phase = 6;
  else if (n === 8) story.phase = 7;
  else if (n === 9) story.phase = 8;
  else if (n >= 10) story.phase = 9;
  if (n === 7) story.planetaryUnlocked = true;
  if (n === 8) story.complete = true;
  if (n === 9) story.complete = true;
  if (n === 10) story.complete = true;
  persistStory();
  writeStorySave(name);
  const achId = { 1: "first-matter", 2: "first-atom", 3: "first-molecules", 4: "first-world", 5: "first-shelter" }[n];
  if (achId) unlock(achId);
  if (typeof refreshViewOptions === "function") refreshViewOptions();
  if (typeof updateZoomUI === "function") updateZoomUI();
  if (typeof updateSolUI === "function") updateSolUI();
  if (typeof syncProgress === "function") syncProgress();
  if (typeof showCheckpoint === "function") showCheckpoint(name, n);
  if (typeof updateStoryCard === "function") updateStoryCard();
  return { checkpoint: n, name };
}
function storyMoleculeBuilt(formula) {
  if (!storyMode || story.phase !== 3) return;
  if (formula === "H2O") { storyMarkBuilt("water"); if (typeof buildBankCats === "function") buildBankCats(); }
  else if (formula === "CO2") storyMarkBuilt("co2");
  if (typeof updateStoryCard === "function") updateStoryCard();
}
function onQuantumProduct(type, gluonBound) {
  life.quantumBuilt++;
  if (type !== "proton" && type !== "neutron" && type !== "hydrogen") return;
  // Discovery (Atomic gate, v11): a combine counts as a discovery
  // only under the proper quantum force. A Proton or a Neutron must
  // be gluon-bound (the plan's gluon flag); Hydrogen's capture is
  // its own condition, the electron taken close and slow. Story
  // Phase 1 reads the same qualifying combines, so finishing
  // Phase 1 IS the unlock and the two systems cannot disagree.
  if (type !== "hydrogen" && !gluonBound) return;
  noteDiscovery(type);
  if (storyMode && story.phase === 1) storyMarkBuilt(type);
}
/* Progression tree nodes, in order. Locked nodes show what builds them. */
const TREE_NODES = [
  { id: "quantum", name: "Quantum Components", hint: "Awake in the void. This is where everything begins." },
  { id: "proton", name: "Proton", hint: "Combine 2 Up + 1 Down" },
  { id: "neutron", name: "Neutron", hint: "Combine 1 Up + 2 Down" },
  { id: "electron", name: "Electron", hint: "A lepton, ready to be captured by a proton" },
  { id: "hydrogen", name: "Hydrogen", hint: "Capture an Electron with a Proton" },
  { id: "atom", name: "Stable Atom", hint: "Hold a nucleus with electrons in orbit range for 3 seconds" },
  { id: "bonds", name: "Molecular Bonds", hint: "Finish the Atomic phase to reach the Molecular view" },
  { id: "water", name: "Water", hint: "Build H2O in the Molecular view" },
  { id: "co2", name: "Carbon Dioxide", hint: "Build CO2 in the Molecular view" },
  { id: "macro", name: "Macro Bodies", hint: "Finish the Molecular phase to reach the Macro view" },
  { id: "world", name: "First World", hint: "Shape 25 bodies into a standing stack, 4 high" },
  { id: "soilseed", name: "Soil and Seed", hint: "Lay soil in the Macro view and plant seeds in it" },
  { id: "firsttrees", name: "First Trees", hint: "Grow planted seeds into mature trees" },
  { id: "shelter", name: "The Shelter", hint: "Uproot a tree for logs, then raise two walls and a roof" },
  { id: "anomaly", name: "The Anomaly", hint: "Finish the shelter. Something wakes up." },
  { id: "firstlife", name: "First Life", hint: "Keep the creatures fed, watered, and breeding" },
  { id: "chain", name: "The Chain", hint: "Let creatures claim the niches their world makes possible" },
  { id: "sixniches", name: "Six Niches", hint: "Fill all six niches of the Chain of Life at the same time" },
  { id: "worldwhole", name: "Your World Whole", hint: "Zoom out and see your macro world as one planet" },
  { id: "mutate", name: "The Mutate Factor", hint: "Once a second creature walks the world, something changes in the seeds" },
  { id: "firstmutation", name: "First Mutation", hint: "Plant seeds and let one germinate into something new" },
  { id: "fullgarden", name: "The Full Garden", hint: "Fill all six niches of the Fruits of Life at the same time" },
  { id: "lockedworld", name: "The Locked World", hint: "Lock in Home's ecosphere, and let the world run itself" },
  { id: "thedawn", name: "The Dawn", hint: "Watch a locked world until someone wakes up in it" },
  { id: "looksback", name: "Someone Looks Back", hint: "Raise the sentient species to its first born child" },
  { id: "founding", name: "The Founding", hint: "Three revolutions after the dawn, a species becomes a civilization" },
  { id: "firstcolony", name: "First Colony", hint: "Raise the banner on another world" },
  { id: "longwatch", name: "The Long Watch", hint: "Hold the civilization together for five unbroken revolutions" }
];
/* Pure: derive node states (locked / unlocked / built) from story state. */
function treeStates(s) {
  s = s || story;
  const b = s.built || {};
  const L = s.life || {};
  return {
    quantum: s.started ? "built" : "unlocked",
    proton: b.proton ? "built" : "unlocked",
    neutron: b.neutron ? "built" : "unlocked",
    electron: "unlocked",
    hydrogen: b.hydrogen ? "built" : "unlocked",
    atom: s.checkpoints >= 2 ? "built" : (s.checkpoints >= 1 ? "unlocked" : "locked"),
    bonds: s.checkpoints >= 3 ? "built" : (s.checkpoints >= 2 ? "unlocked" : "locked"),
    water: b.water ? "built" : (s.checkpoints >= 2 ? "unlocked" : "locked"),
    co2: b.co2 ? "built" : (s.checkpoints >= 2 ? "unlocked" : "locked"),
    macro: s.checkpoints >= 4 ? "built" : (s.checkpoints >= 3 ? "unlocked" : "locked"),
    world: s.complete || s.checkpoints >= 4 ? "built" : (s.checkpoints >= 3 ? "unlocked" : "locked"),
    soilseed: (L.seeds >= 4 || s.checkpoints >= 5) ? "built" : (s.checkpoints >= 4 ? "unlocked" : "locked"),
    firsttrees: (L.trees >= 3 || s.checkpoints >= 5) ? "built" : (s.checkpoints >= 4 ? "unlocked" : "locked"),
    shelter: s.checkpoints >= 5 ? "built" : (s.checkpoints >= 4 ? "unlocked" : "locked"),
    anomaly: L.anomaly ? "built" : (s.checkpoints >= 5 ? "unlocked" : "locked"),
    firstlife: s.checkpoints >= 6 ? "built" : (L.anomaly ? "unlocked" : "locked"),
    chain: s.checkpoints >= 6 ? "built" : (L.anomaly ? "unlocked" : "locked"),
    sixniches: s.checkpoints >= 7 ? "built" : (s.checkpoints >= 6 ? "unlocked" : "locked"),
    worldwhole: s.epilogueDone ? "built" : (s.planetaryUnlocked ? "unlocked" : "locked"),
    mutate: s.mutateSeen ? "built" : (s.checkpoints >= 5 ? "unlocked" : "locked"),
    firstmutation: s.mutationSeen ? "built" : (s.mutateSeen ? "unlocked" : "locked"),
    fullgarden: s.checkpoints >= 8 ? "built" : (s.checkpoints >= 7 ? "unlocked" : "locked"),
    lockedworld: (s.sent && s.sent.locked) ? "built" : (s.checkpoints >= 7 ? "unlocked" : "locked"),
    thedawn: (s.sent && s.sent.dawned) ? "built" : ((s.sent && s.sent.locked) ? "unlocked" : "locked"),
    looksback: s.checkpoints >= 9 ? "built" : ((s.sent && s.sent.dawned) ? "unlocked" : "locked"),
    founding: (s.drake && s.drake.founded) ? "built" : (s.checkpoints >= 9 ? "unlocked" : "locked"),
    firstcolony: (s.drake && s.drake.colony) ? "built" : ((s.drake && s.drake.founded) ? "unlocked" : "locked"),
    longwatch: s.checkpoints >= 10 ? "built" : ((s.drake && s.drake.trade) ? "unlocked" : "locked")
  };
}
/* Pure: tallest support chain in a macro body list (floor counts as base). */
function computeStackHeight(list, floorY) {
  const sorted = [...list].sort((a, b) => b.y - a.y);
  const height = new Map();
  let best = 0;
  for (const b of sorted) {
    let h = 1;
    for (const o of sorted) {
      if (o === b) continue;
      const below = o.y > b.y + 2 && Math.abs(o.x - b.x) < (b.r + o.r) * 0.95 && (o.y - b.y) < (b.r + o.r) * 1.45;
      if (below) h = Math.max(h, (height.get(o) || 1) + 1);
    }
    height.set(b, h);
    if (h > best) best = h;
  }
  return best;
}
/* Phase 2 goal: a proton-neutron nucleus with 2+ electrons in orbit
   range, held continuously. Timer resets the moment it breaks up. */
function evalAtomStability(dt) {
  if (view !== "particle") return null;
  let found = null;
  for (const p of particles) {
    if (p.type !== "proton") continue;
    const cluster = particles.filter(q => (q.type === "proton" || q.type === "neutron") && Math.hypot(q.x - p.x, q.y - p.y) <= 52);
    let P = 0, N = 0, cx = 0, cy = 0;
    cluster.forEach(q => { if (q.type === "proton") P++; else N++; cx += q.x; cy += q.y; });
    if (!cluster.length || P < 1 || N < 1) continue;
    cx /= cluster.length; cy /= cluster.length;
    const E = particles.filter(q => q.type === "electron" && Math.hypot(q.x - cx, q.y - cy) <= 78).length;
    if (E >= 2) { found = { protons: P, name: ELEMENT_NAMES[P] || ("Element " + P) }; break; }
  }
  if (found) {
    storyAtomTimer += dt;
    if ((frame % 10) === 0 && typeof updateStoryCard === "function") updateStoryCard();
    if (storyAtomTimer >= 3) {
      storyAtomTimer = 0;
      story.atomName = found.name;
      life.atomsBuilt++;
      persistStory();
      return reachCheckpoint(2, "First Atom");
    }
  } else {
    storyAtomTimer = 0;
    if ((frame % 10) === 0 && typeof updateStoryCard === "function") updateStoryCard();
  }
  return null;
}
/* Phase 4 goal: 25+ bodies on screen and a standing stack 4 high, held.
   The body count is volume-weighted (Macro Combine): a combined pool
   or fused rock counts as the bodies it holds, so merging two drops
   never makes the goal harder mid-play. */
function evalWorldGoal(dt) {
  const floorY = H - 6;
  const stack = computeStackHeight(bodies, floorY);
  const weighted = macroWeightedCount(bodies);
  storyWorldInfo = { bodies: weighted, stack };
  const slowStack = bodies.filter(b => Math.hypot(b.vx, b.vy) < 0.6).length;
  if (weighted >= 25 && stack >= 4 && slowStack >= 4) storyWorldTimer += dt;
  else storyWorldTimer = 0;
  if ((frame % 10) === 0 && typeof updateStoryCard === "function") updateStoryCard();
  if (storyWorldTimer >= 3) {
    storyWorldTimer = 0;
    return reachCheckpoint(4, "First World");
  }
  return null;
}
/* Phase 5 goal (First Life): objectives in order. Soil, seeds, trees,
   and uproot progress is recorded on story.life as it happens; this
   evaluator watches for the shelter (Checkpoint 5, via the throttled
   lifeShelter detection in stepLife) and, after the anomaly, for the
   sustain conditions (Checkpoint 6). Saves happen only inside
   reachCheckpoint, as everywhere else in the story. */
function evalLifeGoal(dt) {
  if (view !== "macro" || story.phase !== 5) return null;
  const L = story.life;
  if (story.checkpoints < 5) {
    if (L.soil >= 6 && L.seeds >= 4 && L.trees >= 3 && L.uprooted >= 1 && lifeShelter) {
      story.life.shelterX = lifeShelter.x;
      persistStory();
      return reachCheckpoint(5, "First Shelter");
    }
    return null;
  }
  if (story.checkpoints >= 6) return null;
  if (L.anomaly && creatures.length >= 3 && !L.pop3) {
    L.pop3 = true;
    persistStory();
    if (typeof updateStoryCard === "function") updateStoryCard();
  }
  if (L.anomaly && L.born && L.fert && L.pop3) return reachCheckpoint(6, "First Life");
  return null;
}
/* Phase 6 goal (Chain of Life): all six niches filled at the same
   moment. The niche pass inside stepLife usually fires Checkpoint 7
   first (it watches the same condition every macro step); this
   evaluator is the story-facing backstop, and reachCheckpoint
   guards the double fire. */
function evalChainGoal(dt) {
  if (view !== "macro" || story.phase !== 6) return null;
  if (story.checkpoints >= 7) return null;
  if (typeof chainAllFilled === "function" && chainAllFilled()) return reachCheckpoint(7, "Chain of Life");
  return null;
}
/* Phase 7 goal (Fruits of Life): all six plant niches filled at the
   same moment. The plant pass inside stepLife usually fires
   Checkpoint 8 first; this evaluator is the story-facing backstop,
   and reachCheckpoint guards the double fire. Planetary stays
   unlocked from Checkpoint 7: this chapter never re-gates it. */
function evalGardenGoal(dt) {
  if (view !== "macro" || story.phase !== 7) return null;
  if (story.checkpoints >= 8) return null;
  if (typeof gardenAllFilled === "function" && gardenAllFilled()) return reachCheckpoint(8, "Fruits of Life");
  return null;
}
function resetStoryForTest() {
  story = freshStory();
  storySaves = [];
  storyMode = false;
  storyAtomTimer = 0; storyWorldTimer = 0;
  persistStory(); persistStorySaves();
}

/* ---------- Spawning: Atomic view ---------- */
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
/* Pure-ish factory: every macro body starts loose and single, with the
   full Macro Combine state layer attached (see MACRO_RULES). */
function makeMacroBody(mat, x, y, vx, vy) {
  const t = MATERIALS[mat];
  return { kind: "body", mat, x, y, vx: vx || 0, vy: vy || 0, r: t.r, mass: t.mass, rest: t.rest,
           fric: t.fric, gscale: t.gscale, color: t.color, hp: t.hp || Infinity, melt: 0,
           angle: Math.random() * 0.6 - 0.3, id: bodySeq++,
           volume: 1, form: null, cohesion: 0,
           clusterId: null, clusterSize: 1, clusterFreshAge: 0, _clusterSplash: 0, _clusterShatter: 0,
           stateKind: (MATTER_STATES[mat] || MATTER_STATES.vapor).state,
           viscosity: (MATTER_STATES[mat] || MATTER_STATES.vapor).viscosity || 0,
           reposeAngle: (MATTER_STATES[mat] || MATTER_STATES.vapor).reposeAngle || 0,
           mudFrom: null, mudFrozen: false, soilWetT: 0,
           // Weight, settling, pressure, heat (v16 additions):
           // localTemp is the body's OWN temperature, born at the
           // scene's ambient and afterwards its own business.
           localTemp: null, pressure: 0, compacted: false, compactT: 0,
           settled: false, clusterMass: 0, erodeT: 0, meltFilm: 0,
           compressionF: 1, plasma: false, beaded: false, immersed: false,
           wobble: Math.random() * 6.28, wobbleAmp: 0.2,
           wetT: 0, mudT: 0, fuseT: 0, fuseWith: 0, freezeT: 0, dryT: 0, mudDryT: 0,
           duneT: 0, supported: false, lockX: 0, lockY: 0,
           clumped: false, clumpCool: 0, mergeCool: 0, _splash: 0, _fracture: 0,
           freshAge: 0, nutri: mat === "fertilizer" ? 3 : 0, ageT: 0, restT: 0 };
}
function spawnBody(mat, x, y, vx, vy) {
  if (bodies.length >= MAXB) bodies.splice(0, bodies.length - MAXB + 1);
  const b = makeMacroBody(mat, x, y, vx, vy);
  bodies.push(b);
  // Story Phase 5 objective 1 counts soil as the player places it.
  if (mat === "soil" && storyMode && story.phase === 5) {
    story.life.soil++;
    persistStory();
    if (typeof updateStoryCard === "function") updateStoryCard();
  }
  return b;
}
function breakBody(b, why) {
  bodies = bodies.filter(x => x !== b);
  flashes.push({ x: b.x, y: b.y, r: 6, life: 1 });
  life.bodiesBroken++;
  if (life.bodiesBroken >= 10) unlock("demolition");
}

/* ---------- Opening scenes (v17) ----------
   Scene presets are GONE (Hayden's order): no picker, no
   buttons, no handlers. What remains is only this: a view
   entered for the very first time, with no saved scene behind
   it, opens on a starter arrangement so the sandbox is never
   a void. It is not a feature and it is never offered as a
   choice; saved scenes and player content are untouched. */
const OPENING_SCENES = {
  particle() { particles = []; burst(260, null, W / 2, H / 2, Math.min(W, H) * 0.42, 0.4); },
  molecular() {
    atoms = []; bonds = []; countedMol = new Set();
    for (let i = 0; i < 60; i++) spawnAtom("H", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6);
    for (let i = 0; i < 30; i++) spawnAtom("O", Math.random() * W, Math.random() * H, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6);
  },
  macro() {
    bodies = [];
    const cx = macroWorldW() / 2, floorY = H - 6;
    for (let row = 0; row < 4; row++) for (let colI = -2; colI <= 2; colI++) {
      const mat = (row + colI) % 2 ? "wood" : "ice";
      const t = MATERIALS[mat];
      spawnBody(mat, cx + colI * (t.r * 2 + 2), floorY - t.r - row * (t.r * 2 + 1), 0, 0);
    }
    spawnBody("boulder", cx - 190, floorY - 130, 1.6, 0);
    spawnBody("boulder", cx + 200, floorY - 200, -0.8, 0);
    spawnBody("metal", cx, 60, 0, 0);
  },
  quantum() {
    qparts = [];
    const put = (type, n, sp) => { for (let i = 0; i < n; i++) spawnQ(type, Math.random() * W, Math.random() * H, (Math.random() - 0.5) * sp, (Math.random() - 0.5) * sp); };
    put("up", 26, 0.7); put("down", 26, 0.7); put("qelectron", 10, 0.9); put("gluon", 6, 0.5);
  },
  cellular() { seedCellPond(false); }
};
function seedOpeningScene(v) {
  const fn = OPENING_SCENES[v];
  if (fn) fn();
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

/* ---------- Physics: Atomic view (v1 engine) ---------- */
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

/* ---------- Quantum Phenomena (v11) ----------
   The Atomic view has weather of its own: rare quantum phenomena
   that break the classical rules the v1 engine otherwise keeps.
   A scheduler watches the field's energy (particle count and mean
   speed): calm fields stay quiet, violent ones shimmer. When the
   accumulated energy-time crosses the threshold, one eligible
   phenomenon fires, is announced by toast, and is counted in
   life.quantumEvents. First sightings land in a witnessed set
   persisted on this device (hwgame_qphenom_v1) and shown on the
   Info screen; three distinct phenomena earn Vacuum Witness.
   The transient state (entanglement links, superposition ghosts,
   wormhole mouths, virtual pairs riding the particle list) is NOT
   saved with the scene: it dissolves on a view switch, the way a
   measurement collapses what it touches. */
const QP_DEFS = [
  { id: "tunneling",    name: "Quantum Tunneling",  desc: "A particle slips through a black hole's rim or a dense cluster and out the far side, velocity intact" },
  { id: "virtualpair",  name: "Virtual Pair Birth", desc: "A particle and its antiparticle spark out of empty space, drift apart, and annihilate back into light" },
  { id: "entanglement", name: "Entanglement",       desc: "Two particles link; excite one and the other answers instantly, until they drift too far apart" },
  { id: "superposition", name: "Superposition",     desc: "A particle splits into two translucent ghosts, then collapses back into one of them" },
  { id: "decay",        name: "Decay Event",        desc: "A neutron falls apart into a proton, an electron, and light; a strange particle cascades into lighter pieces" },
  { id: "fluctuation",  name: "Quantum Fluctuation", desc: "The vacuum shivers: a small pocket of the field takes a sudden kick of energy" },
  { id: "wormhole",     name: "Wormhole Pair",      desc: "Two linked mouths open for a few seconds; anything entering one leaves by the other" }
];
const QP_LINES = {
  tunneling: "Quantum tunneling. It should have been stopped. It was not.",
  virtualpair: "Virtual pair birth. The vacuum lends out a pair, and calls the loan in.",
  entanglement: "Entanglement. Two particles, one answer, no signal between them.",
  superposition: "Superposition. One particle, two ghosts, one outcome.",
  decay: "Decay event. What was whole is now pieces and light.",
  fluctuation: "Quantum fluctuation. The vacuum sneezes.",
  wormhole: "A wormhole pair opens. Mind the far side."
};
const QP_KEY = "hwgame_qphenom_v1";
const QP_EVENT_EVERY = 7;        // energy-seconds between phenomenon rolls
const QP_VIRTUAL_LIFE = 2.5;     // seconds a virtual pair may live
const QP_LINK_BREAK = 280;       // px past which an entanglement thread snaps
const QP_KICK_MIN = 0.75;        // velocity change that counts as an excitation
const QP_GHOST_LIFE = 2.2;       // seconds a superposition holds
const QP_WORMHOLE_LIFE = 6;      // seconds a wormhole pair stays open
let qpWitnessed = new Set();
try { qpWitnessed = new Set(JSON.parse(localStorage.getItem(QP_KEY) || "[]")); } catch (e) { qpWitnessed = new Set(); }
let qpLinks = [], qpGhosts = [], qpWormhole = null, qpClock = 0, qpTime = 0;
function persistQPWitnessed() { try { localStorage.setItem(QP_KEY, JSON.stringify([...qpWitnessed])); } catch (e) {} }
function resetQPTransient() { qpLinks = []; qpGhosts = []; qpWormhole = null; }
/* Pure: how hot is this field? The scheduler's pace scales with it. */
function qpFieldEnergy(list) {
  if (!list || !list.length) return { n: 0, mean: 0, factor: 0 };
  let s = 0;
  for (const p of list) s += Math.hypot(p.vx, p.vy);
  const mean = s / list.length;
  return { n: list.length, mean, factor: Math.min(2.2, mean * 0.3 + list.length / 260) };
}
/* One phenomenon fired: count it, announce it, and on a first
   sighting record the witness and any achievement it carries. */
function qpFire(id) {
  life.quantumEvents++;
  showToast(QP_LINES[id] || ("Quantum phenomenon: " + id));
  if (!qpWitnessed.has(id)) {
    qpWitnessed.add(id);
    persistQPWitnessed();
    if (id === "tunneling") { life.flag_tunnel = 1; unlock("tunnel-runner"); }
    if (qpWitnessed.size >= 3 && !life.flag_vacuum_witness) { life.flag_vacuum_witness = 1; unlock("vacuum-witness"); }
  }
  if (typeof renderQPPanel === "function") renderQPPanel();
  if (typeof syncProgress === "function") syncProgress();
}
/* Tunneling: a fast particle aimed at a black hole (inside its pull
   but outside its bite) or into a dense cluster reappears on the far
   side, velocity untouched. Returns the event or null. */
function qpTunnel(list, holeList) {
  for (const h of holeList || []) {
    for (const p of list) {
      if (p.photon || p.virtualPair) continue;
      const dx = h.x - p.x, dy = h.y - p.y, d = Math.hypot(dx, dy);
      if (d < h.r + p.r + 2 || d > h.r * 7 + 30) continue;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp < 2) continue;
      if ((p.vx * dx + p.vy * dy) / (sp * d) < 0.55) continue;
      p.x = 2 * h.x - p.x; p.y = 2 * h.y - p.y;
      flashes.push({ x: p.x, y: p.y, r: 5, life: 1 });
      return { kind: "tunneling", particle: p, via: "hole" };
    }
  }
  for (const p of list) {
    if (p.photon || p.virtualPair) continue;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp < 2.4) continue;
    let cx = 0, cy = 0, n = 0;
    for (const q of list) if (q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 46) { cx += q.x; cy += q.y; n++; }
    if (n < 4) continue;
    cx /= n; cy /= n;
    const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) || 1;
    if ((p.vx * dx + p.vy * dy) / (sp * d) < 0.6) continue;
    p.x = 2 * cx - p.x; p.y = 2 * cy - p.y;
    flashes.push({ x: p.x, y: p.y, r: 5, life: 1 });
    return { kind: "tunneling", particle: p, via: "cluster" };
  }
  return null;
}
/* Virtual pair birth: an electron and an antielectron appear in
   open space, tagged so the step can age them out. */
function qpVirtualPair(list) {
  for (let tries = 0; tries < 24; tries++) {
    const x = 60 + Math.random() * Math.max(60, W - 120), y = 60 + Math.random() * Math.max(60, H - 120);
    if (list.some(p => Math.hypot(p.x - x, p.y - y) < 46)) continue;
    if (holes.some(h => Math.hypot(h.x - x, h.y - y) < h.r + 40)) continue;
    const id = "vp" + Math.random();
    const a = Math.random() * 6.28;
    const e1 = spawn("electron", x - 7, y, Math.cos(a) * 0.7, Math.sin(a) * 0.7);
    const e2 = spawn("antielectron", x + 7, y, -Math.cos(a) * 0.7, -Math.sin(a) * 0.7);
    e1.virtualPair = id; e2.virtualPair = id; e1.vAge = 0; e2.vAge = 0;
    return { kind: "virtualpair", pair: [e1, e2] };
  }
  return null;
}
/* Entanglement: link the first two unlinked, unphotonic particles
   found close together. The kick transfer lives in the step. */
function qpEntangle(list) {
  const cand = list.filter(p => !p.photon && !p.virtualPair);
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
    const a = cand[i], b = cand[j];
    if (qpLinks.some(l => l.a === a || l.b === a || l.a === b || l.b === b)) continue;
    if (Math.hypot(a.x - b.x, a.y - b.y) <= 90) {
      const link = { a, b, avx: a.vx, avy: a.vy, bvx: b.vx, bvy: b.vy };
      qpLinks.push(link);
      return { kind: "entanglement", link };
    }
  }
  return null;
}
function qpEntangledKick() {
  if (!life.flag_entangled) { life.flag_entangled = 1; unlock("entangled"); }
}
/* Superposition: one particle leaves the field as two ghosts. The
   collapse, in the step, puts exactly one particle back, at one of
   the ghost positions, weighted toward the calmer ghost. */
function qpSuperpose(list) {
  const cand = list.filter(p => !p.photon && !p.virtualPair);
  if (!cand.length) return null;
  const p = cand[Math.floor(Math.random() * cand.length)];
  particles = particles.filter(q => q !== p);
  const ghost = { type: p.type, t: 0, life: QP_GHOST_LIFE,
    a: { x: p.x - 14, y: p.y, vx: p.vx - 0.8, vy: p.vy - 0.3 },
    b: { x: p.x + 14, y: p.y, vx: p.vx + 0.8, vy: p.vy + 0.3 } };
  qpGhosts.push(ghost);
  return { kind: "superposition", ghost };
}
/* Decay: a neutron prefers to fall apart (proton, electron,
   photon); a strange particle cascades into an electron and light. */
function qpDecay(list) {
  const n = list.find(p => p.type === "neutron");
  if (n) {
    particles = particles.filter(p => p !== n);
    const pr = spawn("proton", n.x, n.y, n.vx * 0.4 + 0.4, n.vy * 0.4);
    const el = spawn("electron", n.x - 6, n.y + 4, n.vx * 0.4 - 1.4, n.vy * 0.4 + 0.8);
    const ph = spawn("photon", n.x + 6, n.y - 4, 3.2, -1);
    flashes.push({ x: n.x, y: n.y, r: 5, life: 1 });
    return { kind: "decay", from: "neutron", products: [pr, el, ph] };
  }
  const s = list.find(p => p.type === "strange");
  if (s) {
    particles = particles.filter(p => p !== s);
    const el = spawn("electron", s.x, s.y, s.vx * 0.4 - 1, s.vy * 0.4 + 0.6);
    const ph = spawn("photon", s.x + 5, s.y - 3, 3.2, -1.4);
    flashes.push({ x: s.x, y: s.y, r: 5, life: 1 });
    return { kind: "decay", from: "strange", products: [el, ph] };
  }
  return null;
}
/* Fluctuation: every particle inside the radius takes a random
   kick; outside it, nothing moves. Returns the count kicked. */
function qpFluctuate(list, cx, cy, R) {
  let n = 0;
  for (const p of list) {
    if (Math.hypot(p.x - cx, p.y - cy) <= R) {
      const a = Math.random() * 6.28, m = 0.8 + Math.random() * 0.9;
      p.vx += Math.cos(a) * m; p.vy += Math.sin(a) * m;
      n++;
    }
  }
  if (n) flashes.push({ x: cx, y: cy, r: 6, life: 1 });
  return n ? { kind: "fluctuation", count: n, x: cx, y: cy } : null;
}
/* Wormhole pair: two mouths, far apart. Transport lives in the step. */
function qpWormholePair() {
  if (qpWormhole) return null;
  for (let tries = 0; tries < 20; tries++) {
    const ax = 80 + Math.random() * Math.max(60, W - 160), ay = 80 + Math.random() * Math.max(60, H - 160);
    const bx = 80 + Math.random() * Math.max(60, W - 160), by = 80 + Math.random() * Math.max(60, H - 160);
    if (Math.hypot(ax - bx, ay - by) < 260) continue;
    qpWormhole = { ax, ay, bx, by, t: 0, life: QP_WORMHOLE_LIFE };
    flashes.push({ x: ax, y: ay, r: 6, life: 1 }, { x: bx, y: by, r: 6, life: 1 });
    return { kind: "wormhole", wormhole: qpWormhole };
  }
  return null;
}
/* The scheduler plus the always-on state: virtual pairs age out
   into light, entanglement threads transfer kicks and snap with
   distance, ghosts wander and collapse, wormholes carry traffic
   and close. Runs after stepParticle in the Atomic view only. */
function stepQuantumPhenomena(dt) {
  qpTime += dt;
  // Virtual pairs: the loan comes due.
  let anyVirtual = false;
  for (const p of particles) if (p.virtualPair) { p.vAge = (p.vAge || 0) + dt; anyVirtual = true; }
  if (anyVirtual) {
    const dying = particles.filter(p => p.virtualPair && p.vAge >= QP_VIRTUAL_LIFE);
    if (dying.length) {
      const byPair = {};
      for (const p of dying) (byPair[p.virtualPair] = byPair[p.virtualPair] || []).push(p);
      const deadSet = new Set(dying);
      particles = particles.filter(p => !deadSet.has(p));
      for (const id of Object.keys(byPair)) {
        const ps = byPair[id];
        const mx = ps.reduce((s2, p) => s2 + p.x, 0) / ps.length, my = ps.reduce((s2, p) => s2 + p.y, 0) / ps.length;
        flashes.push({ x: mx, y: my, r: 5, life: 1 });
        spawn("photon", mx, my, 3.2, 0.6);
      }
    }
  }
  // Entanglement: a sharp velocity change on one side is answered
  // on the other. Stored velocities refresh every step, so only a
  // collision-scale change (not the engine's gentle damping) trips
  // the threshold, and a transferred kick never echoes back.
  if (qpLinks.length) {
    qpLinks = qpLinks.filter(link => {
      const a = link.a, b = link.b;
      if (!particles.includes(a) || !particles.includes(b)) return false;
      if (Math.hypot(a.x - b.x, a.y - b.y) > QP_LINK_BREAK) return false;
      const dax = a.vx - link.avx, day = a.vy - link.avy;
      const dbx = b.vx - link.bvx, dby = b.vy - link.bvy;
      if (Math.hypot(dax, day) > QP_KICK_MIN) { b.vx += dax; b.vy += day; qpEntangledKick(); }
      else if (Math.hypot(dbx, dby) > QP_KICK_MIN) { a.vx += dbx; a.vy += dby; qpEntangledKick(); }
      link.avx = a.vx; link.avy = a.vy; link.bvx = b.vx; link.bvy = b.vy;
      return true;
    });
  }
  // Superposition: ghosts drift; at the end of the hold, one of
  // them becomes the particle again (weighted to the calmer one).
  if (qpGhosts.length) {
    const still = [];
    for (const g of qpGhosts) {
      g.t += dt;
      for (const gh of [g.a, g.b]) {
        gh.x += gh.vx * dt * 1.6; gh.y += gh.vy * dt * 1.6;
        if (gh.x < 6) { gh.x = 6; gh.vx = Math.abs(gh.vx); } if (gh.x > W - 6) { gh.x = W - 6; gh.vx = -Math.abs(gh.vx); }
        if (gh.y < 6) { gh.y = 6; gh.vy = Math.abs(gh.vy); } if (gh.y > H - 6) { gh.y = H - 6; gh.vy = -Math.abs(gh.vy); }
      }
      if (g.t >= g.life) {
        const calm = Math.hypot(g.a.vx, g.a.vy) <= Math.hypot(g.b.vx, g.b.vy) ? g.a : g.b;
        const pick = Math.random() < 0.65 ? calm : (calm === g.a ? g.b : g.a);
        spawn(g.type, pick.x, pick.y, pick.vx, pick.vy);
        flashes.push({ x: pick.x, y: pick.y, r: 5, life: 1 });
      } else still.push(g);
    }
    qpGhosts = still;
  }
  // Wormholes: entering one mouth leaves by the other, velocity
  // preserved, with a short per-particle cooldown against ping-pong.
  if (qpWormhole) {
    const wh = qpWormhole;
    wh.t += dt;
    if (wh.t >= wh.life) {
      flashes.push({ x: wh.ax, y: wh.ay, r: 6, life: 1 }, { x: wh.bx, y: wh.by, r: 6, life: 1 });
      qpWormhole = null;
    } else {
      for (const p of particles) {
        if (p._whCool && p._whCool > qpTime) continue;
        const dA = Math.hypot(p.x - wh.ax, p.y - wh.ay), dB = Math.hypot(p.x - wh.bx, p.y - wh.by);
        const from = dA <= 14 ? "a" : (dB <= 14 ? "b" : null);
        if (!from) continue;
        const tx = from === "a" ? wh.bx : wh.ax, ty = from === "a" ? wh.by : wh.ay;
        const sp = Math.hypot(p.vx, p.vy) || 1;
        p.x = tx + (p.vx / sp) * 20; p.y = ty + (p.vy / sp) * 20;
        p._whCool = qpTime + 1;
        flashes.push({ x: tx, y: ty, r: 4, life: 1 });
      }
    }
  }
  // The scheduler: energy-time accumulates; a hot, crowded field
  // rolls far more often than a calm one.
  if (!particles.length) return;
  const energy = qpFieldEnergy(particles);
  qpClock += dt * (0.35 + energy.factor);
  if (qpClock < QP_EVENT_EVERY) return;
  qpClock = 0;
  const attempts = [
    ["tunneling", () => qpTunnel(particles, holes)],
    ["virtualpair", () => qpVirtualPair(particles)],
    ["entanglement", () => qpEntangle(particles)],
    ["superposition", () => qpSuperpose(particles)],
    ["decay", () => qpDecay(particles)],
    ["fluctuation", () => {
      if (particles.length < 3) return null;
      const c = particles[Math.floor(Math.random() * particles.length)];
      return qpFluctuate(particles, c.x, c.y, 70);
    }],
    ["wormhole", () => qpWormholePair()]
  ];
  for (let i = attempts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const tmp = attempts[i]; attempts[i] = attempts[j]; attempts[j] = tmp; }
  for (const [id, fn] of attempts) {
    if (fn()) { qpFire(id); break; }
  }
}
function qpListHTML() {
  return QP_DEFS.map(d => {
    const seen = qpWitnessed.has(d.id);
    return "<div class='ms " + (seen ? "done" : "") + "'><b>" + (seen ? "Witnessed" : "Unseen") + "</b> " + d.name + " - " + d.desc + "</div>";
  }).join("");
}
function renderQPPanel() {
  const box = document.getElementById("qpListInfo");
  if (box) box.innerHTML = qpListHTML();
}
function resetQPForTest() {
  qpWitnessed = new Set(); persistQPWitnessed();
  resetQPTransient();
  qpClock = 0; qpTime = 0;
  life.quantumEvents = 0; life.flag_tunnel = 0; life.flag_entangled = 0; life.flag_vacuum_witness = 0;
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
  const tally = {}; const newly = [];
  for (const m of found) {
    tally[m.name] = (tally[m.name] || 0) + 1;
    const key = m.ids.join(",");
    if (!countedMol.has(key)) {
      countedMol.add(key);
      life.moleculesBuilt++;
      if (m.formula === "H2O") life.waterBuilt++;
      if (m.formula === "CO2") life.co2Built++;
      newly.push(m);
    }
  }
  if (life.moleculesBuilt >= 1) unlock("first-molecule");
  if (life.waterBuilt >= 1) unlock("water-maker");
  if (life.moleculesBuilt >= 10) unlock("architect");
  for (const m of newly) storyMoleculeBuilt(m.formula);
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
/* Macro Combine shared state: a rock fusion recorded during the
   collision passes (applied in the reaction pass, never mid-loop), a
   per-step dune-break flag (counted once per step), and the set of
   grain ids already counted into a formed dune. */
let pendingFuse = null, macroDuneBroke = false;
let countedDuneMembers = new Set();
function checkCombinedBreaks() { if (life.combinedBreaks >= 10) unlock("break-it-down"); }
/* Free one dune grain back to loose sand. Returns true if it was dune. */
function freeDuneGrain(b) {
  if (!b || b.form !== "dune") return false;
  b.form = null; b.cohesion = 0; b.duneT = 0; b.color = MATERIALS.sand.color;
  macroDuneBroke = true;
  return true;
}
function stepMacro(dt) {
  const G = parseFloat(ui.gravity.value), temp = parseFloat(ui.temp.value), ts = parseFloat(ui.timescale.value);
  const floorY = H - 6, grav = G * 0.16;
  stepBuoyancy(dt);   // fluid lift reads last pass's clusters (addition 3)
  for (const b of bodies) { b.supported = false; if (b.clumpCool > 0) b.clumpCool -= dt; if (b.mergeCool > 0) b.mergeCool -= dt; }
  for (const b of [...bodies]) {
    // Ice melts at high temperature and becomes a water drop. The
    // temperature that matters is the LOCAL one (Terrain, v10):
    // ice on a cold peak outlasts ice in a warm valley under the
    // same sky. The Sol leans on the melt: a dim star barely
    // thaws, a fierce one melts at double pace (Sol + Weather, v9).
    if (b.mat === "snow" && bodyTemp(b) > 10) {
      b.melt += dt;
      if (b.melt > 1.2) {
        const w = MATERIALS.water;
        b.mat = "water"; b.r = w.r; b.mass = w.mass; b.rest = w.rest; b.fric = w.fric; b.color = w.color;
        b.melt = 0; b.form = null; breakSettle(b); refreshMatterState(b);
        flashes.push({ x: b.x, y: b.y, r: 4, life: 0.6 });
        continue;
      }
    }
    // Local heat (addition 3) drives the melt now, not the
    // scene slider: bodyTemp is the body's own temperature,
    // falling back to the ambient (slider through the lapse)
    // only until the heat pass has claimed the body.
    if (b.mat === "ice" && bodyTemp(b) > 55) {
      b.melt += dt * solFactor("melt", getSol());
      if (b.melt > 2.4) {
        b.melt = 0; b.r -= 1;
        if (b.r <= 5) {
          const w = MATERIALS.water;
          b.mat = "water"; b.r = w.r; b.mass = w.mass; b.rest = w.rest; b.fric = w.fric; b.color = w.color; b.hp = Infinity;
          // A frozen pool melts back into a pool, not a single drop.
          if (macroBodyVolume(b) > 1) { b.form = "pool"; b.r = waterRadius(b.volume); b.mass = w.mass * b.volume; b.rest = 0.15; b.fric = 0.03; }
          flashes.push({ x: b.x, y: b.y, r: 5, life: 0.7 });
          continue;
        }
      }
    }
    // Dune grains are locked piles: gravity barely moves them.
    // A SETTLED cluster (addition 2) is heavier still: gravity
    // barely moves it and its velocity bleeds off every step,
    // until something breaks the settle.
    b.vy += grav * b.gscale * (b.form === "dune" ? 0.15 : (b.settled ? 0.1 : 1)) * dt * ts * 3.2;
    if (b.settled) { const damp = Math.pow(0.45, Math.max(0.1, dt)); b.vx *= damp; b.vy *= damp; }
    b.vx *= 0.999; b.vy *= 0.999;
    b.x += b.vx * dt * ts * 1.6; b.y += b.vy * dt * ts * 1.6;
    b.angle += b.vx * 0.008 * dt;
    // Wind carries the light loose things (v16): leaves ride it
    // far, seeds ride it a shorter, plantable distance.
    if ((b.mat === "leaf" || b.mat === "seed") && typeof weather !== "undefined" && weather && !b.supported && !b.settled) {
      b.vx += windDirXOf(weather) * windSpeedOf(weather) * (b.mat === "leaf" ? 0.020 : 0.011) * dt * windAltitudeFactor(b.x) * bodyMobility(b);
    }
    // Pool slosh: the wobble phase always advances, the amplitude
    // rings down toward a calm baseline after each excitation.
    b.wobble += dt * (0.12 + b.wobbleAmp * 0.3);
    if (b.wobbleAmp > 0.15) b.wobbleAmp = Math.max(0.15, b.wobbleAmp - dt * 0.02);
    // The plane loops (v15): a body that crosses the east edge
    // comes around the west with its velocity kept. There are
    // no walls on a cylinder.
    b.x = wrapWorldX(b.x);
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * b.rest; }
    const gy = groundY(b.x);
    const impact = macroFloorHit(b, gy);
    if (b.y + b.r >= gy - 0.5) b.supported = true;
    if (impact > 0.5) {
      // Impacts heat the contact (addition 3), and a hard enough
      // landing breaks a settle (addition 2): the break line
      // scales with the cluster's own weight.
      depositHeat(b, impact * impact * HEAT_RULES.impactHeat * (b.mass || 1));
      if (b.settled && impact > SETTLE_RULES.breakBase + (b.clusterMass || 0) * SETTLE_RULES.breakPerMass) breakSettle(b);
    }
    // Slopes act (Terrain, v10): a resting body on ground steeper
    // than the slide line creeps downhill, faster the steeper it
    // is. Water is slipperier: a pool creeps on a much gentler
    // slope and settles where the ground bottoms out (slope zero
    // at a basin). Dune grains are locked piles and never creep.
    if (b.supported && G > 0 && b.form !== "dune" && !b.settled) {
      const sl = groundSlope(b.x), mstate = matterStateFor(b);
      if (mstate.state === "liquid") {
        // Liquids answer even a gentle slope, but viscosity is
        // the brake: water runs, mud only oozes (v16).
        if (Math.abs(sl) > TERRAIN_RULES.poolCreepSlope) b.x += sl * matterFlowSpeed(b) * dt;
      } else if (mstate.state === "granular") {
        // A granular pile holds until the slope passes its own
        // repose angle: dry sand spills early, soil holds steep
        // faces that become mounds and cliffs (v16). Overburden
        // pins the buried grains (addition 2): the creep is
        // scaled by the grain's mobility under its load.
        const reposeSlope = Math.tan((mstate.reposeAngle || 30) * Math.PI / 180);
        if (Math.abs(sl) > reposeSlope) b.x += sl * Math.min(1.1, (Math.abs(sl) - reposeSlope) * 2 + 0.3) * dt * bodyMobility(b);
      } else if (Math.abs(sl) > TERRAIN_RULES.slideSlope * (frictionBetween(b, "rock", "static") / 0.585)) {
        // Solids slide by their friction against the ground
        // (addition 3): ice goes early and far, rubber holds.
        b.x += sl * Math.min(1.4, (Math.abs(sl) - TERRAIN_RULES.slideSlope) * 3 + 0.35) * dt;
      }
    }
    if (b.mat === "water" && impact > 1.5) b.wobbleAmp = Math.min(1.2, 0.3 + impact * 0.07);
    if (planSplash(b, impact)) {
      b._splash = Math.max(b._splash, impact);
      if (b.clusterId && macroBodyVolume(b) <= 1) b._clusterSplash = b.clusterId;
    }
    if (planClusterShatter(b, impact) && b.clusterId) b._clusterShatter = b.clusterId;
    if (planFracture(b, impact)) b._fracture = Math.max(b._fracture, impact);
    if (b.form === "dune" && impact > MACRO_RULES.duneBreakSpeed) freeDuneGrain(b);
    if (impact > 10) damageBody(b, impact - 7, false);
    // Dune lock: hold the grain at its locked spot. A hard knock that
    // displaces it past the lock radius frees it back to loose sand.
    if (b.form === "dune") {
      const disp = Math.hypot(b.x - b.lockX, b.y - b.lockY);
      if (disp > b.r * 1.2) freeDuneGrain(b);
      else { b.x += (b.lockX - b.x) * 0.55; b.y += (b.lockY - b.y) * 0.55; b.vx *= 0.4; b.vy *= 0.4; }
    }
    // Soil does not roll: a supported patch sheds sideways motion.
    if (b.mat === "soil" && b.supported) b.vx *= Math.pow(0.5, dt);
    // A resting log settles its angle to the nearest 15 degrees, so
    // walls and roofs nudged into place stay where they land.
    if (b.mat === "log" && b.supported && Math.hypot(b.vx, b.vy) < 0.35) {
      const snapA = Math.round(b.angle / (Math.PI / 12)) * (Math.PI / 12);
      b.angle += (snapA - b.angle) * Math.min(1, 0.25 * dt);
    }
  }
  // Pair collisions, two relaxation passes so stacks settle and pile.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        // Wrapped distance (v15): two bodies on opposite sides
        // of the seam are neighbors on the cylinder, and collide
        // as such.
        let dx = b.x - a.x;
        const wwp = macroWorldW();
        let seamShift = 0;
        if (dx > wwp / 2) { dx -= wwp; seamShift = -wwp; }
        else if (dx < -wwp / 2) { dx += wwp; seamShift = wwp; }
        const dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.r + b.r;
        if (d === 0 || d >= min) continue;
        // While this pair interacts, b stands at its wrapped
        // copy next to a, so bouncePair (shared with the flat
        // views, which must never wrap) sees the true geometry;
        // the shift comes back off when the pair is done.
        if (seamShift) b.x += seamShift;
        // Linked water superimposes (v16): it does not bounce
        // off itself. The cohesion springs in the reaction pass
        // carry its motion as waves instead of a merged sphere.
        const linkedWater = a.mat === "water" && b.mat === "water" &&
          macroBodyVolume(a) <= 1 && macroBodyVolume(b) <= 1;
        const rest = Math.min(a.rest, b.rest);
        const closing = linkedWater ? 0 : bouncePair(a, b, rest);
        // Tangential friction so piles grip instead of skating.
        const nx = dx / (d || 1), ny = dy / (d || 1);
        const tx = -ny, ty = nx, relT = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
        // Pair friction (addition 3): the tangential grip is the
        // PAIR's kinetic coefficient, not the weaker body's own.
        const muPair = frictionBetween(a, b, "kinetic");
        const fImp = linkedWater ? 0 : relT * muPair * 0.12, tm = a.mass + b.mass;
        // Frictional heating: a loaded slide warms both contact
        // faces, and an ice face near melting grows its melt
        // film, which slickens the pair further (addition 3).
        if (!linkedWater && Math.abs(relT) > 0.4) {
          const load = Math.min(a.mass, b.mass) + Math.max(a.pressure || 0, b.pressure || 0) * 0.4;
          const heat = frictionHeat(muPair, load, Math.abs(relT));
          if (heat > 0.001) { depositHeat(a, heat * 0.5); depositHeat(b, heat * 0.5); }
          for (const ice of [a, b]) {
            if (ice.mat === "ice" && bodyTemp(ice) > 30) ice.meltFilm = Math.min(1, (ice.meltFilm || 0) + 0.02 * Math.abs(relT));
          }
        }
        a.vx += tx * fImp * (2 * b.mass / tm); a.vy += ty * fImp * (2 * b.mass / tm);
        b.vx -= tx * fImp * (2 * a.mass / tm); b.vy -= ty * fImp * (2 * a.mass / tm);
        if (pass === 0 && closing > 6) {
          if (a.mat === "boulder" || a.form === "fused") damageBody(b, (closing - 4.5) * 2.2, true);
          if (b.mat === "boulder" || b.form === "fused") damageBody(a, (closing - 4.5) * 2.2, true);
        }
        if (pass === 0 && closing > 0) {
          // Macro Combine impact events, applied in the reaction pass.
          if (closing > MACRO_RULES.duneBreakSpeed) { freeDuneGrain(a); freeDuneGrain(b); }
          if (closing > MACRO_RULES.wetBreakSpeed) {
            if (a.form === "wet") { a.clumped = false; a.clumpCool = 40; }
            if (b.form === "wet") { b.clumped = false; b.clumpCool = 40; }
          }
          if (planSplash(a, closing)) a._splash = Math.max(a._splash, closing);
          if (planSplash(b, closing)) b._splash = Math.max(b._splash, closing);
          // A hard pair impact breaks settles too (addition 2).
          if (closing > SETTLE_RULES.breakBase + (a.clusterMass || 0) * SETTLE_RULES.breakPerMass) breakSettle(a);
          if (closing > SETTLE_RULES.breakBase + (b.clusterMass || 0) * SETTLE_RULES.breakPerMass) breakSettle(b);
          if (planFracture(a, closing)) a._fracture = Math.max(a._fracture, closing);
          if (planFracture(b, closing)) b._fracture = Math.max(b._fracture, closing);
          if (!pendingFuse && planRockFuse(a, b, closing)) pendingFuse = [a, b];
          if (a.mat === "water" && closing > 1.5) a.wobbleAmp = Math.min(1.2, 0.3 + closing * 0.07);
          if (b.mat === "water" && closing > 1.5) b.wobbleAmp = Math.min(1.2, 0.3 + closing * 0.07);
          // Water that just slammed together does not merge this
          // moment, even though the bounce leaves it moving slowly:
          // merging is for drops that meet gently.
          if (closing > MACRO_RULES.waterMergeSpeed) {
            if (a.mat === "water") a.mergeCool = 12;
            if (b.mat === "water") b.mergeCool = 12;
          }
        }
        if (seamShift) b.x -= seamShift;
      }
    }
  }
  macroReactions(dt, temp, floorY);
  if (macroDuneBroke) { macroDuneBroke = false; life.duneBreaks++; life.combinedBreaks++; checkCombinedBreaks(); }
  // First Life ecosystem pass: pool aging, seed planting, tree
  // growth, creature AI, extinction and reseeding (v6).
  stepLife(dt);
  // Sol + Weather pass (v9): evaporation, vapor, clouds, and the
  // Weather Phenomena engine run over the settled world.
  stepWeather(dt);
  // High ground watch (Terrain, v10): the greatest altitude any
  // body or creature currently stands at is the world's record.
  if ((frame % 20) === 0) {
    let top = life.altitudeReached || 0;
    for (const b of bodies) { const a = altitudeAt(b.x); if (a > top) top = a; }
    for (const c of creatures) { const a = altitudeAt(c.x); if (a > top) top = a; }
    if (top > (life.altitudeReached || 0)) {
      life.altitudeReached = top;
      if (top >= 60) unlock("high-ground");
    }
  }
}

/* ---------- Macro Combine: reaction pass ----------
   Runs once per stepMacro, after movement and collisions. Applies the
   recorded fusions and splits, then the contact and temperature rules:
   water merging, sand soaking, mud, rock heat fusion, freezing,
   drying, and dune settling, avalanching, and cluster counting. */
function absorbWaterUnit(s, w) {
  // Consume one drop of volume from w; returns true if w is used up.
  if (macroBodyVolume(w) > 1) {
    w.volume -= 1;
    w.r = waterRadius(w.volume);
    w.mass = MATERIALS.water.mass * w.volume;
    if (w.volume < 2) w.form = null;
    return false;
  }
  return true;
}
function soakSand(s, w) {
  if (absorbWaterUnit(s, w)) bodies = bodies.filter(x => x !== w);
  s.form = "wet"; s.cohesion = 2;
  s.mass = MATERIALS.sand.mass * MACRO_RULES.wetMassFactor;
  s.color = WET_SAND_COLOR; s.fric = 0.85; s.rest = 0.02;
  s.wetT = 0; s.clumped = false;
  life.wetSandMade++;
  unlock("wet-sand");
  flashes.push({ x: s.x, y: s.y, r: 5, life: 0.7 });
}
function muddySand(s, w) {
  // absorbWaterUnit always takes exactly one drop of volume from w.
  if (absorbWaterUnit(s, w)) bodies = bodies.filter(x => x !== w);
  s.form = "mud"; s.cohesion = 0.5; s.mudFrom = "sand";
  s.volume = macroBodyVolume(s) + 1;
  s.mass = MATERIALS.sand.mass * MACRO_RULES.wetMassFactor + MATERIALS.water.mass;
  s.color = MUD_COLOR; s.fric = 0.08; s.rest = 0.3;
  s.mudT = 0; s.clumped = false;
  flashes.push({ x: s.x, y: s.y, r: 5, life: 0.7 });
}
/* Soil plus water is mud with a memory: dried out, it goes
   back to being soil, not sand (v16). */
function muddySoil(s, w) {
  if (absorbWaterUnit(s, w)) bodies = bodies.filter(x => x !== w);
  s.form = "mud"; s.cohesion = 0.2; s.mudFrom = "soil";
  s.color = MUD_COLOR; s.fric = 0.12; s.rest = 0.25; s.soilWetT = 0;
  refreshMatterState(s);
  flashes.push({ x: s.x, y: s.y, r: 5, life: 0.7 });
}
function dryWetSand(b, floorY) {
  breakSettle(b);   // a state change breaks a settle (addition 2)
  b.form = null; b.cohesion = 0; b.clumped = false;
  b.mass = MATERIALS.sand.mass; b.color = MATERIALS.sand.color;
  b.fric = MATERIALS.sand.fric; b.rest = MATERIALS.sand.rest;
  b.dryT = 0;
  life.wetSandDried++;
  // The water leaves as a drop beside the grain (steam puff flash).
  flashes.push({ x: b.x, y: b.y - b.r - 2, r: 7, life: 0.8 });
  if (bodies.length < MAXB) {
    bodies.push(makeMacroBody("water", b.x + b.r + MATERIALS.water.r + 4, Math.min(b.y, groundY(b.x) - MATERIALS.water.r), 0.6, -0.5));
  }
}
function dryMud(b) {
  breakSettle(b);   // a state change breaks a settle (addition 2)
  if (b.mudFrom === "soil" || b.mat === "soil") {
    b.form = null; b.cohesion = 0; b.mudFrom = null; b.mudFrozen = false;
    b.color = MATERIALS.soil.color; b.fric = MATERIALS.soil.fric; b.rest = MATERIALS.soil.rest;
    b.mudDryT = 0; refreshMatterState(b);
    return b;
  }
  b.form = "wet"; b.cohesion = 2; b.volume = 1; b.mudFrom = null; b.mudFrozen = false;
  b.mass = MATERIALS.sand.mass * MACRO_RULES.wetMassFactor;
  b.color = WET_SAND_COLOR; b.fric = 0.85; b.rest = 0.02;
  b.mudDryT = 0; refreshMatterState(b);
  return b;
}
function freezeBody(b) {
  const t = MATERIALS.ice;
  b.mat = "ice"; b.form = null; b.color = t.color; b.rest = t.rest; b.fric = t.fric;
  b.hp = t.hp; b.melt = 0; b.freezeT = 0;
  flashes.push({ x: b.x, y: b.y, r: 6, life: 0.8 });
}
function formDune(b) {
  b.form = "dune"; b.cohesion = 1;
  b.lockX = b.x; b.lockY = b.y; b.duneT = 0;
  b.color = DUNE_COLOR;
}
function macroReactions(dt, temp, floorY) {
  // 1. A recorded rock fusion (hard impact, or heat from last frame).
  if (pendingFuse) {
    const pair = pendingFuse; pendingFuse = null;
    const a = pair[0], b = pair[1];
    if (bodies.includes(a) && bodies.includes(b) && a !== b) {
      const fused = fuseRocks(a, b);
      bodies = bodies.filter(x => x !== a && x !== b);
      bodies.push(fused);
      life.rocksFused++;
      unlock("rock-solid");
      flashes.push({ x: fused.x, y: fused.y, r: 7, life: 1 });
    }
  }
  // 2. Recorded splits: clusters tear along their links, legacy
  //    pools splash, fused rocks fracture.
  const tornClusters = new Set(), shatteredClusters = new Set();
  for (const b of bodies) {
    if (b._clusterSplash) tornClusters.add(b._clusterSplash);
    if (b._clusterShatter) shatteredClusters.add(b._clusterShatter);
    b._clusterSplash = 0; b._clusterShatter = 0;
  }
  for (const id of tornClusters) tearMatterCluster(id, MACRO_RULES.splashSpeed + 1, "splash");
  for (const id of shatteredClusters) tearMatterCluster(id, 12, "shatter");
  const splits = [];
  for (const b of bodies) {
    if (b._fracture && planFracture(b, b._fracture)) splits.push(["fracture", b]);
    else if (b._splash && planSplash(b, b._splash) && macroBodyVolume(b) > 1) splits.push(["splash", b]);
    b._splash = 0; b._fracture = 0;
  }
  for (const [kind, b] of splits) {
    if (!bodies.includes(b)) continue;
    if (kind === "splash") {
      bodies = bodies.filter(x => x !== b).concat(splashBodies(b));
      life.splashes++; life.combinedBreaks++; checkCombinedBreaks();
      unlock("make-waves");
      flashes.push({ x: b.x, y: b.y, r: 8, life: 0.9 });
    } else {
      bodies = bodies.filter(x => x !== b).concat(fractureBodies(b));
      life.rocksFractured++; life.combinedBreaks++; checkCombinedBreaks();
      flashes.push({ x: b.x, y: b.y, r: 9, life: 1 });
    }
  }
  // 3. Contact pass: support flags, soak timers, rock heat timers.
  //    Timers only; bodies change in the apply steps below.
  const soakPlans = [], touchedSand = new Set(), hotRocks = new Set();
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d > a.r + b.r + 2.5) continue;
      if (b.y > a.y + 2) a.supported = true; else if (a.y > b.y + 2) b.supported = true;
      // Wet sand cohesion: grains in contact match velocities, so a
      // clump moves and stacks as one sticky mass. A medium impact
      // (collision pass) sets clumpCool, which holds cohesion off
      // until the grains have settled back together.
      if (a.form === "wet" && b.form === "wet" && a.clumpCool <= 0 && b.clumpCool <= 0) {
        const mvx = (a.vx + b.vx) / 2, mvy = (a.vy + b.vy) / 2;
        a.vx += (mvx - a.vx) * 0.12; a.vy += (mvy - a.vy) * 0.12;
        b.vx += (mvx - b.vx) * 0.12; b.vy += (mvy - b.vy) * 0.12;
        a.clumped = true; b.clumped = true;
      }
      const s = a.mat === "sand" || a.mat === "soil" ? a : (b.mat === "sand" || b.mat === "soil" ? b : null);
      const w = a.mat === "water" ? a : (b.mat === "water" ? b : null);
      if (s && w && s !== w) {
        if (s.mat === "sand") touchedSand.add(s);
        if (s.mat === "soil" && s.form === null) {
          // Soil drinks differently: enough contact and the
          // patch itself becomes mud, a slow liquid (v16).
          s.soilWetT = (s.soilWetT || 0) + dt;
          if (s.soilWetT >= MACRO_RULES.wetContactTime && !soakPlans.some(p => p[0] === s)) soakPlans.push([s, w, "soil-mud"]);
        } else if (s.form === null) {
          s.wetT += dt;
          if (s.wetT >= MACRO_RULES.wetContactTime && !soakPlans.some(p => p[0] === s)) soakPlans.push([s, w, "wet"]);
        } else if (s.form === "wet") {
          s.mudT += dt;
          if (s.mudT >= MACRO_RULES.wetContactTime && !soakPlans.some(p => p[0] === s)) soakPlans.push([s, w, "mud"]);
        }
      }
      if (isRockFamily(a) && isRockFamily(b) && temp > MACRO_RULES.fuseHeatTemp) {
        const holder = a.id < b.id ? a : b, other = holder === a ? b : a;
        hotRocks.add(holder);
        if (holder.fuseWith === other.id) holder.fuseT += dt; else { holder.fuseWith = other.id; holder.fuseT = dt; }
        if (holder.fuseT >= MACRO_RULES.fuseHeatTime && !pendingFuse) pendingFuse = [a, b];
      }
    }
  }
  for (const b of bodies) {
    if (b.mat === "sand" && !touchedSand.has(b)) { b.wetT = 0; b.mudT = 0; }
    if (b.mat === "soil" && b.form === null && !soakPlans.some(p => p[0] === b) &&
        !bodies.some(o => o.mat === "water" && Math.hypot(o.x - b.x, o.y - b.y) <= b.r + o.r + 2.5)) b.soilWetT = 0;
    if (isRockFamily(b) && !hotRocks.has(b)) { b.fuseT = 0; b.fuseWith = 0; }
  }
  // 4. Apply soaks: dry sand drinks a drop and turns wet; wet sand
  //    drinks another and turns to mud.
  for (const [s, w, kind] of soakPlans) {
    if (!bodies.includes(s) || !bodies.includes(w)) continue;
    if (kind === "wet" && s.form === null) soakSand(s, w);
    else if (kind === "mud" && s.form === "wet") muddySand(s, w);
    else if (kind === "soil-mud" && s.mat === "soil" && s.form === null) muddySoil(s, w);
  }
  // 5. Clusters form and answer (v16): same-state particles in
  //    reach link up where they lie. Nothing merges into a
  //    bigger sphere; the link count is the old merge's book-
  //    keeping, kept so the world's counters stay honest.
  const mergesBefore = poolClusters(bodies).reduce((s, c) => s + c.count - 1, 0);
  updateMatterClusters(bodies);
  const mergesNow = poolClusters(bodies).reduce((s, c) => s + c.count - 1, 0);
  if (mergesNow > mergesBefore) life.waterMerges += mergesNow - mergesBefore;
  applyMatterSprings(bodies, dt);
  // 5b. The local fields (v16 additions 2 and 3), all riding
  //     passes that already exist: overburden accumulates down
  //     the stacks, soil compacts under it, matter compresses,
  //     heat conducts across the contact set built above, and
  //     settled grains in water contact erode loose.
  computePressures(bodies);
  stepCompaction(dt);
  stepCompression(dt);
  stepHeat(dt);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      const d = Math.hypot(wrappedBodyDx(a, b), b.y - a.y);
      if (d > a.r + b.r + 2.5) continue;
      conductPair(a, b, dt);
      // Erosion: flowing water contact washes a settle loose.
      const wet = a.mat === "water" ? a : (b.mat === "water" ? b : null);
      const dry = wet === a ? b : a;
      if (wet && dry.settled) {
        dry.erodeT = (dry.erodeT || 0) + dt;
        if (dry.erodeT >= SETTLE_RULES.erodeTime) breakSettle(dry);
      }
    }
  }
  // 6. Per-body temperature timers and dune settling. Freezing
  //    and drying read the body's LOCAL temperature (addition 3
  //    supersedes the v10 position-only read): the ambient
  //    baseline still comes from the slider through the lapse,
  //    but a heated or chilled body transitions by its own heat.
  for (const b of [...bodies]) {
    const lt = bodyTemp(b);
    if (b.mat === "water") {
      if (lt < MACRO_RULES.freezeTemp) { b.freezeT += dt; if (b.freezeT >= MACRO_RULES.freezeTime) freezeBody(b); }
      else b.freezeT = 0;
    }
    if (b.form === "wet") {
      // Drying runs on heat, and the Sol hurries it (v9).
      if (lt > MACRO_RULES.dryTemp) { b.dryT += dt * solFactor("dry", getSol()); if (b.dryT >= MACRO_RULES.dryTime) dryWetSand(b, floorY); }
      else b.dryT = 0;
    }
    if (b.form === "mud") {
      // Mud freezes solid in the cold and softens again in the
      // warmth: a state change, not a new material (v16).
      if (lt < MACRO_RULES.freezeTemp) { b.freezeT += dt; if (b.freezeT >= MACRO_RULES.freezeTime) { b.mudFrozen = true; refreshMatterState(b); } }
      else if (lt > 14) { b.mudFrozen = false; b.freezeT = 0; refreshMatterState(b); }
      if (lt >= MACRO_RULES.mudDryTemp) { b.mudDryT += dt * solFactor("dry", getSol()); if (b.mudDryT >= MACRO_RULES.mudDryTime) dryMud(b); }
      else b.mudDryT = 0;
    }
    if (b.mat === "sand" && b.form === null) {
      if (b.supported && Math.hypot(b.vx, b.vy) < 0.4) { b.duneT += dt; if (b.duneT >= MACRO_RULES.duneSettleTime) formDune(b); }
      else b.duneT = 0;
    }
  }
  // 7. Dunes: avalanches and cluster counting.
  updateDunes(floorY);
}
function updateDunes(floorY) {
  const dunes = bodies.filter(b => b.form === "dune");
  if (!dunes.length) return;
  // Avalanche: a dune grain with nothing under it falls, and a grain
  // perched steeply above a lower neighbour rolls down toward it.
  for (const b of dunes) {
    if (b.form !== "dune") continue;
    let supported = b.y + b.r >= groundY(b.x) - 2;
    if (!supported) {
      for (const o of bodies) {
        if (o === b) continue;
        const dx = Math.abs(o.x - b.x), dy = o.y - b.y;
        if (dx < b.r * 1.1 && dy > b.r * 0.5 && dy < b.r * 2.6) { supported = true; break; }
      }
    }
    if (!supported) { freeDuneGrain(b); b.vy = Math.max(b.vy, 0.4); continue; }
    for (const o of dunes) {
      if (o === b || o.form !== "dune") continue;
      const dx = Math.abs(o.x - b.x), drop = o.y - b.y;
      // The face fails by its repose, and overburden lowers the
      // effective repose (addition 2): a loaded face slumps
      // sooner than a light one.
      const loadFactor = 1 - Math.min(0.45, (b.pressure || 0) * 0.03);
      if (dx >= 5 && dx <= b.r * 2.6 && drop > MACRO_RULES.duneSlopeRatio * loadFactor * dx) {
        const dir = o.x > b.x ? 1 : -1;
        const blocked = bodies.some(q => q !== b && Math.abs(q.x - (b.x + dir * (b.r + 3))) < b.r && Math.abs(q.y - b.y) < b.r);
        if (!blocked) { freeDuneGrain(b); b.vx = dir * 1.4; b.vy = 0.3; break; }
      }
    }
    // Wind migration (v16): a working wind creeps the whole
    // dune downwind, grain by grain off the windward face.
    // The grain's lock travels with it: the lock is the grain's
    // settled home, and migration is the home moving, so the
    // per-step lock pull in stepMacro does not drag the grain
    // back to where the wind found it.
    if (typeof weather !== "undefined" && weather && windSpeedOf(weather) > 0.45) {
      const creep = windDirXOf(weather) * windSpeedOf(weather) * 0.02 * (b.settled ? 0.5 : 1);
      b.x = wrapWorldX(b.x + creep);
      if (typeof b.lockX === "number") b.lockX = wrapWorldX(b.lockX + creep);
    }
  }
  // Cluster counting: flood fill over touching dune grains. A cluster
  // counts once as a formed dune when most of its grains are new to
  // the counted set, so a growing dune does not recount itself.
  const rest = bodies.filter(b => b.form === "dune");
  const seen = new Set();
  for (const s of rest) {
    if (seen.has(s)) continue;
    const cluster = [], stack = [s]; seen.add(s);
    while (stack.length) {
      const c = stack.pop(); cluster.push(c);
      for (const o of rest) if (!seen.has(o) && Math.hypot(o.x - c.x, o.y - c.y) <= c.r + o.r + 3) { seen.add(o); stack.push(o); }
    }
    if (cluster.length >= 10) unlock("dune-builder");
    if (cluster.length >= MACRO_RULES.duneMinCluster) {
      const countedShare = cluster.filter(g => countedDuneMembers.has(g.id)).length;
      if (countedShare < cluster.length / 2) { life.dunesFormed++; cluster.forEach(g => countedDuneMembers.add(g.id)); }
    }
  }
}

/* ---------- Macro world width (Orbital Mechanics, v12) ----------
   A planet's macro world is as wide as the seeds that formed it:
   width multiplier = 0.7 + 0.3 * seedCount, capped at 3x (a
   standard 3-seed world is 1.6x). The width lives in WORLD
   coordinates: physics, weather, creatures, and the heightfield
   all span macroWorldW() px, and the stage renders the full
   width scaled to fit (drawMacro squeezes world x by
   W / macroWorldW()). worldMult belongs to the macro SCENE: it
   rides saveScene / loadScene and the per-planet persistence
   like the terrain itself, so each planet's surface keeps its
   own width, and scenes from before v12 (no stamp) read as 1. */
let worldMult = 1;
/* Pure: the width multiplier of a world built from n seeds. */
function planetWorldMult(seedCount) {
  const n = typeof seedCount === "number" && isFinite(seedCount) && seedCount > 0 ? seedCount : 3;
  return Math.min(3, 0.7 + 0.3 * n);
}
/* The current macro world's width in world px. At multiplier 1
   this is exactly the stage width, the pre-v12 behavior. */
function macroWorldW() { return Math.round(Math.max(W || 0, 320) * worldMult); }

/* ---------- Terrain: elevation + altitude (v10) ----------
   The Macro ground is a HEIGHTFIELD, not a line: control points
   every TERRAIN_RULES.step px, linearly interpolated, stored per
   macro scene (it rides saveScene / loadScene and the per-planet
   persistence exactly like the weather). The default profile is
   gentle rolling hills, never flat. groundY(x) is the one reader
   every grounding system uses: bodies rest on it, pools sit and
   creep on it, soil and trees anchor through their soil bodies,
   creatures walk it, snow lies on it.
   Altitude is elevation above the old flat datum (the H - 6 line),
   at 1 px = 1 m. Air cools with altitude (the lapse rate), and
   that local temperature is what positioned systems read: pools
   freeze and ice melts by the temperature where they sit, and
   precipitation above the snow line falls as snow while the
   valley below gets rain. */
const TERRAIN_RULES = {
  step: 80,             // px between heightfield control points
  minOff: -110,         // highest a control point may rise (px above datum)
  maxOff: 44,           // deepest a control point may sink (px below datum)
  brushRadius: 130,     // the terrain tools' reach
  slideSlope: 0.32,     // steeper than this (rise over run), resting bodies slide
  poolCreepSlope: 0.05, // pools creep downhill past this gentler slope
  lapse: 0.15,          // degrees C lost per meter of altitude
  snowTemp: 10          // local temp at or under which precipitation is snow
};
function terrainPointDefault(i) {
  return Math.round(13 * Math.sin(i * 1.35 + 0.6) + 8 * Math.sin(i * 0.55 + 2.1));
}
function freshTerrain() {
  const n = Math.max(2, Math.ceil(Math.max(macroWorldW(), W, 960) / TERRAIN_RULES.step) + 1), pts = [];
  for (let i = 0; i < n; i++) pts.push(terrainPointDefault(i));
  return { pts, climates: [], climateT: -1 };
}
let terrain = freshTerrain();
function normalizeTerrain(t) {
  if (!t || !Array.isArray(t.pts) || !t.pts.length) return freshTerrain();
  return { pts: t.pts.slice(),
           climates: Array.isArray(t.climates) ? t.climates.slice() : [],
           climateT: typeof t.climateT === "number" ? t.climateT : -1 };
}
/* The heightfield's offset from the datum at x (negative = higher
   ground). Points are created lazily past the stored end, in the
   default profile's own shape, so a wider canvas never runs off
   the end of the world. */
function rawGroundOffsetAt(x) {
  const pts = terrain.pts;
  const fx = Math.max(0, x / TERRAIN_RULES.step);
  while (pts.length < Math.ceil(fx) + 2) pts.push(terrainPointDefault(pts.length));
  const i = Math.floor(fx), f = fx - i;
  const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)];
  return a + (b - a) * f;
}
/* The Macro Plane loops (v15): the surface is a cylinder, so the
   heightfield must meet itself at the seam. Over the last
   control segment before the world width, the raw profile eases
   (smoothstep) into the profile at the world's start, which
   makes groundY(WW) equal groundY(0) and the join invisible;
   past the seam the profile simply continues periodically. */
function groundOffsetAt(x) {
  const ww = macroWorldW();
  if (ww > 0 && x > ww - TERRAIN_RULES.step) {
    const t = Math.max(0, Math.min(1, (x - (ww - TERRAIN_RULES.step)) / TERRAIN_RULES.step));
    const s = t * t * (3 - 2 * t);
    const a = rawGroundOffsetAt(x), b = rawGroundOffsetAt(x - ww);
    return a + (b - a) * s;
  }
  return rawGroundOffsetAt(x);
}
function groundY(x) { return (H - 6) + groundOffsetAt(x); }
/* Rise over run of the ground at x: positive when the ground
   descends toward +x (so downhill is the +x direction). */
function groundSlope(x) {
  const d = 10;
  return (groundY(x + d) - groundY(x - d)) / (2 * d);
}
/* Meters above the datum (the old flat floor line). Valleys sit
   below it and read negative. */
function altitudeAt(x) { return (H - 6) - groundY(x); }
/* The air temperature where something actually stands: the global
   temperature cooled by the altitude lapse. */
function localTempAt(x, temp) {
  const t = typeof temp === "number" ? temp : parseFloat(ui.temp.value);
  return t - altitudeAt(x) * TERRAIN_RULES.lapse;
}
/* Pure: what falls out of the sky at x is snow when the LOCAL air
   is cold enough, rain otherwise. The same storm snows on the
   peaks and rains in the valley. */
function precipKindAt(x, temp) {
  return localTempAt(x, temp) <= TERRAIN_RULES.snowTemp ? "snow" : "rain";
}
/* Pure: tree growth thins with altitude, to half pace at the
   highest ground a player can raise. */
function altitudeGrowthFactor(x) {
  return 1 - Math.min(0.5, Math.max(0, altitudeAt(x)) * 0.003);
}
/* The terrain tools' work: raise (dir +1) or lower (dir -1) the
   control points around x under a smooth cosine falloff, clamped
   to the heightfield's limits. Amount is px of lift at the brush
   center for this stamp. Returns true when the land moved. */
function editTerrain(x, dir, amount) {
  // A locked ecosphere (v13) refuses the terrain tools.
  if (macroLockedNow()) return refuseLocked();
  const pts = terrain.pts;
  groundOffsetAt(x + TERRAIN_RULES.brushRadius);   // make sure the points exist
  let changed = false;
  for (let i = 0; i < pts.length; i++) {
    const d = Math.abs(i * TERRAIN_RULES.step - x);
    if (d > TERRAIN_RULES.brushRadius) continue;
    const fall = Math.cos((d / TERRAIN_RULES.brushRadius) * Math.PI / 2);
    const before = pts[i];
    pts[i] = Math.max(TERRAIN_RULES.minOff, Math.min(TERRAIN_RULES.maxOff, before - dir * (amount || 1) * fall));
    if (pts[i] !== before) changed = true;
  }
  if (changed) {
    life.terrainEdits++;
    // The ground moved: settles resting on it break (addition 2).
    for (const b of bodies) if (b.settled && Math.abs(b.x - x) <= TERRAIN_RULES.brushRadius + b.r) breakSettle(b);
    terrain.climateT = -1;   // the climates re-derive on the next weather pass
    if (life.terrainEdits >= 10) unlock("high-ground");
    if (typeof persistMacroScene === "function" && view === "macro") persistMacroScene(currentMacroPlanetId);
  }
  return changed;
}

/* ---------- Climate zones (v10) ----------
   The scene divides into five vertical zones, and each zone's
   climate is DERIVED from its own ground and water: average
   altitude, the water standing in it, the temperature band, and
   the sol. Climates are biases, not switches: they lean on cloud
   moisture gain, evaporation pace, and tree growth through the
   standing systems. The set re-derives every few seconds of
   weather, and whenever the land itself is edited. */
const CLIMATES = {
  temperate: { name: "Temperate", moisture: 1,    evap: 1,    growth: 1 },
  humid:     { name: "Humid",     moisture: 1.5,  evap: 0.7,  growth: 1.3 },
  coastal:   { name: "Coastal",   moisture: 1.4,  evap: 0.8,  growth: 1.25 },
  arid:      { name: "Arid",      moisture: 0.5,  evap: 1.5,  growth: 0.6 },
  alpine:    { name: "Alpine",    moisture: 0.85, evap: 0.8,  growth: 0.7 }
};
const CLIMATE_ZONES = 5;
function zoneIndexAt(x) {
  return Math.max(0, Math.min(CLIMATE_ZONES - 1, Math.floor(x / (macroWorldW() / CLIMATE_ZONES))));
}
/* Pure: one zone's climate from its counted factors. Altitude
   speaks first (high and cold is alpine), then the water: a big
   pool on low ground makes a coast, gathered water makes humidity,
   and hot dry emptiness is arid. Everything else is temperate. */
function deriveZoneClimate(f) {
  const effTemp = f.temp - f.avgAlt * TERRAIN_RULES.lapse + (f.sol - 50) * 0.1;
  if (f.avgAlt >= 40 && effTemp <= 18) return "alpine";
  if (f.maxPoolVol >= 5 && f.avgAlt <= 10) return "coastal";
  if (f.waterVol >= 6) return "humid";
  if (effTemp >= 34 && f.waterVol <= 1) return "arid";
  return "temperate";
}
/* The counted factors of one zone, read off the live world. */
function zoneFactors(z, list, temp, sol) {
  const x0 = z * macroWorldW() / CLIMATE_ZONES, x1 = (z + 1) * macroWorldW() / CLIMATE_ZONES;
  let altSum = 0, altN = 0;
  for (let x = x0; x <= x1; x += 20) { altSum += altitudeAt(x); altN++; }
  let waterVol = 0, maxPoolVol = 0;
  for (const b of list || bodies) {
    if (b.mat !== "water" || b.x < x0 || b.x >= x1) continue;
    waterVol += macroBodyVolume(b);
  }
  // The biggest pool in the zone is a cluster, not a body (v16).
  for (const c of poolClusters(list || bodies)) {
    if (c.x >= x0 && c.x < x1 && c.count > maxPoolVol) maxPoolVol = c.count;
  }
  return { avgAlt: altN ? altSum / altN : 0, waterVol, maxPoolVol,
           temp: typeof temp === "number" ? temp : parseFloat(ui.temp.value),
           sol: typeof sol === "number" ? sol : solValue };
}
function deriveClimates(list, temp, sol) {
  const out = [];
  for (let z = 0; z < CLIMATE_ZONES; z++) out.push(deriveZoneClimate(zoneFactors(z, list, temp, sol)));
  return out;
}
function refreshClimates() {
  terrain.climates = deriveClimates();
  if (new Set(terrain.climates).size >= 3 && !life.flag_three_climates) {
    life.flag_three_climates = 1;
    unlock("three-climates");
    if (typeof syncProgress === "function") syncProgress();
  }
  return terrain.climates;
}
function climateAt(x) {
  if (!terrain.climates || terrain.climates.length !== CLIMATE_ZONES) refreshClimates();
  return terrain.climates[zoneIndexAt(x)] || "temperate";
}
function climateFactorAt(kind, x) {
  const c = CLIMATES[climateAt(x)] || CLIMATES.temperate;
  return c[kind];
}
/* The whole scene's wetness, averaged over its zones: the pattern
   engine reads this when it decides how eagerly clouds build. */
function sceneWetness() {
  if (!terrain.climates || terrain.climates.length !== CLIMATE_ZONES) refreshClimates();
  let s = 0;
  for (const id of terrain.climates) s += (CLIMATES[id] || CLIMATES.temperate).moisture;
  return s / CLIMATE_ZONES;
}
function climateListHTML() {
  const cs = terrain.climates && terrain.climates.length === CLIMATE_ZONES ? terrain.climates : deriveClimates();
  return "<div class='ms'>Climate, west to east: " + cs.map(id => CLIMATES[id].name).join(" - ") + "</div>";
}

/* ---------- First Life: soil, seeds, trees, creatures (v6) ----------
   The Macro ecosystem. Trees are anchored entities that ride a soil
   body; creatures are registered clusters of meat particles (a core
   plus limb segments, each part meat or sinew) that render as one
   animal and fall back into loose meat and sinew when they die.
   Pools carry a freshness age: old water turns stagnant. Time
   thresholds are in stepMacro dt units (about 60 per second). */
const LIFE_RULES = {
  stagnantAge: 4500,       // about 75 s before a still pool turns stagnant
  freshRadius: 150,        // a fresh pool within this of a tree speeds growth
  fertRadius: 130,         // fertilizer within this speeds growth and is used up by it
  growTime: 4500,          // dt for a planted seed to reach a mature tree at x1 speed
  freshBoost: 1.8, fertBoost: 1.7,
  creatureMax: 12,         // living creatures cap, for performance
  adultAge: 25,            // seconds before a creature can breed
  reseedTime: 3000,        // about 50 s after an extinction, a wanderer arrives
  decayTime: 12000,        // remains (meat, sinew, leaf) fade after about 200 s
  sickChance: 0.4          // chance stagnant water makes a drinker sick
};
let trees = [], creatures = [];
let treeSeq = 1, creatureSeq = 1;
let ecoHadCreatures = false, reseedT = 0, shelterT = 0, lifeShelter = null, lastSeedHint = -1e9;
/* Fruits of Life (v8): per-scene ecosystem memory. mutateActive is
   the mutate factor latch: it turns on the first time two creatures
   live in this scene at once, and from then on this scene's seeds
   can mutate. ecoTreeEaten remembers that some creature has eaten
   from a tree here (one of the Fruit Bearer's triggers). Both ride
   the macro scene through saveScene / loadScene and the per-planet
   localStorage persistence, exactly like trees and creatures. */
let mutateActive = false, ecoTreeEaten = false;
// Sentience state (v13) for the live macro scene; rides the scene
// stash and the per-planet scene payload like the mutate flag.
let sentience = freshSentience();

/* ----- Water freshness ----- */
/* Pure: a pool (combined water, volume 2+) is stagnant once its age
   passes the threshold. Single drops do not age. */
function poolIsStagnant(b) {
  return !!b && b.mat === "water" && poolBodyCount(b) >= 2 && poolFreshAge(b) >= LIFE_RULES.stagnantAge;
}
function poolIsFresh(b) {
  return !!b && b.mat === "water" && poolBodyCount(b) >= 2 && !poolIsStagnant(b);
}

/* ----- Trees ----- */
function makeTree(soil) {
  return { id: treeSeq++, soilId: soil ? soil.id : 0,
           x: soil ? soil.x : 0, y: soil ? soil.y - soil.r * 0.4 : 0,
           stage: 0, growth: 0, leaves: 1,
           // Fruits of Life (v8): kind is "tree" for an ordinary tree,
           // or a plant niche id for a mutant plant. A mutant plant
           // IS its niche's holder while it lives in the trees list.
           kind: "tree", produceT: 0, drinkCool: 0,
           hue: 100 + Math.random() * 40, sway: Math.random() * 6.28 };
}
/* Pure: the growth environment around a tree. Only FRESH pools help;
   stagnant water does nothing for a tree. Fertilizer helps until
   its nutrients are used up. */
function treeEnv(tree, list) {
  let fresh = null, fert = null;
  for (const b of list || []) {
    const d = Math.hypot(b.x - tree.x, b.y - tree.y);
    if (!fresh && b.mat === "water" && poolIsFresh(b) && d <= LIFE_RULES.freshRadius) fresh = b;
    if (!fert && b.mat === "fertilizer" && (b.nutri || 0) > 0 && d <= LIFE_RULES.fertRadius) fert = b;
  }
  // Fruits of Life (v8): a Climber's canopy shelters its neighbors;
  // any plant growing within reach of a vine grows a little faster.
  const vineNear = trees.some(t => t.kind === "vine" && t !== tree && Math.hypot(t.x - tree.x, t.y - tree.y) <= 160);
  return { mult: (fresh ? LIFE_RULES.freshBoost : 1) * (fert ? LIFE_RULES.fertBoost : 1) * (vineNear ? 1.25 : 1), fresh, fert };
}
function treeStageFor(growth) { return growth >= 1 ? 2 : (growth >= 0.45 ? 1 : 0); }
/* Grow a tree by dt under an environment. Returns true on the step
   that reaches maturity. */
function growTree(tree, dt, env) {
  if (tree.growth >= 1) return false;
  tree.growth = Math.min(1, tree.growth + (dt / LIFE_RULES.growTime) * (env ? env.mult : 1));
  tree.stage = treeStageFor(tree.growth);
  if (tree.growth >= 1) {
    life.treesGrown++;
    if (life.treesGrown >= 3) unlock("green-thumb");
    if (storyMode && story.phase === 5) {
      story.life.trees++;
      persistStory();
      if (typeof updateStoryCard === "function") updateStoryCard();
    }
    return true;
  }
  return false;
}
/* A seed resting on soil plants itself: the seed body is consumed
   and a tree entity takes root on that soil patch. A seed anywhere
   else stays a dormant seed body. */
function plantSeed(seed, soil) {
  bodies = bodies.filter(b => b !== seed);
  const tree = makeTree(soil);
  // Fruits of Life (v8): germination is where mutation happens. If
  // this scene's mutate factor has latched, the seed's triggers are
  // evaluated at its own position, most specific first; a winning
  // niche that is still vacant claims this plant. Before the latch,
  // and whenever no trigger holds or the niche is taken, the seed
  // grows as an ordinary tree.
  if (mutateActive && typeof plantTriggerFor === "function") {
    const kind = plantTriggerFor(plantContextAt(seed.x, seed.y));
    if (kind && !plantHolder(kind)) {
      tree.kind = kind;
      onPlantMutated(tree);
    } else if (tree.kind === "tree" && cellularLegacyPhoto()) {
      // The cellular legacy (v20): a photosynthesizer's world is
      // richer soil for strange green things. A seed whose own
      // ground calls nothing may still answer the WORLD's
      // factors, read globally, and germinate into the niche
      // they describe.
      const gk = plantTriggerFor(plantContextGlobal());
      if (gk && !plantHolder(gk)) {
        tree.kind = gk;
        onPlantMutated(tree);
      }
    }
  }
  // The vegetation generator (v22): the seed becomes a species
  // individual. Germination checks the seedling's own traits
  // against where it landed; an unfit seed fails quietly and
  // never enters the world.
  if (!assignPlantSpecies(tree, seed)) return tree;
  trees.push(tree);
  flashes.push({ x: tree.x, y: tree.y - 6, r: 6, life: 0.9 });
  if (storyMode && story.phase === 5) {
    story.life.seeds++;
    persistStory();
    if (typeof updateStoryCard === "function") updateStoryCard();
  }
  return tree;
}
/* Rip a tree up: its leaves fall as loose Leaf bodies and its trunk
   becomes logs. cause is "tool", "impact", or "gust" when the player
   did it (Story objective credit), or "collapse" when its soil went
   away (no credit). */
function uprootTree(tree, cause) {
  const i = trees.indexOf(tree);
  if (i === -1) return null;
  trees.splice(i, 1);
  const out = { leaves: 0, logs: 0 };
  const leafN = 3 + tree.stage * 3;
  for (let k = 0; k < leafN; k++) {
    spawnBody("leaf", tree.x + (Math.random() - 0.5) * 30, tree.y - 18 - tree.stage * 14 + (Math.random() - 0.5) * 16,
      (Math.random() - 0.5) * 2, -0.5 - Math.random());
    out.leaves++;
  }
  const logN = tree.stage >= 2 ? 2 : (tree.stage === 1 ? 1 : 0);
  for (let k = 0; k < logN; k++) {
    const lg = spawnBody("log", tree.x + (k - (logN - 1) / 2) * 18, tree.y + 8, (Math.random() - 0.5) * 1.2, -0.4);
    lg.angle = Math.random() * 0.8 - 0.4;
    out.logs++;
  }
  // Fruits of Life (v8): a mutant plant drops its product when it is
  // ripped up, and its niche reopens (holders are derived from the
  // trees list, so the removal above already freed it).
  if (tree.kind && tree.kind !== "tree") {
    const prod = { "berry-bush": ["berry", "berry", "berry"], sporecap: ["fertilizer"],
                   "water-reed": ["water"], cactus: ["water"], vine: [], glowbloom: ["fruit"] }[tree.kind] || [];
    for (const m of prod) spawnBody(m, tree.x + (Math.random() - 0.5) * 22, tree.y + 4, (Math.random() - 0.5) * 1.6, -0.8);
    out.products = prod.length;
    if (typeof renderFruitPanel === "function") renderFruitPanel();
  }
  life.logsMade += out.logs;
  if (cause !== "collapse" && storyMode && story.phase === 5 && !story.life.uprooted) {
    story.life.uprooted = 1;
    persistStory();
    if (typeof updateStoryCard === "function") updateStoryCard();
  }
  flashes.push({ x: tree.x, y: tree.y - 14, r: 8, life: 1 });
  return out;
}
/* The Uproot tool: rip up the tree whose trunk the point touches. */
function uprootAt(p) {
  if (macroLockedNow()) return refuseLocked();
  for (const tr of [...trees]) {
    if (Math.abs(p.x - tr.x) < 32 && p.y > tr.y - 74 && p.y < tr.y + 16) {
      uprootTree(tr, "tool");
      return true;
    }
  }
  return false;
}

/* ----- Shelter detection (pure) -----
   A basic shelter: at least 2 logs near vertical (within about 25
   degrees) with tops at a similar height, at least 1 log near
   horizontal resting across their tops, and 1 more log anywhere in
   the structure footprint. Log length is r x LOG_LEN (the draw and
   the detector share the number). */
const LOG_LEN = 3.6;
function logAngleNorm(a) { let x = (a || 0) % Math.PI; if (x < 0) x += Math.PI; return x; }
function detectShelter(list) {
  const logs = (list || []).filter(b => b.mat === "log");
  if (logs.length < 4) return null;
  const half = (MATERIALS.log.r * LOG_LEN) / 2;
  const walls = [], roofs = [];
  for (const l of logs) {
    const a = logAngleNorm(l.angle);
    const topY = l.y - Math.abs(Math.sin(a)) * half;
    if (Math.abs(a - Math.PI / 2) <= 0.44) walls.push({ log: l, topY });
    else if (a <= 0.55 || a >= Math.PI - 0.55) roofs.push({ log: l, topY });
  }
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
    const w1 = walls[i], w2 = walls[j];
    const sep = Math.abs(w1.log.x - w2.log.x);
    if (sep < 18 || sep > 110) continue;
    if (Math.abs(w1.topY - w2.topY) > 16) continue;
    const topY = Math.min(w1.topY, w2.topY);
    const lo = Math.min(w1.log.x, w2.log.x), hi = Math.max(w1.log.x, w2.log.x);
    for (const r of roofs) {
      if (r.log === w1.log || r.log === w2.log) continue;
      if (r.log.x < lo - 24 || r.log.x > hi + 24) continue;
      if (r.log.y < topY - 34 || r.log.y > topY + 12) continue;
      const extra = logs.find(l => l !== w1.log && l !== w2.log && l !== r.log &&
        l.x >= lo - 34 && l.x <= hi + 34 && l.y >= topY - 12 && l.y <= topY + 200);
      if (extra) return { x: (lo + hi) / 2, topY, walls: [w1.log, w2.log], roof: r.log, extra };
    }
  }
  return null;
}

/* ----- Creatures: genomes, parts, birth, death ----- */
/* Two species at most. A is a warm-colored plant eater by tilt; B is
   a cooler-colored hunter by tilt, introduced by wanderers and
   reseeds, never by birth (children take their parents' species). */
function randomGenome(species) {
  if (species === "B") return { size: 8 + Math.random() * 5, hue: 175 + Math.random() * 75,
    limbs: 2 + Math.floor(Math.random() * 5), limbLen: 0.8 + Math.random() * 0.6,
    aggression: 0.45 + Math.random() * 0.5, speed: 0.9 + Math.random() * 0.6,
    diet: "meat", lifespan: 280 + Math.random() * 180 };
  return { size: 9 + Math.random() * 4, hue: 25 + Math.random() * 50,
    limbs: 3 + Math.floor(Math.random() * 3), limbLen: 0.8 + Math.random() * 0.6,
    aggression: 0.1 + Math.random() * 0.4, speed: 0.7 + Math.random() * 0.5,
    diet: "plants", lifespan: 280 + Math.random() * 180 };
}
/* Pure-ish: a child genome mixes its parents gene by gene, with a
   small mutation jitter on each. */
function mixGenomes(a, b) {
  const jit = (v, amt) => v + (Math.random() * 2 - 1) * amt;
  const out = {
    size: Math.max(7, Math.min(15, jit((a.size + b.size) / 2, 0.8))),
    hue: (jit((a.hue + b.hue) / 2, 9) + 360) % 360,
    limbs: Math.max(2, Math.min(6, Math.round((a.limbs + b.limbs) / 2) + (Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : 0))),
    limbLen: Math.max(0.6, Math.min(1.6, jit((a.limbLen + b.limbLen) / 2, 0.1))),
    aggression: Math.max(0, Math.min(1, jit((a.aggression + b.aggression) / 2, 0.12))),
    speed: Math.max(0.4, Math.min(1.8, jit((a.speed + b.speed) / 2, 0.08))),
    diet: a.diet,
    lifespan: Math.max(200, jit((a.lifespan || 360) + (b.lifespan || 360)) / 2, 30)
  };
  // The generator's inheritance (v22): when both parents carry a
  // generated genome, the child crosses those genomes too, with
  // a small seeded mutation. Legacy-only parents skip this. The
  // cross runs on its own alea stream, never the global one, so
  // reproduction cannot shift any other system's dice.
  if (a.gen && b.gen) out.gen = inheritGen2(a.gen, b.gen,
    genAlea("inherit:" + (++inheritSeq) + ":" + a.gen.speciesId + ":" + b.gen.speciesId));
  return out;
}
/* Pure: the registered meat-particle cluster a creature IS: one core
   plus, per limb, a chain of 2 to 3 parts alternating meat and
   sinew. Death spawns exactly these parts as loose bodies. */
function buildParts(genome) {
  const parts = [{ part: "core", mat: "meat" }];
  for (let i = 0; i < genome.limbs; i++) {
    const segs = 2 + (i % 2);
    for (let s = 0; s < segs; s++) parts.push({ part: "limb", mat: s % 2 ? "sinew" : "meat" });
  }
  return parts;
}
function makeCreature(x, species, genome) {
  const g = genome || randomGenome(species);
  if (!g.lifespan) g.lifespan = 360;
  return { id: creatureSeq++, kind: "creature", species: species || "A", genome: g, parts: buildParts(g),
           x, y: 0, vx: 0, vy: 0, dir: Math.random() < 0.5 ? -1 : 1, r: g.size,
           food: 70, water: 70, energy: 85, health: 100, ageSec: 0,
           state: "wander", target: null, thinkT: Math.random() * 20, actT: 0,
           sickT: 0, mateCool: 0, gut: 0, burrowed: false, soilId: 0,
           niche: null,
           walk: Math.random() * 6.28, wanderX: x };
}
function spawnCreature(x, species, genome) {
  if (creatures.length >= LIFE_RULES.creatureMax) return null;
  const c = makeCreature(x, species, genome);
  ensureCreatureGen(c, !genome);
  c.y = (H - 6) - c.r;
  creatures.push(c);
  ecoHadCreatures = true;
  if (creatures.length >= 6) unlock("circle-of-life");
  return c;
}
/* Pure: where a dead creature's parts land as loose remains. */
function collapseParts(c) {
  return c.parts.map((p, i) => {
    const a = (i / Math.max(1, c.parts.length)) * Math.PI * 2;
    return { mat: p.mat, x: c.x + Math.cos(a) * c.r * 0.7, y: c.y + Math.sin(a) * c.r * 0.4,
             vx: Math.cos(a) * 1.2, vy: -0.6 - Math.random() * 0.6 };
  });
}
/* Death: the unique creature falls apart into its meat and sinew.
   The last death in a population is an extinction. */
function killCreature(c, cause) {
  // Sentients die by their own path (v13): same collapse into
  // meat and sinew, plus the species bookkeeping.
  if (c && c.kind === "sentient") return killSentient(c, cause);
  const i = creatures.indexOf(c);
  if (i === -1) return null;
  creatures.splice(i, 1);
  const remains = collapseParts(c);
  for (const r of remains) spawnBody(r.mat, r.x, r.y, r.vx, r.vy);
  life.creaturesDied++;
  // A niche holder's death reopens its niche (holders are derived
  // from the living array, so the vacancy is automatic); the Chain
  // panel just needs a redraw.
  if (c.niche && typeof renderChainPanel === "function") renderChainPanel();
  flashes.push({ x: c.x, y: c.y, r: 9, life: 1 });
  if (creatures.length === 0) onExtinction();
  return remains;
}
function onExtinction() {
  life.extinctions++;
  unlock("extinction-event");
  reseedT = LIFE_RULES.reseedTime + Math.random() * 900;
  showToast("Extinction. The world has gone quiet, for now.");
}
/* Drinking: fresh water is safe. Stagnant water restores thirst but
   carries a sickness roll (the roll is a parameter so tests can
   force the outcome). The Hardy niche is the exception: it drinks
   stagnant water with no sickness at all. Every drink is also a
   Chain of Life signature behavior: fresh water points at The
   Drinker, surviving stagnant water at The Hardy. */
function drinkFromPool(c, pool, roll) {
  c.water = Math.min(100, c.water + 55);
  let result = "ok";
  if (poolIsStagnant(pool) && c.niche !== "hardy" && (roll === undefined ? Math.random() : roll) < LIFE_RULES.sickChance) {
    c.sickT = 600;
    result = "sick";
  }
  if (typeof noteNicheBehavior === "function") {
    if (poolIsFresh(pool)) noteNicheBehavior(c, "drinkFresh");
    else if (poolIsStagnant(pool)) noteNicheBehavior(c, "drinkStagnant");
  }
  return result;
}
function hurtCreature(c, dmg, deaths) {
  c.health -= dmg;
  if (c.health <= 0 && !deaths.includes(c)) deaths.push(c);
}
/* Two fed adults of one species meet: a child with a mixed genome.
   Parents spend hunger on the birth and rest from breeding a while. */
function reproduce(a, b) {
  if (creatures.length >= LIFE_RULES.creatureMax) return null;
  const child = makeCreature((a.x + b.x) / 2, a.species, mixGenomes(a.genome, b.genome));
  child.y = (H - 6) - child.r;
  child.food = 60; child.water = 60;
  creatures.push(child);
  ecoHadCreatures = true;
  a.food = Math.max(5, a.food - 22); b.food = Math.max(5, b.food - 22);
  a.mateCool = 1500; b.mateCool = 1500;
  a.state = "wander"; b.state = "wander";
  life.creaturesBorn++;
  unlock("first-born");
  if (creatures.length >= 6) unlock("circle-of-life");
  if (storyMode && story.phase === 5) {
    story.life.born = true;
    persistStory();
    if (typeof updateStoryCard === "function") updateStoryCard();
  }
  flashes.push({ x: child.x, y: child.y - 10, r: 7, life: 1 });
  return child;
}

/* ----- Creature AI: a needs-driven state machine -----
   States: wander, seekfood, eat (handled inside seekfood), seekwater,
   seeksoil, burrow, seekmate, flee, attack. thinkCreature picks the
   state; actCreature walks it out. Priority: flee, rest, drink,
   eat, breed, fight, wander. */
function nearestOf(c, list, maxD) {
  let best = null, bd = maxD || 1e9;
  for (const o of list || []) { const d = Math.hypot(o.x - c.x, o.y - c.y); if (d < bd) { bd = d; best = o; } }
  return best;
}
function findFood(c) {
  const leafyTrees = trees.filter(tr => tr.leaves > 0.05);
  const leaves = bodies.filter(b => b.mat === "leaf");
  const remains = bodies.filter(b => b.mat === "meat" || b.mat === "sinew");
  const berries = bodies.filter(b => b.mat === "berry");
  const fruits = bodies.filter(b => b.mat === "fruit");
  // Chain of Life: a niche overrides the genome's diet tilt. The
  // Grazer works the trees first whatever its diet says; The
  // Scavenger works the remains first.
  let classes;
  if (c.niche === "grazer") classes = [leafyTrees, leaves, remains];
  else if (c.niche === "scavenger") classes = [remains, leaves, leafyTrees];
  else classes = c.genome.diet === "meat" ? [remains, leafyTrees, leaves] : [leafyTrees, leaves, remains];
  // Fruits of Life (v8): the Fruit of Life is the finest food in
  // the world, and berries beat leaves; both outrank every older
  // food class, whatever the creature's niche or diet says.
  classes = [fruits, berries].concat(classes);
  for (const cls of classes) { const n = nearestOf(c, cls, 2400); if (n) return n; }
  return null;
}
function findWater(c) {
  const pools = poolRepresentatives(bodies);
  return nearestOf(c, pools.filter(b => !poolIsStagnant(b)), 2400) || nearestOf(c, pools, 2400);
}
function findSoil(c) { return nearestOf(c, bodies.filter(b => b.mat === "soil"), 2400); }
function thinkCreature(c) {
  if (c.burrowed) { c.state = "burrow"; return c.state; }
  // Weather danger (v9): while a blizzard, tornado, or hurricane
  // works the world, shelter outranks every other need. A creature
  // with soil to dive into heads for it before food, water, or war.
  if (typeof weatherDanger === "function" && weatherDanger() && findSoil(c)) {
    c.state = "seeksoil"; c.target = null; return c.state;
  }
  // Chain of Life: the held niche (if any) bends every threshold
  // below through its profile. No niche, no change.
  const prof = c.niche ? NICHE_PROFILES[c.niche] : null;
  const threat = creatures.find(o => o !== c && o.state === "attack" && o.target === c && Math.hypot(o.x - c.x, o.y - c.y) < 140);
  if (threat && !(prof && prof.neverFlee) && (c.genome.aggression < 0.3 || c.health < 45)) {
    // The Burrower does not run: it dives for soil when soil exists.
    if (prof && prof.fleeToSoil && findSoil(c)) { c.state = "seeksoil"; c.target = null; return c.state; }
    c.state = "flee"; c.target = threat; return c.state;
  }
  if (c.energy < (prof ? prof.restAt : 25) && findSoil(c)) { c.state = "seeksoil"; c.target = null; return c.state; }
  if (c.water < (prof ? prof.thirstAt : 35)) {
    const w = findWater(c);
    if (w) { c.state = "seekwater"; c.target = w; return c.state; }
    // Fruits of Life (v8): with no pool to drink from, a cactus is
    // a lifeline: the Water Keeper stores a drink for the thirsty.
    const cx = findCactus(c);
    if (cx) { c.state = "seekwater"; c.target = cx; return c.state; }
  }
  if (c.food < 45) { const f = findFood(c); if (f) { c.state = "seekfood"; c.target = f; return c.state; } }
  if (c.ageSec >= LIFE_RULES.adultAge && c.food > 55 && c.water > 45 && c.mateCool <= 0 && creatures.length < LIFE_RULES.creatureMax) {
    const mate = creatures.find(o => o !== c && o.species === c.species && o.ageSec >= LIFE_RULES.adultAge && o.mateCool <= 0 && !o.burrowed);
    if (mate) { c.state = "seekmate"; c.target = mate; return c.state; }
  }
  // Hunting: a plain creature hunts when hungry or born aggressive.
  // The Apex hunts because hunting is what it is: wider range, no
  // hunger needed, and it never flees (handled above).
  const hunts = (prof && prof.hunter) || c.food < 55 || c.genome.aggression > 0.6;
  if (creatures.length > 1 && hunts) {
    const prey = nearestOf(c, creatures.filter(o => o !== c && !o.burrowed), prof && prof.huntRadius ? prof.huntRadius : 280);
    if (prey && Math.random() < (prof && prof.hunter ? 0.75 : 0.3 + c.genome.aggression * 0.6)) { c.state = "attack"; c.target = prey; return c.state; }
  }
  c.state = "wander";
  if (Math.random() < 0.4 || Math.abs(c.wanderX - c.x) < 12) {
    // The Drinker stays near fresh water when there is any.
    const home = prof && prof.homeWater ? findWater(c) : null;
    c.wanderX = home ? Math.max(24, Math.min(macroWorldW() - 24, home.x + (Math.random() - 0.5) * 90))
                     : 40 + Math.random() * Math.max(60, macroWorldW() - 80);
  }
  c.target = null;
  return c.state;
}
/* Pure: deep snow drags on every step a creature takes (v9). At
   no snow cover the factor is exactly 1, the old pace. */
function snowSpeedFactor(cover) {
  return 1 - WEATHER_RULES.snowSlowMax * clamp01(typeof cover === "number" ? cover : 0);
}
function moveToward(c, tx, dt, speedMul) {
  const dx = tx - c.x;
  const sp = c.genome.speed * (speedMul || 1) * snowSpeedFactor(weather ? weather.snowCover : 0);
  if (Math.abs(dx) > 4) {
    c.dir = dx > 0 ? 1 : -1;
    c.x += Math.sign(dx) * Math.min(Math.abs(dx), sp * dt);
    c.walk += dt * 0.35 * sp;
  }
  return Math.abs(dx);
}
function eatTreeTick(c, tree) {
  tree.leaves = Math.max(0, tree.leaves - 0.25);
  c.food = Math.min(100, c.food + 9);
  c.gut += 9;
  // Fruits of Life (v8): a creature eating from a tree is one of
  // the Fruit Bearer's triggers. The scene remembers it.
  ecoTreeEaten = true;
  if (typeof noteNicheBehavior === "function") noteNicheBehavior(c, "eatTree");
  if (tree.leaves <= 0.02) {
    if (tree.stage >= 2) { tree.stage = 1; tree.growth = 0.7; tree.leaves = 0.6; }
    else if (tree.stage === 1) { tree.stage = 0; tree.growth = 0.2; tree.leaves = 0.6; }
    else trees = trees.filter(t => t !== tree);
    c.state = "wander"; c.thinkT = 0;
  }
}
function actCreature(c, dt, deaths) {
  const st = c.state;
  if (st === "wander") { moveToward(c, c.wanderX, dt, 0.55); return; }
  if (st === "flee") {
    const t = c.target;
    if (t && creatures.includes(t)) {
      const away = c.x <= t.x ? -1 : 1;
      c.dir = away; c.x += away * c.genome.speed * 1.5 * dt; c.walk += dt * 0.5;
    }
    return;
  }
  if (st === "seeksoil") {
    const soil = findSoil(c);
    if (!soil) { c.state = "wander"; return; }
    if (moveToward(c, soil.x, dt, 1) < soil.r + c.r * 0.5) {
      c.burrowed = true; c.soilId = soil.id; c.state = "burrow";
      if (typeof noteNicheBehavior === "function") noteNicheBehavior(c, "burrow");
    }
    return;
  }
  if (st === "seekwater") {
    const w = c.target;
    // Fruits of Life (v8): the target may be a cactus (a plant, not
    // a pool body): drinking from it restores less than a pool and
    // the plant then needs time to store more.
    if (w && w.growth !== undefined) {
      if (!trees.includes(w) || (w.drinkCool || 0) > 0) { c.state = "wander"; c.thinkT = 0; return; }
      if (Math.abs(w.x - c.x) < 30) {
        c.actT += dt;
        if (c.actT >= 50) {
          c.actT = 0;
          c.water = Math.min(100, c.water + FRUIT_RULES.cactusDrink);
          w.drinkCool = FRUIT_RULES.cactusCool;
          c.state = "wander"; c.thinkT = 0;
        }
      } else { c.actT = 0; moveToward(c, w.x, dt, 1); }
      return;
    }
    if (!w || !bodies.includes(w)) { c.state = "wander"; c.thinkT = 0; return; }
    if (Math.hypot(w.x - c.x, w.y - c.y) < w.r + c.r + 14) {
      c.actT += dt;
      if (c.actT >= 60) { drinkFromPool(c, w); c.actT = 0; c.state = "wander"; c.thinkT = 0; }
    } else { c.actT = 0; moveToward(c, w.x, dt, 1); }
    return;
  }
  if (st === "seekfood") {
    const t = c.target;
    if (!t) { c.state = "wander"; return; }
    if (t.growth !== undefined) {
      if (!trees.includes(t)) { c.state = "wander"; c.thinkT = 0; return; }
      if (moveToward(c, t.x, dt, 1) < 30) {
        c.actT += dt;
        if (c.actT >= 30) { c.actT = 0; eatTreeTick(c, t); }
      } else c.actT = 0;
      return;
    }
    if (!bodies.includes(t)) { c.state = "wander"; c.thinkT = 0; return; }
    if (Math.hypot(t.x - c.x, t.y - c.y) < c.r + t.r + 10) {
      c.actT += dt;
      if (c.actT >= 40) {
        c.actT = 0;
        if (t.mat === "fruit") {
          // Fruits of Life (v8): the Fruit of Life itself. It feeds
          // fully, heals fully, clears sickness, and buys years:
          // the lifespan grows and some age is given back.
          c.food = 100; c.health = 100; c.sickT = 0;
          c.genome.lifespan = (c.genome.lifespan || 360) + 120;
          c.ageSec = Math.max(0, c.ageSec - 60);
          c.gut += 30;
          life.fruitsEaten++;
          flashes.push({ x: c.x, y: c.y - 12, r: 10, life: 1 });
        } else {
          const nut = t.mat === "meat" ? 30 : (t.mat === "sinew" ? 12 : (t.mat === "berry" ? 45 : 16));
          c.food = Math.min(100, c.food + nut);
          c.gut += nut;
          if (t.mat === "berry") life.fruitsEaten++;
        }
        // Eating remains is The Scavenger's signature; the note is
        // taken while the remains still exist in the world.
        if ((t.mat === "meat" || t.mat === "sinew") && typeof noteNicheBehavior === "function") noteNicheBehavior(c, "eatRemains");
        bodies = bodies.filter(b => b !== t);
        c.state = "wander"; c.thinkT = 0;
      }
    } else { c.actT = 0; moveToward(c, t.x, dt, 1); }
    return;
  }
  if (st === "seekmate") {
    const m = c.target;
    if (!m || !creatures.includes(m) || m.burrowed) { c.state = "wander"; c.thinkT = 0; return; }
    if (moveToward(c, m.x, dt, 1.05) < c.r + m.r + 8) reproduce(c, m);
    return;
  }
  if (st === "attack") {
    const prey = c.target;
    if (!prey || !creatures.includes(prey) || prey.burrowed) { c.state = "wander"; c.thinkT = 0; return; }
    if (moveToward(c, prey.x, dt, 1.15) < c.r + prey.r + 10) {
      c.actT += dt;
      if (c.actT >= 26) {
        c.actT = 0;
        // A niche bends the bite: The Apex hits half again as hard,
        // The Drinker and The Grazer much softer.
        const biteMul = c.niche && NICHE_PROFILES[c.niche] ? NICHE_PROFILES[c.niche].aggressionMul : 1;
        hurtCreature(prey, (4 + c.genome.size * 0.35 + c.genome.aggression * 5) * biteMul, deaths);
        // Sentience (v13): a sentient child is not attacked for
        // free. Its parent answers the bite at once.
        if (prey.kind === "sentient" && prey.parentId) {
          const par = creatures.find(o => o.id === prey.parentId && o.kind === "sentient");
          if (par && creatures.includes(c) && !deaths.includes(c)) hurtCreature(c, 3 + par.genome.size * 0.4, deaths);
        }
        // Winning a fight is The Apex's signature behavior.
        if (deaths.includes(prey) && typeof noteNicheBehavior === "function") noteNicheBehavior(c, "fightWin");
        if (prey.genome.aggression > 0.35 && creatures.includes(prey) && !deaths.includes(prey))
          hurtCreature(c, 2 + prey.genome.size * 0.2, deaths);
      }
    } else c.actT = 0;
    return;
  }
}
function stepCreatures(dt) {
  const deaths = [];
  for (const c of [...creatures]) {
    if (!creatures.includes(c)) continue;
    // Sentients (v13) run on their own pass: stepSentients.
    if (c.kind === "sentient") continue;
    const drain = c.burrowed ? 0.45 : 1;
    c.food = Math.max(0, c.food - 0.010 * dt * drain);
    c.water = Math.max(0, c.water - 0.016 * dt * drain);
    c.energy = c.burrowed ? Math.min(100, c.energy + 0.30 * dt) : Math.max(0, c.energy - 0.006 * dt);
    c.ageSec += dt / 60;
    if (c.mateCool > 0) c.mateCool -= dt;
    if (c.sickT > 0) { c.sickT -= dt; c.health -= 0.045 * dt; }
    if (c.food <= 0 || c.water <= 0) c.health -= 0.05 * dt;
    else {
      // The Hardy tolerates poor conditions: it starts recovering
      // at half the usual food and water, and recovers faster.
      const hardy = c.niche === "hardy";
      const needAt = hardy ? 25 : 50;
      if (c.food > needAt && c.water > needAt && c.sickT <= 0)
        c.health = Math.min(100, c.health + 0.02 * dt * (hardy ? NICHE_PROFILES.hardy.regenMul : 1));
    }
    if (c.health <= 0 || c.ageSec > (c.genome.lifespan || 360)) { deaths.push(c); continue; }
    if (c.burrowed) {
      if (c.energy >= 88) { c.burrowed = false; c.soilId = 0; c.state = "wander"; c.thinkT = 0; }
      continue;
    }
    // Possession (v22): the player drives this creature in
    // possessionTick; the AI yields here, but every drain above
    // still ran, so a possessed creature still hungers.
    if (isPossessed(c)) { c.y = groundY(c.x) - c.r; c.x = wrapWorldX(c.x); continue; }
    c.y = groundY(c.x) - c.r;
    c.thinkT -= dt;
    if (c.thinkT <= 0) { thinkCreature(c); c.thinkT = 16 + Math.random() * 10; }
    actCreature(c, dt, deaths);
    // A full gut becomes fertilizer a little later: food in, food out.
    if (c.gut >= 24) {
      c.gut -= 24;
      spawnBody("fertilizer", c.x + (Math.random() - 0.5) * 12, groundY(c.x) - MATERIALS.fertilizer.r - 1, 0, 0);
      if (storyMode && story.phase === 5 && story.life.anomaly && !story.life.fert) {
        story.life.fert = true;
        persistStory();
        if (typeof updateStoryCard === "function") updateStoryCard();
      }
    }
    // Wind drag (v16): past the drag line the wind pushes back
    // against every step, harder the higher the ground.
    if (!c.burrowed && windSpeedOf(weather) > WIND_RULES.dragSpeed) {
      c.x += windDirXOf(weather) * (windSpeedOf(weather) - WIND_RULES.dragSpeed) * 0.35 * dt * windAltitudeFactor(c.x);
    }
    c.x = wrapWorldX(c.x);   // the plane loops (v15): walk off one edge, arrive at the other
  }
  for (const d of deaths) killCreature(d, "gone");
}

/* ----- The Chain of Life: environmental niches (v7) -----
   When the first creature wakes, the Chain begins: a hierarchy of
   six environmental niches. Exactly ONE creature may hold a niche,
   and a niche stays LOCKED until its environmental factor exists in
   the world (a fresh pool, grown trees, soil, remains, stagnant
   water, a crowd). Holders are derived from the living creatures
   array (each creature carries its niche id, or null), so a death
   reopens its niche automatically and niche state rides the same
   per-planet persistence as the creatures themselves.
   Claiming works two ways: a creature that performs a niche's
   signature behavior while the niche is open claims it on the spot
   (noteNicheBehavior, called from the drink / eat / burrow / fight
   code), and the deterministic base path: while a requirement has
   held for CHAIN_RULES.claimHold dt, the nearest eligible creature
   to the factor claims the vacant niche (stepNiches). A held niche
   bends its creature's AI through NICHE_PROFILES. */
const CHAIN_RULES = {
  claimHold: 240,   // dt (~4 s) a requirement must hold before the base claim path fires
  tiersNote: "Tier 0 is the producers: the trees. Every niche above them eats, drinks, hides, or hunts."
};
const NICHES = [
  { id: "drinker", name: "The Drinker", tier: 1, needsText: "a fresh pool",
    requires: w => w.freshPools > 0 },
  { id: "grazer", name: "The Grazer", tier: 1, needsText: "3 mature trees",
    requires: w => w.matureTrees >= 3 },
  { id: "burrower", name: "The Burrower", tier: 2, needsText: "4 soil patches",
    requires: w => w.soilPatches >= 4 },
  { id: "scavenger", name: "The Scavenger", tier: 2, needsText: "meat or sinew remains in the world",
    requires: w => w.remains > 0 },
  { id: "hardy", name: "The Hardy", tier: 2, needsText: "a stagnant pool",
    requires: w => w.stagnantPools > 0 },
  { id: "apex", name: "The Apex", tier: 3, needsText: "4 living creatures",
    requires: w => w.living >= 4 }
];
const NICHE_BY_ID = {};
for (const n of NICHES) NICHE_BY_ID[n.id] = n;
/* How a niche bends its holder's behavior. thirstAt / restAt replace
   the plain thresholds in thinkCreature; aggressionMul scales the
   bite in actCreature; the flags switch whole behaviors. */
const NICHE_PROFILES = {
  drinker:   { thirstAt: 55, restAt: 25, aggressionMul: 0.4, homeWater: true },
  grazer:    { thirstAt: 35, restAt: 25, aggressionMul: 0.5, foodOrder: "plants" },
  burrower:  { thirstAt: 35, restAt: 45, aggressionMul: 0.8, fleeToSoil: true },
  scavenger: { thirstAt: 35, restAt: 25, aggressionMul: 0.9, foodOrder: "remains" },
  hardy:     { thirstAt: 35, restAt: 25, aggressionMul: 1.0, stagnantSafe: true, regenMul: 2.5 },
  apex:      { thirstAt: 35, restAt: 25, aggressionMul: 1.6, neverFlee: true, hunter: true, huntRadius: 600 }
};
/* Signature behaviors, as reported by the creature code. */
const NICHE_BEHAVIORS = { drinkFresh: "drinker", eatTree: "grazer", burrow: "burrower",
                          eatRemains: "scavenger", drinkStagnant: "hardy", fightWin: "apex" };
let nicheHold = {};        // niche id -> dt its requirement has held while vacant
let chainFullLatch = false; // the all-six-filled completion already fired for this full state

/* Pure: the environmental factors of a macro world, counted from
   plain lists (defaults to the live scene). Different environments
   genuinely open different niche sets: this is all the checkers
   ever read. */
function nicheWorldState(list, treeList, creatureList) {
  const bs = list || bodies, ts = treeList || trees, cs = creatureList || creatures;
  const w = { freshPools: 0, stagnantPools: 0, matureTrees: 0, soilPatches: 0, remains: 0, living: cs.length };
  // Pools are clusters now (v16): count each cluster once,
  // through the accessor, never once per linked particle.
  for (const c of poolClusters(bs)) { if (c.freshAge >= LIFE_RULES.stagnantAge) w.stagnantPools++; else w.freshPools++; }
  for (const b of bs) {
    if (b.mat === "soil") w.soilPatches++;
    else if (b.mat === "meat" || b.mat === "sinew") w.remains++;
  }
  for (const tr of ts) if (tr.stage >= 2) w.matureTrees++;
  return w;
}
/* The living holder of a niche, or null. One holder per niche is
   structural: claimNiche refuses while a holder lives, and a death
   removes the holder from the array this searches. */
function nicheHolder(id) { return creatures.find(c => c.niche === id) || null; }
/* locked (factor missing) / vacant (factor present, unclaimed) /
   filled (a living holder). */
function nicheStateOf(id) {
  if (nicheHolder(id)) return "filled";
  const n = NICHE_BY_ID[id];
  if (!n) return "locked";
  return n.requires(nicheWorldState()) ? "vacant" : "locked";
}
function chainAllFilled() { return NICHES.every(n => !!nicheHolder(n.id)); }
/* Where a niche's factor sits, for the nearest-creature claim. */
function nicheAnchor(id) {
  if (id === "drinker") { const p = bodies.find(b => poolIsFresh(b)); return p ? { x: p.x, y: p.y } : null; }
  if (id === "hardy") { const p = bodies.find(b => poolIsStagnant(b)); return p ? { x: p.x, y: p.y } : null; }
  if (id === "grazer") { const t = trees.find(tr => tr.stage >= 2); return t ? { x: t.x, y: t.y } : null; }
  if (id === "burrower") { const s = bodies.find(b => b.mat === "soil"); return s ? { x: s.x, y: s.y } : null; }
  if (id === "scavenger") { const r = bodies.find(b => b.mat === "meat" || b.mat === "sinew"); return r ? { x: r.x, y: r.y } : null; }
  if (id === "apex") {
    if (!creatures.length) return null;
    let x = 0, y = 0;
    for (const c of creatures) { x += c.x; y += c.y; }
    return { x: x / creatures.length, y: y / creatures.length };
  }
  return null;
}
/* Claim a niche for a creature, if the rules allow it right now:
   the creature holds nothing, the niche has no living holder, and
   its environmental requirement holds in the world as it stands.
   Returns the niche id on a claim, null otherwise. */
function claimNiche(c, id) {
  // Sentients (v13) hold no Chain niche: they are above the Chain.
  if (!c || c.kind === "sentient" || c.niche || !creatures.includes(c)) return null;
  const n = NICHE_BY_ID[id];
  if (!n || nicheHolder(id)) return null;
  // The generator's gate (v22): a species rolled by the generator
  // may only claim a niche its build qualifies for. Hand-built
  // and legacy genomes are not generated, and are not gated.
  if (c.genome && c.genome.gen && c.genome.gen.generated && !nicheQualifies(c.genome, id)) return null;
  if (!n.requires(nicheWorldState())) return null;
  c.niche = id;
  life.nichesFilled++;
  unlock("niche-filler");
  if (typeof syncProgress === "function") syncProgress();
  if (typeof renderChainPanel === "function") renderChainPanel();
  if (typeof updateStoryCard === "function") updateStoryCard();
  showToast(c.species + " creature claims " + n.name + ".");
  return id;
}
/* A signature behavior, reported by the creature code: it claims
   the matching niche on the spot when the niche is open (claimNiche
   enforces vacancy and the environmental requirement). */
function noteNicheBehavior(c, kind) {
  const id = NICHE_BEHAVIORS[kind];
  if (!id || !c || c.niche) return null;
  return claimNiche(c, id);
}
/* The niche pass, run at the end of stepLife in every macro scene,
   Story and Freeplay alike: deterministic claims for niches whose
   factor has held a while, then the all-six-filled completion,
   which fires once per continuous full state. Returns the
   completion event when it fires, null otherwise. */
function stepNiches(dt) {
  for (const n of NICHES) {
    if (nicheHolder(n.id) || !n.requires(nicheWorldState())) { nicheHold[n.id] = 0; continue; }
    nicheHold[n.id] = (nicheHold[n.id] || 0) + dt;
    // The cellular legacy (v20): a world whose first organism
    // was a hunter fills its hunting niches sooner; a grazer's
    // world fills the graze and the drink sooner. The bias only
    // ever shortens the hold, and only in a story that emerged.
    if (nicheHold[n.id] >= CHAIN_RULES.claimHold / nicheBiasFor(n.id)) {
      const anchor = nicheAnchor(n.id);
      const cand = anchor ? nearestOf({ x: anchor.x, y: anchor.y },
        creatures.filter(c => !c.niche && !c.burrowed && c.kind !== "sentient"), 1e9) : null;
      if (cand) { claimNiche(cand, n.id); nicheHold[n.id] = 0; }
    }
  }
  if (chainAllFilled()) {
    if (chainFullLatch) return null;
    chainFullLatch = true;
    life.flag_full_chain = 1;
    unlock("full-chain");
    let ck = null;
    if (storyMode && story.phase === 6 && story.checkpoints === 6) ck = reachCheckpoint(7, "Chain of Life");
    if (typeof renderChainPanel === "function") renderChainPanel();
    if (typeof updateStoryCard === "function") updateStoryCard();
    if (typeof syncProgress === "function") syncProgress();
    showToast("The Chain of Life is complete: every niche filled at once.");
    return { type: "chain-complete", checkpoint: ck };
  }
  chainFullLatch = false;
  return null;
}
/* The Chain panel rows, shared by the Phase 6 story card and the
   Freeplay Info view: every niche with its tier and its state.
   Locked rows name the missing factor. */
function chainListHTML() {
  return NICHES.map(n => {
    const st = nicheStateOf(n.id);
    const holder = nicheHolder(n.id);
    const right = st === "filled"
      ? "Filled - Species " + holder.species + ", " + holder.genome.limbs + " limbs"
      : st === "vacant" ? "Vacant - the factor is here, awaiting a creature"
      : "Locked - Needs: " + n.needsText;
    const tag = st === "filled" ? "Filled" : (st === "vacant" ? "Vacant" : "Locked");
    return "<div class='ms " + (st === "filled" ? "done" : "") + "'><b>" + tag + "</b> " + n.name +
      " (Tier " + n.tier + ") - " + right + "</div>";
  }).join("");
}
function renderChainPanel() {
  const box = document.getElementById("chainListInfo");
  if (box) box.innerHTML = chainListHTML();
}

/* ----- The Fruits of Life: the mutate factor and plant niches (v8) -----
   The Chain of Life, for vegetation. A world-level MUTATE FACTOR
   latches on the first time two creatures live in a scene at once;
   before that moment seeds never mutate, whatever the world holds.
   After it, every seed carries the factor, and at germination the
   seed's triggers are evaluated: certain creatures and conditions
   call new kinds of plant into being, each filling one plant niche.
   Exactly ONE plant may hold a niche, and a niche cannot fill until
   its factors exist, the same law as the Chain. Holders are derived
   from the trees list (a mutant plant carries its niche id as its
   kind), so uprooting or losing a plant reopens its niche at once.
   Triggers read a context object built two ways from the same
   fields: positionally at a germinating seed, and globally for the
   panel's Vacant rows, so the panel and the seed agree. */
const FRUIT_RULES = {
  poolRange: 170,      // a pool within this of a seed is "in range"
  reedRange: 90,       // reeds want the water's very edge: a tighter range than other calls
  remainsRange: 150,   // remains within this of a seed
  fertRange: 150,      // fertilizer within this of a seed
  sporeRange: 200,     // a living sporecap satisfies the remains trigger within this
  dryRange: 320,       // the cactus wants NO fresh pool within this...
  dryTemp: 55,         // ...and the temperature above this
  logRange: 240,       // a log within this (or a standing shelter) invites the vine
  berryCycle: 1500,    // dt between ripe berries on a mature Fruit Bearer
  fruitCycle: 3600,    // dt between Fruits of Life on the bloom
  leafCycle: 900,      // dt between shed leaves on a Climber
  reedCleanse: 2,      // freshAge a Water Root removes per dt (pool aging adds 1)
  berryCap: 12, fruitCap: 3, leafCap: 24,
  cactusDrink: 35, cactusCool: 1800
};
const PLANT_NICHES = [
  { id: "berry-bush", name: "The Fruit Bearer", tier: 1,
    needsText: "a Grazer, or a creature that has eaten from a tree, and fresh water in range",
    trigger: c => (c.grazerActive || c.treeEaten) && c.nearFreshPool },
  { id: "sporecap", name: "The Decomposer", tier: 1,
    needsText: "remains or fertilizer in range",
    trigger: c => c.nearRemains || c.nearFertilizer },
  { id: "water-reed", name: "The Water Root", tier: 2,
    needsText: "soil at the edge of a pool",
    trigger: c => c.nearPoolEdge },
  { id: "cactus", name: "The Water Keeper", tier: 2,
    needsText: "dry heat: no fresh water near, and real warmth",
    trigger: c => c.dryHeat },
  { id: "vine", name: "The Climber", tier: 2,
    needsText: "logs or a shelter to climb",
    trigger: c => c.structuresPresent },
  { id: "glowbloom", name: "The Fruit of Life", tier: 3,
    needsText: "an Apex on the hunt, fertilizer, and fresh water, all at once",
    trigger: c => c.apexActive && c.nearFertilizer && c.nearFreshPool }
];
const PLANT_NICHE_BY_ID = {};
for (const n of PLANT_NICHES) PLANT_NICHE_BY_ID[n.id] = n;
/* Germination evaluates the capstone first, then tier 2, then
   tier 1: the most specific calling wins the seed. */
const PLANT_EVAL_ORDER = ["glowbloom", "water-reed", "cactus", "vine", "berry-bush", "sporecap"];
let gardenFullLatch = false; // the all-six-filled completion already fired for this full state
function plantHoldReset() { gardenFullLatch = false; }

/* The trigger context at a point: what the world offers a seed
   germinating right there. A seed always germinates in soil, so a
   pool in range of the point IS soil at the pool's edge. */
function plantContextAt(x, y) {
  const temp = parseFloat(ui.temp.value);
  const pools = poolRepresentatives(bodies);
  const fresh = pools.filter(poolIsFresh);
  const nearF = list => list.some(b => Math.hypot(b.x - x, b.y - y) <= FRUIT_RULES.poolRange);
  const sporeNear = trees.some(tr => tr.kind === "sporecap" && Math.hypot(tr.x - x, tr.y - y) <= FRUIT_RULES.sporeRange);
  return {
    nearFreshPool: nearF(fresh),
    nearPool: nearF(pools),
    nearPoolEdge: pools.some(b => Math.hypot(b.x - x, b.y - y) <= FRUIT_RULES.reedRange),
    nearRemains: bodies.some(b => (b.mat === "meat" || b.mat === "sinew") && Math.hypot(b.x - x, b.y - y) <= FRUIT_RULES.remainsRange) || sporeNear,
    nearFertilizer: bodies.some(b => b.mat === "fertilizer" && (b.nutri || 0) > 0 && Math.hypot(b.x - x, b.y - y) <= FRUIT_RULES.fertRange),
    dryHeat: !fresh.some(b => Math.hypot(b.x - x, b.y - y) <= FRUIT_RULES.dryRange) && temp > FRUIT_RULES.dryTemp,
    grazerActive: creatures.some(c => c.niche === "grazer"),
    treeEaten: ecoTreeEaten,
    apexActive: creatures.some(c => c.niche === "apex"),
    structuresPresent: bodies.some(b => b.mat === "log" && Math.hypot(b.x - x, b.y - y) <= FRUIT_RULES.logRange) || !!lifeShelter,
    temp
  };
}
/* The same context for the whole scene, for the panel: a factor
   counts as present if a seed planted in the right place could
   meet it. nearPoolEdge here means some soil patch sits at a
   pool's very edge, matching what a germinating seed would find. */
function plantContextGlobal() {
  const temp = parseFloat(ui.temp.value);
  const pools = poolRepresentatives(bodies);
  const soils = bodies.filter(b => b.mat === "soil");
  return {
    nearFreshPool: pools.some(poolIsFresh),
    nearPool: soils.some(s => pools.some(p => Math.hypot(p.x - s.x, p.y - s.y) <= FRUIT_RULES.poolRange)),
    nearPoolEdge: soils.some(s => pools.some(p => Math.hypot(p.x - s.x, p.y - s.y) <= FRUIT_RULES.reedRange)),
    nearRemains: bodies.some(b => b.mat === "meat" || b.mat === "sinew") || trees.some(tr => tr.kind === "sporecap"),
    nearFertilizer: bodies.some(b => b.mat === "fertilizer" && (b.nutri || 0) > 0),
    dryHeat: !pools.some(poolIsFresh) && temp > FRUIT_RULES.dryTemp,
    grazerActive: creatures.some(c => c.niche === "grazer"),
    treeEaten: ecoTreeEaten,
    apexActive: creatures.some(c => c.niche === "apex"),
    structuresPresent: bodies.some(b => b.mat === "log") || !!lifeShelter,
    temp
  };
}
/* Pure: which plant niche a context calls into being, most
   specific first, or null for an ordinary tree. */
function plantTriggerFor(ctx) {
  if (!ctx) return null;
  for (const id of PLANT_EVAL_ORDER) if (PLANT_NICHE_BY_ID[id].trigger(ctx)) return id;
  return null;
}
/* The living holder of a plant niche, or null. One holder per
   niche is structural, exactly like the Chain: plantSeed refuses
   a filled niche, and the holder leaving the trees list reopens it. */
function plantHolder(id) { return trees.find(tr => tr.kind === id) || null; }
/* locked (factor missing) / vacant (factors present, unclaimed) /
   filled (a living plant holds it). */
function plantNicheStateOf(id) {
  if (plantHolder(id)) return "filled";
  const n = PLANT_NICHE_BY_ID[id];
  if (!n) return "locked";
  return n.trigger(plantContextGlobal()) ? "vacant" : "locked";
}
function gardenAllFilled() { return PLANT_NICHES.every(n => !!plantHolder(n.id)); }
/* A seed has mutated: counters, first-fill flags, the Story
   witness, and the announcement. Called from plantSeed only. */
function onPlantMutated(tree) {
  life.plantsMutated++;
  unlock("first-mutation");
  if (tree.kind === "berry-bush" && !life.flag_fruit_bearer) { life.flag_fruit_bearer = 1; unlock("fruit-bearer"); }
  if (tree.kind === "glowbloom" && !life.flag_fruit_of_life) { life.flag_fruit_of_life = 1; unlock("fruit-of-life"); }
  if (storyMode) {
    story.mutationSeen = true;
    persistStory();
    if (typeof updateStoryCard === "function") updateStoryCard();
  }
  if (typeof renderFruitPanel === "function") renderFruitPanel();
  if (typeof syncProgress === "function") syncProgress();
  const n = PLANT_NICHE_BY_ID[tree.kind];
  showToast("The seed mutates: " + (n ? n.name : tree.kind) + " rises.");
  return tree;
}
/* The mutate factor itself: latched the first time two creatures
   live in this scene at once, from any source (the anomaly, a
   birth, a wanderer, the player's hand). It never unlatches in
   this scene; each scene earns its own. */
function latchMutate() {
  if (mutateActive) return false;
  mutateActive = true;
  life.flag_mutate = 1;
  if (storyMode) {
    story.mutateSeen = true;
    persistStory();
    if (typeof updateStoryCard === "function") updateStoryCard();
  }
  showToast("Something has changed in the seeds.");
  if (typeof syncProgress === "function") syncProgress();
  saveScene();
  return true;
}
function isMutateActive() { return mutateActive; }
/* The Fruits panel rows, shared by the story card and the Info
   view: every plant niche with its tier and its state. Locked
   rows name the missing factor. */
function fruitListHTML() {
  return PLANT_NICHES.map(n => {
    const st = plantNicheStateOf(n.id);
    const holder = plantHolder(n.id);
    const right = st === "filled"
      ? "Filled - growing at x " + Math.round(holder.x)
      : st === "vacant" ? "Vacant - the factors are here, awaiting a mutated seed"
      : "Locked - Needs: " + n.needsText;
    const tag = st === "filled" ? "Filled" : (st === "vacant" ? "Vacant" : "Locked");
    return "<div class='ms " + (st === "filled" ? "done" : "") + "'><b>" + tag + "</b> " + n.name +
      " (Tier " + n.tier + ") - " + right + "</div>";
  }).join("");
}
function renderFruitPanel() {
  const box = document.getElementById("fruitListInfo");
  if (box) box.innerHTML = fruitListHTML();
}
/* A cactus a thirsty creature can drink from: grown, and rested
   since the last drink it gave. */
function findCactus(c) {
  return nearestOf(c, trees.filter(tr => tr.kind === "cactus" && tr.stage >= 1 && (tr.drinkCool || 0) <= 0), 2400);
}
/* The plant pass, run at the end of stepLife in every macro scene:
   the mutate latch, the mutant plants' work in the world (reeds
   purifying, sporecaps decomposing, bearers and blooms and vines
   shedding their products), then the all-six-filled completion,
   which fires once per continuous full state and, in Story
   Phase 7, Checkpoint 8. Returns the completion event or null. */
function stepPlants(dt) {
  if (!mutateActive && creatures.length >= 2) latchMutate();
  for (const tr of [...trees]) {
    if (!trees.includes(tr)) continue;
    if (tr.drinkCool > 0) tr.drinkCool -= dt;
    if (tr.kind === "water-reed") {
      // The Water Root drinks the stagnation out of the nearest
      // pool in reach, faster than the pool ages: a stagnant pool
      // under reeds slowly comes back to fresh.
      let best = null, bd = 230;
      for (const b of poolRepresentatives(bodies)) {
        const d = Math.hypot(b.x - tr.x, b.y - tr.y);
        if (d < bd) { bd = d; best = b; }
      }
      if (best) adjustPoolFreshAge(best, -FRUIT_RULES.reedCleanse * dt);
    } else if (tr.kind === "sporecap") {
      // The Decomposer eats the dead: remains near it decay far
      // faster, and fertilizer near it is spent into the soil.
      for (const b of bodies) {
        if (Math.hypot(b.x - tr.x, b.y - tr.y) > 130) continue;
        if (b.mat === "meat" || b.mat === "sinew") b.ageT = (b.ageT || 0) + dt * 3;
        else if (b.mat === "fertilizer") b.nutri = Math.max(0, (b.nutri || 0) - dt * 0.002);
      }
    }
    if (tr.stage < 2) continue;   // products come with maturity
    tr.produceT = (tr.produceT || 0) + dt;
    if (tr.kind === "berry-bush" && tr.produceT >= FRUIT_RULES.berryCycle) {
      tr.produceT = 0;
      if (bodies.filter(b => b.mat === "berry").length < FRUIT_RULES.berryCap)
        spawnBody("berry", tr.x + (Math.random() - 0.5) * 26, tr.y + 6, (Math.random() - 0.5) * 1.2, -0.5);
    } else if (tr.kind === "glowbloom" && tr.produceT >= FRUIT_RULES.fruitCycle) {
      tr.produceT = 0;
      if (bodies.filter(b => b.mat === "fruit").length < FRUIT_RULES.fruitCap)
        spawnBody("fruit", tr.x + (Math.random() - 0.5) * 18, tr.y + 4, (Math.random() - 0.5) * 1, -0.6);
    } else if (tr.kind === "vine" && tr.produceT >= FRUIT_RULES.leafCycle) {
      tr.produceT = 0;
      if (bodies.filter(b => b.mat === "leaf").length < FRUIT_RULES.leafCap)
        spawnBody("leaf", tr.x + (Math.random() - 0.5) * 34, tr.y - 16, (Math.random() - 0.5) * 1.4, -0.3);
    }
  }
  if (gardenAllFilled()) {
    if (gardenFullLatch) return null;
    gardenFullLatch = true;
    life.flag_full_garden = 1;
    unlock("full-garden");
    let ck = null;
    if (storyMode && story.phase === 7 && story.checkpoints === 7) ck = reachCheckpoint(8, "Fruits of Life");
    if (typeof renderFruitPanel === "function") renderFruitPanel();
    if (typeof updateStoryCard === "function") updateStoryCard();
    if (typeof syncProgress === "function") syncProgress();
    showToast("The Fruits of Life are complete: every plant niche filled at once.");
    return { type: "garden-complete", checkpoint: ck };
  }
  gardenFullLatch = false;
  return null;
}

/* ----- The ecosystem pass, run at the end of every stepMacro ----- */
function stepLife(dt) {
  const now = performance.now();
  // Pools age where they sit; untouched water turns stagnant. A
  // fierce Sol ages still water a little faster (v9); at or below
  // the default sol the pace is exactly the old one.
  const ageF = solFactor("age", getSol());
  for (const b of bodies) {
    if (b.mat !== "water" || poolBodyCount(b) < 2) continue;
    // Cluster members age as one water: the shared cluster age
    // advances once and is written back to every member (v16).
    if (b.clusterId && b.clusterSize >= 2) { b.freshAge = poolFreshAge(b) + dt * ageF; b.clusterFreshAge = b.freshAge; }
    else b.freshAge = (b.freshAge || 0) + dt * ageF;
  }
  // Seeds: resting on soil plants them; resting anywhere else, they
  // wait, dormant (the story card and a one-off hint say so).
  for (const s of [...bodies]) {
    if (s.mat !== "seed" || !bodies.includes(s)) continue;
    const soil = bodies.find(o => o.mat === "soil" && Math.hypot(o.x - s.x, o.y - s.y) < o.r + s.r + 3 && s.y < o.y + 2);
    if (soil && Math.hypot(s.vx, s.vy) < 1.2) {
      s.restT = (s.restT || 0) + dt;
      if (s.restT >= 20) plantSeed(s, soil);
    } else {
      s.restT = 0;
      if (storyMode && story.phase === 5 && s.supported && Math.hypot(s.vx, s.vy) < 0.4 && now - lastSeedHint > 20000) {
        lastSeedHint = now;
        showToast("That seed needs soil to sprout. It will wait, dormant, until it rests on soil.");
      }
    }
  }
  // Trees ride their soil patch, grow, and drink in fertilizer. A
  // tree whose soil is gone comes up by the roots (no player credit).
  for (const tr of [...trees]) {
    const soil = bodies.find(o => o.id === tr.soilId);
    if (!soil) { uprootTree(tr, "collapse"); continue; }
    tr.x = soil.x; tr.y = soil.y - soil.r * 0.4;
    if (tr.growth < 1) {
      const env = treeEnv(tr, bodies);
      if (env.fert) env.fert.nutri = Math.max(0, (env.fert.nutri || 0) - dt * 0.0012);
      // The Sol feeds growth (v9), scaled here at the call site so
      // growTree itself stays the pure v6 function. A deep freeze
      // (the star gone cold, v9) halts growth outright. The zone's
      // climate and the tree's own altitude lean on growth too
      // (Terrain + Climate, v10): humid lowlands grow lush, arid
      // and alpine ground grows grudgingly.
      // A generated species grows at its own rate (v22): the
      // trait scales the step here, at the call site, so the
      // pure growTree keeps its long-standing timing.
      growTree(tr, weather.deepFreeze ? 0 : dt * solFactor("growth", getSol()) *
        climateFactorAt("growth", tr.x) * altitudeGrowthFactor(tr.x) * (tr.traits ? tr.traits.growthRate : 1), env);
    }
  }
  bodies = bodies.filter(b => b.mat !== "fertilizer" || (b.nutri || 0) > 0);
  // A hard enough hit near a trunk knocks the tree up by its roots.
  for (const tr of [...trees]) {
    const hit = bodies.find(b => Math.abs(b.x - tr.x) < 18 && b.y > tr.y - 52 && b.y < tr.y + 8 && Math.hypot(b.vx, b.vy) > 6.5);
    if (hit) uprootTree(tr, "impact");
  }
  // Remains decay away after a long while. Berries and Fruits of
  // Life are food too, and spoil on the same clock.
  for (const b of bodies) if (b.mat === "meat" || b.mat === "sinew" || b.mat === "leaf" || b.mat === "berry" || b.mat === "fruit") b.ageT = (b.ageT || 0) + dt;
  bodies = bodies.filter(b => !((b.mat === "meat" || b.mat === "sinew" || b.mat === "leaf" || b.mat === "berry" || b.mat === "fruit") && (b.ageT || 0) > LIFE_RULES.decayTime));
  // Shelter watch, throttled: the achievement can be earned in any
  // macro scene, and the story reads lifeShelter for Checkpoint 5.
  shelterT -= dt;
  if (shelterT <= 0) {
    shelterT = 20;
    lifeShelter = detectShelter(bodies);
    if (lifeShelter) unlock("first-shelter");
  }
  stepCreatures(dt);
  // Sentients (v13) step on their own pass, right after the
  // creatures they live among.
  stepSentients(dt);
  // Extinction is not the end: after a quiet spell a new randomly
  // generated creature wanders in from the edge of the world, and
  // the generation counter turns over. It may be the other species.
  if (creatures.length === 0 && ecoHadCreatures) {
    reseedT -= dt;
    if (reseedT <= 0) {
      const c = spawnCreature(Math.random() < 0.5 ? 36 : Math.max(40, macroWorldW() - 36), Math.random() < 0.45 ? "B" : "A");
      if (c) {
        life.generations++;
        showToast("A new creature wanders in from the wilds.");
      }
    }
  }
  // The Chain of Life pass runs over the settled world.
  stepNiches(dt);
  // The Fruits of Life pass runs last of all: the mutate latch,
  // the mutant plants' work, and the garden completion.
  stepPlants(dt);
  // The sentience roll (v13) ticks with the living world: only a
  // locked ecosphere can dawn, and only while its conditions hold.
  stepSentience(dt);
}

/* ---------- Sentience (v13) ----------
   The ecosphere lock-in and the dawn of a sentient species. A
   planet's record can be locked in from Planetary view, forever:
   its Macro surface becomes explore-only (the world runs itself;
   the player watches), while Planetary painting of it stays open.
   In a locked ecosphere whose living conditions all hold, a slow
   roll runs, and when it fires a founding pair of sentients dawns
   in that world's macro scene. Sentients are creature-kind
   entities (kind "sentient") built from meat and sinew like the
   others, but bipeded and upright, with their own think function:
   a balance engine that weighs consumption against cultivation.
   They hold no Chain niche; they are above the Chain. All state
   is per planet and rides the macro scene payload. */
const SENTIENCE_RULES = {
  creatureNiches: 4, plantNiches: 3, climates: 3, weatherKinds: 2,
  creatures: 6, matureTrees: 3,
  cap: 10,                 // sentients per planet, for performance
  rollEvery: 60,           // dt between dawn rolls (about a second)
  rollChance: 0.001        // per roll: about 5.8% per real minute
};
const LOCKED_REASON = "Ecosphere locked: this world runs itself now. Explore, but do not touch.";
function freshSentience() {
  return { dawned: false, everDawned: false, extinct: false, dawnCount: 0,
           planted: 0, tended: 0, consumed: 0, cultivated: 0,
           bornSeen: false, rollT: 0,
           // Tech Levels + the Cov'Tech Bank (v18): the species'
           // technological childhood rides here until founding,
           // when the civ record inherits it whole.
           tech: freshTech() };
}
/* A planet's macro scene, wherever it currently lives: the live
   globals when that world is on screen in Macro, the scene stash,
   a sibling planet store, localStorage, or a fresh empty world. */
function sceneForPlanet(id) {
  if (id === currentMacroPlanetId) {
    if (view === "macro") return { bodies, trees, creatures, weather, terrain, worldMult, sentience, live: true };
    if (scenes.macro) { if (!scenes.macro.sentience) scenes.macro.sentience = freshSentience(); return scenes.macro; }
  }
  if (planetScenes[id]) { if (!planetScenes[id].sentience) planetScenes[id].sentience = freshSentience(); return planetScenes[id]; }
  const loaded = loadPersistedMacroScene(id);
  if (loaded) { if (!loaded.sentience) loaded.sentience = freshSentience(); planetScenes[id] = loaded; return loaded; }
  const fresh = { bodies: [], flashes: [], trees: [], creatures: [], mutate: false, treeEaten: false,
                  weather: freshWeather(), terrain: freshTerrain(), worldMult: null, sentience: freshSentience() };
  planetScenes[id] = fresh;
  return fresh;
}
function sentientCount(list) { return (list || creatures).filter(c => c.kind === "sentient").length; }
function climateSetOf(scene) {
  const cl = scene.terrain && Array.isArray(scene.terrain.climates) && scene.terrain.climates.length
    ? scene.terrain.climates : deriveClimates(scene.bodies || [], 20, getSol());
  return new Set(cl.filter(Boolean));
}
/* The dawn conditions, one list driving the panel checklist, the
   Story card, and the roll gate, so all three always agree. */
const SENTIENCE_CONDITIONS = [
  { id: "creature-niches", label: "Creature niches filled", need: SENTIENCE_RULES.creatureNiches,
    get: s => NICHES.filter(n => s.creatures.some(c => c.kind !== "sentient" && c.niche === n.id)).length },
  { id: "plant-niches", label: "Plant niches filled", need: SENTIENCE_RULES.plantNiches,
    get: s => PLANT_NICHES.filter(n => s.trees.some(t => t.kind === n.id)).length },
  { id: "climates", label: "Distinct climates present", need: SENTIENCE_RULES.climates,
    get: s => climateSetOf(s).size },
  { id: "weather", label: "Weather phenomena witnessed", need: SENTIENCE_RULES.weatherKinds,
    get: s => s.weather && s.weather.witnessed ? Object.keys(s.weather.witnessed).length : 0 },
  { id: "creatures", label: "Living creatures", need: SENTIENCE_RULES.creatures,
    get: s => s.creatures.length },
  { id: "trees", label: "Mature trees", need: SENTIENCE_RULES.matureTrees,
    get: s => s.trees.filter(t => t.stage >= 2).length },
  { id: "fresh-pool", label: "A fresh pool present", need: 1,
    get: s => nicheWorldState(s.bodies, s.trees, s.creatures).freshPools }
];
function sentienceConditions(scene) {
  return SENTIENCE_CONDITIONS.map(c => { const have = c.get(scene); return { id: c.id, label: c.label, need: c.need, have, ok: have >= c.need }; });
}
function sentienceReady(scene) { return sentienceConditions(scene).every(c => c.ok); }
/* The hierarchy stage of a planet's species, from its tallies. */
function sentienceStage(state, pop) {
  if (!state || !state.everDawned) return null;
  if (pop >= 6 && state.consumed > 0 && state.cultivated >= state.consumed) return "Flourishing";
  if (state.planted >= 5) return "Cultivators";
  if (state.bornSeen) return "Settled";
  return "Awakened";
}

/* ----- Ecosphere lock-in ----- */
let lockConfirmId = null, lastLockToast = 0;
function macroLockedNow() {
  if (view !== "macro") return false;
  const rec = findWorld(storyMode ? "home" : currentMacroPlanetId);
  return !!(rec && rec.ecosphereLocked);
}
function macroLockReason() { return macroLockedNow() ? LOCKED_REASON : null; }
function refuseLocked() {
  const now = performance.now();
  if (now - lastLockToast > 2500) { lastLockToast = now; showToast(LOCKED_REASON); }
  return false;
}
/* Two-step and permanent: the first click only arms the confirm,
   the second locks. There is no unlock. */
function lockEcosphere(planetId) {
  const rec = findWorld(planetId);
  if (!rec) return null;
  if (rec.ecosphereLocked) return "locked";
  if (lockConfirmId !== planetId) { lockConfirmId = planetId; renderPlanetInfo(); return "armed"; }
  lockConfirmId = null;
  rec.ecosphereLocked = true;
  persistPlanets();
  if (storyMode && planetId === "home" && !story.sent.locked) { story.sent.locked = true; persistStory(); }
  showToast(rec.name + ": ecosphere locked in. This world runs itself now.");
  renderPlanetInfo();
  renderSentiencePanel();
  if (typeof updateStoryCard === "function") updateStoryCard();
  return "locked";
}

/* ----- The dawn roll ----- */
function stepSentienceRoll(dt, planetId, scene, state) {
  if (!state || state.dawned) return false;
  const rec = findWorld(planetId);
  if (!rec || !rec.ecosphereLocked) return false;
  if (!sentienceReady(scene)) { state.rollT = 0; return false; }
  state.rollT = (state.rollT || 0) + dt;
  if (state.rollT < SENTIENCE_RULES.rollEvery) return false;
  state.rollT = 0;
  return maybeDawn(planetId, undefined, scene, state);
}
/* The only road to a dawn: a locked ecosphere, every condition
   holding, and the roll. Tests drive it with an injected roll. */
function maybeDawn(planetId, roll, scene, state) {
  const rec = findWorld(planetId);
  if (!rec || !rec.ecosphereLocked) return false;
  scene = scene || sceneForPlanet(planetId);
  state = state || scene.sentience || (scene.sentience = freshSentience());
  if (state.dawned) return false;
  if (!sentienceReady(scene)) return false;
  const r = roll === undefined ? Math.random() : roll;
  if (r >= SENTIENCE_RULES.rollChance) return false;
  return dawnSentience(planetId, scene, state);
}
function dawnSentience(planetId, scene, state) {
  const rec = findWorld(planetId);
  // A re-dawn is a new species line (v18): if this world dawned
  // before and no living civilization carries the old line, the
  // Cov'Tech Bank starts empty at Sticks & Stones again.
  if (state.everDawned && !civForHome(planetId)) state.tech = freshTech();
  const w = Math.round(Math.max(W || 0, 320) * (scene.worldMult || 1));
  const shelter = detectShelter(scene.bodies || []);
  let baseX = shelter ? shelter.x : 0;
  if (!baseX) { const mt = (scene.trees || []).find(t => t.stage >= 2); baseX = mt ? mt.x : Math.round(w / 2); }
  const s1 = makeSentient(Math.max(20, baseX - 26), sentientGenome());
  const s2 = makeSentient(Math.min(Math.max(40, w - 20), baseX + 26), sentientGenome());
  scene.creatures.push(s1, s2);
  state.dawned = true; state.everDawned = true; state.extinct = false;
  state.dawnCount = (state.dawnCount || 0) + 1;
  state.dawnRevsAlive = 0;   // Drake (v14): the founding clock starts at the dawn
  life.dawnCount++;
  if (state.dawnCount >= 2) { life.flag_second_dawn = 1; unlock("second-dawn"); }
  else { life.flag_dawn = 1; unlock("the-dawn"); }
  if (Array.isArray(scene.flashes)) scene.flashes.push({ x: baseX, y: (H - 6) - 30, r: 16, life: 1 });
  showToast("Something wakes in " + (rec ? rec.name : "the world") + ". A sentient species has dawned.");
  if (storyMode && planetId === "home") {
    story.sent.dawned = true; persistStory();
    if (typeof updateStoryCard === "function") updateStoryCard();
  }
  const isLive = planetId === currentMacroPlanetId && view === "macro";
  if (!isLive && typeof persistMacroScene === "function") persistMacroScene(planetId);
  renderSentiencePanel();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
/* Live pass: the world on screen in Macro rolls for its planet. */
function stepSentience(dt) {
  const pid = storyMode ? "home" : currentMacroPlanetId;
  if (!findWorld(pid)) return;
  stepSentienceRoll(dt, pid, { bodies, trees, creatures, weather, terrain, worldMult, sentience }, sentience);
}
/* Planetary pass: the selected world can dawn while the player
   watches from orbit, its stored scene and all. */
function stepSentiencePlanetary(dt) {
  const pid = selectedPlanetId;
  const rec = findWorld(pid);
  if (!rec || !rec.ecosphereLocked) return;
  if (pid === currentMacroPlanetId && view === "macro") return;
  const scene = sceneForPlanet(pid);
  stepSentienceRoll(dt, pid, scene, scene.sentience);
}

/* ----- The sentient species ----- */
function sentientGenome() {
  const g = randomGenome("A");
  g.diet = "plants";
  g.stature = 0.9 + Math.random() * 0.4;        // how tall the line grows
  g.cultivation = 0.5 + Math.random() * 0.5;    // the drive to tend the world
  g.lifespan = 420 + Math.random() * 180;
  return g;
}
function mixSentientGenomes(a, b) {
  const m = mixGenomes(a, b);
  m.stature = Math.max(0.7, Math.min(1.5, ((a.stature || 1) + (b.stature || 1)) / 2 + (Math.random() - 0.5) * 0.06));
  m.cultivation = Math.max(0.2, Math.min(1, ((a.cultivation || 0.7) + (b.cultivation || 0.7)) / 2 + (Math.random() - 0.5) * 0.1));
  return m;
}
/* The biped body plan: a head, a torso, two arms of two segments,
   two legs of three, all meat and sinew like every living thing. */
function buildSentientParts(g) {
  return [
    { part: "head", mat: "meat" }, { part: "torso", mat: "meat" },
    { part: "arm", mat: "sinew" }, { part: "arm", mat: "meat" },
    { part: "arm", mat: "sinew" }, { part: "arm", mat: "meat" },
    { part: "leg", mat: "meat" }, { part: "leg", mat: "sinew" }, { part: "leg", mat: "meat" },
    { part: "leg", mat: "meat" }, { part: "leg", mat: "sinew" }, { part: "leg", mat: "meat" }
  ];
}
function makeSentient(x, genome) {
  const g = genome || sentientGenome();
  if (!g.lifespan) g.lifespan = 480;
  const r = Math.round(g.size * 1.4);
  return { id: creatureSeq++, kind: "sentient", species: "S", genome: g, parts: buildSentientParts(g),
           x, y: (H - 6) - r, vx: 0, vy: 0, dir: Math.random() < 0.5 ? -1 : 1, r,
           food: 75, water: 75, energy: 90, health: 100, ageSec: 0,
           state: "wander", target: null, thinkT: Math.random() * 20, actT: 0,
           sickT: 0, mateCool: 0, gut: 0, burrowed: false, soilId: 0,
           niche: null, carrying: null, parentId: 0,
           walk: Math.random() * 6.28, wanderX: x };
}
function spawnSentient(x, genome) {
  if (sentientCount() >= SENTIENCE_RULES.cap) return null;
  const c = makeSentient(x, genome);
  ensureSentientGen(c);
  creatures.push(c);
  ecoHadCreatures = true;
  return c;
}
function reproduceSentient(a, b) {
  if (sentientCount() >= SENTIENCE_RULES.cap) return null;
  const child = makeSentient((a.x + b.x) / 2, mixSentientGenomes(a.genome, b.genome));
  child.parentId = a.id;
  child.food = 60; child.water = 60;
  creatures.push(child);
  ecoHadCreatures = true;
  a.food = Math.max(5, a.food - 20); b.food = Math.max(5, b.food - 20);
  a.mateCool = 1800; b.mateCool = 1800;
  a.state = "wander"; b.state = "wander";
  life.sentientsBorn++;
  sentience.bornSeen = true;
  flashes.push({ x: child.x, y: child.y - 10, r: 8, life: 1 });
  noteSentientBorn();
  if (typeof syncProgress === "function") syncProgress();
  return child;
}
/* Story Phase 8 hears of the first born child here; the phase's
   own evaluator writes Checkpoint 9, and only there. */
function noteSentientBorn() {
  if (storyMode && story.phase === 8) evalSentGoal(0);
  if (typeof updateStoryCard === "function") updateStoryCard();
}
function killSentient(c, cause) {
  const i = creatures.indexOf(c);
  if (i === -1) return null;
  creatures.splice(i, 1);
  const remains = collapseParts(c);
  for (const r of remains) spawnBody(r.mat, r.x, r.y, r.vx, r.vy);
  life.creaturesDied++;
  flashes.push({ x: c.x, y: c.y, r: 9, life: 1 });
  if (sentience.dawned && !creatures.some(o => o.kind === "sentient")) {
    sentience.dawned = false;
    sentience.extinct = true;
    sentience.dawnRevsAlive = 0;   // Drake (v14): a dead species restarts the founding clock
    showToast("The sentient species has gone extinct. The world remembers them, and the dawn can come again.");
    renderSentiencePanel();
  }
  if (creatures.length === 0) onExtinction();
  return remains;
}
function bareSoilFor(c) {
  return nearestOf(c, bodies.filter(b => b.mat === "soil" && !trees.some(t => t.soilId === b.id)), 2400);
}
/* The balance engine. A sentient reads the world and weighs what
   it takes against what it gives back: it eats (fruit and berries
   first) but stops at satiation, drinks, plants and tends when
   the world runs short, stirs stagnant water clear, carries logs
   home, raises its children close, and defends them hard. */
function thinkSentient(c) {
  const parent = c.parentId ? creatures.find(o => o.id === c.parentId && o.kind === "sentient") : null;
  if (parent && c.ageSec < LIFE_RULES.adultAge && Math.abs(parent.x - c.x) > 130) {
    c.state = "follow"; c.target = parent; return c.state;
  }
  const threat = creatures.find(o => o !== c && o.kind !== "sentient" && o.state === "attack" && o.target &&
    (o.target === c || (o.target.kind === "sentient" && o.target.parentId === c.id)) &&
    Math.hypot(o.x - c.x, o.y - c.y) < 220);
  if (threat) { c.state = c.health > 35 ? "defend" : "flee"; c.target = threat; return c.state; }
  if (c.water < 38) { c.state = "seekwater"; c.target = null; return c.state; }
  if (c.food < 55) { c.state = "seekfood"; c.target = null; return c.state; }
  const night = dayPhaseAt(weather.dayT || 0).id === "night";
  if ((night && lifeShelter) || c.energy < 18) { c.state = "rest"; c.target = null; return c.state; }
  if (c.ageSec >= LIFE_RULES.adultAge && c.mateCool <= 0 && c.food > 62 && c.water > 55 &&
      sentientCount() < SENTIENCE_RULES.cap) {
    const mate = creatures.find(o => o !== c && o.kind === "sentient" && o.ageSec >= LIFE_RULES.adultAge &&
      o.mateCool <= 0 && o.food > 55 && Math.abs(o.x - c.x) < 260);
    if (mate) { c.state = "seekmate"; c.target = mate; return c.state; }
  }
  if (c.carrying === "seed" && bareSoilFor(c)) { c.state = "plantseed"; c.target = null; return c.state; }
  if (c.carrying === "log") { c.state = "placelog"; c.target = null; return c.state; }
  if (!c.carrying) {
    const wantTrees = 3 + sentientCount() * 2;
    const seedBody = nearestOf(c, bodies.filter(b => b.mat === "seed"), 2400);
    if (seedBody && (trees.length < wantTrees || bareSoilFor(c))) { c.state = "fetchseed"; c.target = seedBody; return c.state; }
    if (bareSoilFor(c) && trees.some(t => t.stage >= 2)) { c.state = "gatherseed"; c.target = null; return c.state; }
  }
  const growing = trees.find(t => t.growth < 1);
  if (growing && c.genome.cultivation > 0.35) { c.state = "tend"; c.target = growing; return c.state; }
  const stag = nearestOf(c, bodies.filter(b => poolIsStagnant(b)), 2400);
  if (stag) { c.state = "tendwater"; c.target = stag; return c.state; }
  if (lifeShelter && !c.carrying) {
    const log = bodies.find(b => b.mat === "log" && Math.abs(b.x - lifeShelter.x) > 90);
    if (log) { c.state = "fetchlog"; c.target = log; return c.state; }
  }
  c.state = "wander";
  if (Math.abs(c.x - c.wanderX) < 24 || Math.random() < 0.02) {
    const anchor = lifeShelter ? lifeShelter.x : (trees.length ? trees[0].x : c.x);
    c.wanderX = Math.max(20, Math.min(macroWorldW() - 20, anchor + (Math.random() - 0.5) * 260));
  }
  return c.state;
}
function actSentient(c, dt, deaths) {
  const st = c.state;
  if (st === "wander") { moveToward(c, c.wanderX, dt, 0.55); return; }
  if (st === "follow") {
    const p = c.target;
    if (p && creatures.includes(p)) moveToward(c, p.x + (c.id % 2 ? 18 : -18), dt, 1.05);
    else { c.state = "wander"; }
    return;
  }
  if (st === "flee") {
    const t = c.target;
    if (t && creatures.includes(t)) {
      const away = c.x <= t.x ? -1 : 1;
      c.dir = away; c.x += away * c.genome.speed * 1.5 * dt; c.walk += dt * 0.5;
    }
    return;
  }
  if (st === "defend") {
    const t = c.target;
    if (!t || !creatures.includes(t)) { c.state = "wander"; c.thinkT = 0; return; }
    if (moveToward(c, t.x, dt, 1.25) < c.r + t.r + 8) {
      c.actT += dt;
      // A stronger bite than any creature's: a parent defending
      // its child does not hold back.
      if (c.actT >= 26) { c.actT = 0; hurtCreature(t, 6 + c.genome.size * 0.5, deaths); flashes.push({ x: t.x, y: t.y, r: 6, life: 0.7 }); }
    } else c.actT = 0;
    return;
  }
  if (st === "seekwater") {
    const w = findWater(c);
    if (!w) { c.state = "wander"; return; }
    if (Math.hypot(w.x - c.x, w.y - c.y) < w.r + c.r + 14) {
      c.actT += dt;
      if (c.actT >= 45) { c.actT = 0; drinkFromPool(c, w); c.state = "wander"; c.thinkT = 0; }
    } else { c.actT = 0; moveToward(c, w.x, dt, 1); }
    return;
  }
  if (st === "seekfood") {
    // Satiation: a sentient stops eating when it is full. It never
    // gorges the way a creature does.
    if (c.food >= 92) { c.state = "wander"; return; }
    const f = findFood(c);
    if (!f) { c.state = "wander"; return; }
    if (f.growth !== undefined) {
      if (!trees.includes(f)) { c.state = "wander"; c.thinkT = 0; return; }
      if (moveToward(c, f.x, dt, 1) < 32) {
        c.actT += dt;
        if (c.actT >= 40) { c.actT = 0; eatTreeTick(c, f); sentience.consumed++; if (c.food >= 92) { c.state = "wander"; c.thinkT = 0; } }
      } else c.actT = 0;
      return;
    }
    if (!bodies.includes(f)) { c.state = "wander"; c.thinkT = 0; return; }
    if (moveToward(c, f.x, dt, 1) < f.r + c.r + 6) {
      bodies = bodies.filter(b => b !== f);
      c.food = Math.min(100, c.food + (f.mat === "fruit" ? 30 : f.mat === "berry" ? 24 : 16));
      c.gut += 12;
      sentience.consumed++;
      c.state = "wander"; c.thinkT = 0;
    }
    return;
  }
  if (st === "seekmate") {
    const m = c.target;
    if (!m || !creatures.includes(m)) { c.state = "wander"; return; }
    if (moveToward(c, m.x, dt, 1.1) < c.r + m.r + 10) reproduceSentient(c, m);
    return;
  }
  if (st === "rest") {
    // Sleep at the shelter when there is one; otherwise rest where
    // it stands. Energy returns in stepSentients while resting.
    const spot = lifeShelter ? lifeShelter.x : c.x;
    if (Math.abs(c.x - spot) > 14) moveToward(c, spot, dt, 0.9);
    return;
  }
  if (st === "fetchseed") {
    const s = c.target;
    if (!s || !bodies.includes(s)) { c.state = "wander"; c.thinkT = 0; return; }
    if (moveToward(c, s.x, dt, 1.05) < s.r + c.r + 6) {
      bodies = bodies.filter(b => b !== s);
      c.carrying = "seed"; c.state = "plantseed"; c.thinkT = 0;
    }
    return;
  }
  if (st === "gatherseed") {
    const t = nearestOf(c, trees.filter(tr => tr.stage >= 2), 2400);
    if (!t) { c.state = "wander"; return; }
    if (moveToward(c, t.x, dt, 1) < 34) {
      c.actT += dt;
      if (c.actT >= 55) { c.actT = 0; c.carrying = "seed"; c.state = "plantseed"; c.thinkT = 0; }
    } else c.actT = 0;
    return;
  }
  if (st === "plantseed") {
    const soil = bareSoilFor(c);
    if (!soil) { c.state = "wander"; return; }
    if (moveToward(c, soil.x, dt, 1.05) < soil.r + c.r * 0.5) {
      const sb = spawnBody("seed", soil.x, soil.y - soil.r, 0, 0);
      c.carrying = null;
      plantSeed(sb, soil);
      sentience.planted++; sentience.cultivated++;
      life.sentientsPlanted++;
      if (typeof syncProgress === "function") syncProgress();
      c.state = "wander"; c.thinkT = 0;
    }
    return;
  }
  if (st === "tend") {
    const t = c.target;
    if (!t || !trees.includes(t) || t.growth >= 1) { c.state = "wander"; c.thinkT = 0; return; }
    if (moveToward(c, t.x, dt, 1) < 36) {
      // Standing near a growing tree speeds it: the tending hand.
      growTree(t, dt * 1.6, treeEnv(t, bodies));
      c.actT += dt;
      if (c.actT >= 50) { c.actT = 0; sentience.tended++; sentience.cultivated++; }
    } else c.actT = 0;
    return;
  }
  if (st === "tendwater") {
    const p = c.target;
    if (!p || !bodies.includes(p) || !poolIsStagnant(p)) { c.state = "wander"; c.thinkT = 0; return; }
    if (moveToward(c, p.x, dt, 1) < p.r + c.r + 12) {
      // Stirring a stagnant pool clears it, slowly. A sentient can
      // keep water good; it cannot make water where there is none.
      adjustPoolFreshAge(p, -dt * 2.5);
      c.actT += dt;
      if (c.actT >= 100) { c.actT = 0; sentience.tended++; sentience.cultivated++; }
    } else c.actT = 0;
    return;
  }
  if (st === "fetchlog") {
    const l = c.target;
    if (!l || !bodies.includes(l)) { c.state = "wander"; c.thinkT = 0; return; }
    if (moveToward(c, l.x, dt, 1) < l.r + c.r + 8) {
      bodies = bodies.filter(b => b !== l);
      c.carrying = "log"; c.state = "placelog"; c.thinkT = 0;
    }
    return;
  }
  if (st === "placelog") {
    if (!lifeShelter) { c.carrying = null; c.state = "wander"; return; }
    if (moveToward(c, lifeShelter.x, dt, 1) < 26) {
      spawnBody("log", lifeShelter.x + (Math.random() - 0.5) * 30, (H - 6) - 30, 0, 0);
      c.carrying = null; sentience.cultivated++;
      c.state = "wander"; c.thinkT = 0;
    }
    return;
  }
}
function stepSentients(dt) {
  const deaths = [];
  for (const c of [...creatures]) {
    if (c.kind !== "sentient" || !creatures.includes(c)) continue;
    const resting = c.state === "rest";
    c.food = Math.max(0, c.food - 0.008 * dt);
    c.water = Math.max(0, c.water - 0.014 * dt);
    c.energy = resting ? Math.min(100, c.energy + 0.30 * dt) : Math.max(0, c.energy - 0.005 * dt);
    c.ageSec += dt / 60;
    if (c.mateCool > 0) c.mateCool -= dt;
    if (c.sickT > 0) { c.sickT -= dt; c.health -= 0.045 * dt; }
    if (c.food <= 0 || c.water <= 0) c.health -= 0.05 * dt;
    else if (c.food > 50 && c.water > 50 && c.sickT <= 0) c.health = Math.min(100, c.health + 0.02 * dt);
    if (c.health <= 0 || c.ageSec > (c.genome.lifespan || 480)) { deaths.push(c); continue; }
    c.y = groundY(c.x) - c.r;
    // Possession (v22): a possessed sentient is driven by the
    // player; its needs drained above still tick.
    if (isPossessed(c)) { c.x = wrapWorldX(c.x); continue; }
    c.thinkT -= dt;
    if (c.thinkT <= 0) { thinkSentient(c); c.thinkT = 16 + Math.random() * 10; }
    actSentient(c, dt, deaths);
    c.x = wrapWorldX(c.x);   // the plane loops (v15), for sentients too
    if (c.gut >= 24) {
      c.gut -= 24;
      spawnBody("fertilizer", c.x + (Math.random() - 0.5) * 12, groundY(c.x) - MATERIALS.fertilizer.r - 1, 0, 0);
    }
  }
  for (const d of deaths) killSentient(d);
  // Flourishing: a populous species whose cultivation has caught
  // up with its consumption.
  if (sentience.dawned && !life.flag_flourishing && sentientCount() >= 6 &&
      sentience.consumed > 0 && sentience.cultivated >= sentience.consumed) {
    life.flag_flourishing = 1;
    unlock("flourishing-minds");
    if (typeof syncProgress === "function") syncProgress();
  }
}

/* ----- The Sentience panel ----- */
function sentiencePanelHTML(planetId) {
  const rec = findWorld(planetId);
  if (!rec) return "";
  if (!rec.ecosphereLocked)
    return "<div class='ms'>Lock in this planet's ecosphere to begin watching for sentience.</div>";
  const scene = sceneForPlanet(planetId);
  const st = scene.sentience || freshSentience();
  const pop = sentientCount(scene.creatures);
  let h = "";
  if (st.dawned) {
    h += "<div class='ms'><b>Sentient Species</b> - " + pop + " alive - Stage: <b>" + (sentienceStage(st, pop) || "Awakened") + "</b></div>";
    const stages = [["Awakened", st.everDawned], ["Settled", st.bornSeen], ["Cultivators", st.planted >= 5],
      ["Flourishing", pop >= 6 && st.consumed > 0 && st.cultivated >= st.consumed]];
    for (const [name, on] of stages) h += "<div class='ms'>" + (on ? "&#10003; " : "&#183; ") + name + "</div>";
    h += "<div class='ms'>Planted " + st.planted + " - Tended " + st.tended + " - Cultivation " + st.cultivated + " vs consumption " + st.consumed + "</div>";
    h += techLineHTML(planetId);
    h += "<div class='ms'>Sentients hold no niche in the Chain of Life. They are above it.</div>";
  } else {
    if (st.extinct) h += "<div class='ms'>Dawned once. If the conditions are made right again, it can dawn again.</div>";
    const conds = sentienceConditions(scene);
    const ready = conds.every(c => c.ok);
    h += "<div class='ms'><b>" + (ready ? "Dawning Possible" : "Gathering") + "</b> - the dawn roll runs only while every condition holds.</div>";
    for (const c of conds) h += "<div class='ms'>" + (c.ok ? "&#10003; " : "&#183; ") + c.label + ": " + Math.min(c.have, c.need) + "/" + c.need + "</div>";
    h += "<div class='ms'>Sentients hold no niche in the Chain of Life. They are above it.</div>";
  }
  return h;
}
function renderSentiencePanel() {
  const a = document.getElementById("sentienceListInfo");
  if (a) a.innerHTML = sentiencePanelHTML(selectedPlanetId);
  const b = document.getElementById("sentiencePanel");
  if (b) b.innerHTML = sentiencePanelHTML(selectedPlanetId);
}

/* ----- Story Phase 8: Sentience ----- */
/* Objectives: lock Home in, meet the dawn conditions (the dawn
   itself is the proof), witness the dawn, raise the species to
   Settled. The evaluator syncs the witnessed flags from the world
   and writes Checkpoint 9, and only there, when all four hold. */
function evalSentGoal(dt) {
  if (!storyMode || story.phase !== 8) return null;
  const home = findWorld("home");
  if (home && home.ecosphereLocked && !story.sent.locked) { story.sent.locked = true; persistStory(); }
  const scene = sceneForPlanet("home");
  const st = scene.sentience;
  if (st && st.dawned && !story.sent.dawned) { story.sent.dawned = true; persistStory(); }
  if (st && st.bornSeen && !story.sent.settled) { story.sent.settled = true; persistStory(); }
  let done = null;
  if (story.sent.locked && story.sent.dawned && story.sent.settled && story.checkpoints < 9) {
    done = reachCheckpoint(9, "Sentience");
    showStoryComplete();
  }
  if (typeof updateStoryCard === "function") updateStoryCard();
  return done;
}
/* ---------- Drake's Equation (v14) ----------
   The final questline. A dawned species that is still alive at
   the end of three full revolutions of its world becomes a
   PLANETARY CIVILIZATION: named, bannered, and traited by the
   world that raised it, and from there the equation itself is
   the road: First Signals (fc), First Orbit, Colonization, the
   Trade Web, and The Long Watch (L). The civilization runs an
   abstract economy the player never touches directly: total
   population against working population, workers drafted into
   security, compliance, fortitude, and resources read off the
   living worlds. It balances itself; the player shapes worlds,
   trade, and the sky. The sky, once any civilization reaches
   First Orbit, fights back: electrostatic and magnetic
   anomalies drift through the system to be scrubbed away by
   hand, comets fall to be swatted or tapped down, and ships
   fly real missions between real planets: scouts, colony
   ships, trade haulers, patrols, and, once Weapons of War are
   unlocked, conquest fleets. State is device-local: civs ride
   hwgame_civs_v1; ships, anomalies, comets, and the event log
   ride hwgame_drake_v1. */
const CIVS_KEY = "hwgame_civs_v1";
const DRAKE_KEY = "hwgame_drake_v1";
const DRAKE_RULES = {
  gateRevs: 3,             // revolutions a dawned species must survive to found a civ
  signalsRevs: 2,          // stable revolutions that complete First Signals
  launchEvery: 1500,       // dt between launch attempts at First Orbit (about 25 s)
  launchBase: 0.30,        // first-attempt success chance at First Orbit
  launchPerAttempt: 0.07,  // each wreck teaches: the chance climbs
  shipEvery: 2100,         // dt between mission decisions at Colonization (about 35 s)
  longWatchRevs: 5,        // unbroken revolutions that complete The Long Watch
  anomalyEvery: [2400, 4200],  // dt between anomaly spawns (about 40 to 70 s)
  cometEvery: [3000, 5400],    // dt between comet spawns (about 50 to 90 s)
  anomalyMax: 3,
  colonyShare: 0.08,       // of home population, a colony ship carries
  rogueShare: 0.12,        // a colony under this trade share may go rogue
  rejoinShare: 0.25,       // a rogue at this would-be share may be talked home
  securityUnlock: 25,      // security percent that, sustained, unlocks Weapons of War
  securityHold: 20,        // security percent that keeps war technology advancing
  starveLine: 0.22         // a young colony on a poorer world than this starves
};
const DRAKE_STAGE_NAMES = { 1: "First Signals", 2: "First Orbit", 3: "Colonization", 4: "Trade Web", 5: "The Long Watch" };
const WAR_TIERS = { 1: "Militia", 2: "Orbital Fleets", 3: "Interplanetary Strike", 4: "Starforge Arms" };
let civs = [], civSeq = 0;
let ships = [], shipSeq = 0;
let anomalies = [], anomalySeq = 0;
let comets = [], cometSeq = 0;
let drakeEvents = [];
let anomalyT = 1800, cometT = 2600;
let drakeNow = 0;          // the planetary render clock, in frames
/* Every gameplay roll in this system runs through drakeRng, so
   tests can inject fate. Identity, names, traits, banners, and
   ship designs run through the seeded generator instead: the
   same world always raises the same civilization. */
let drakeRng = Math.random;
function setDrakeRng(fn) { drakeRng = typeof fn === "function" ? fn : Math.random; }
function drakeSeededRng(seedStr) {
  let h = 2166136261;
  const s = String(seedStr);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function drakeClamp100(v) { return Math.max(0, Math.min(100, v)); }
function worldName(id) { const w = findWorld(id); return w ? w.name : "a lost world"; }
function currentRev(planetId) {
  const p = findWorld(planetId);
  return p && p.orbit ? Math.floor((p.orbit.total || 0) / (Math.PI * 2)) : 0;
}
function persistCivs() { try { localStorage.setItem(CIVS_KEY, JSON.stringify({ civs, seq: civSeq })); } catch (e) {} }
function persistDrake() {
  try { localStorage.setItem(DRAKE_KEY, JSON.stringify({ ships, anomalies, comets, events: drakeEvents, shipSeq, anomalySeq, cometSeq, anomalyT, cometT })); } catch (e) {}
}
/* Older saves wake into newer rules (v17): fill the fields a
   civilization record has grown since it was written, so badges,
   lasers, and feature state always read a complete record. */
function normalizeCiv(civ) {
  if (!civ) return civ;
  if (!civ.badges) civ.badges = {};
  if (typeof civ.peakPop !== "number") civ.peakPop = totalPop(civ);
  if (typeof civ.fellToAshes !== "boolean") civ.fellToAshes = false;
  if (typeof civ.diplomacyWins !== "number") civ.diplomacyWins = 0;
  if (typeof civ.coloniesLifetime !== "number") civ.coloniesLifetime = (civ.colonies || []).length;
  if (!("firstAttemptOutcome" in civ)) civ.firstAttemptOutcome = (civ.colonies && civ.colonies.length) || civ.attempts > 0 ? "success" : null;
  if (typeof civ.stormPending !== "boolean") civ.stormPending = false;
  if (typeof civ.laserTier !== "number") civ.laserTier = 1;
  if (typeof civ.laserHoldRevs !== "number") civ.laserHoldRevs = 0;
  if (!civ.lasers) civ.lasers = {};
  if (typeof civ.lastContactSettle !== "number") civ.lastContactSettle = -99;
  // Tech Levels (v18): older records wake with an empty bank.
  if (!civ.tech) civ.tech = freshTech();
  if (typeof civ.techBaseline !== "number") civ.techBaseline = techScoreOf(civ.tech);
  if (!("techBlock" in civ)) civ.techBlock = null;
  // The Dyson Accord, Chaos & Order, the rogue lifecycle (v19):
  // older records wake pre-ladder, unchosen, and with a seceded
  // world read as the breakaway it already was.
  if (typeof civ.energyTier !== "number") civ.energyTier = 0;
  if (typeof civ.surplusRevs !== "number") civ.surplusRevs = 0;
  if (!("order" in civ)) civ.order = null;
  if (typeof civ.orderReason !== "string") civ.orderReason = "";
  if (typeof civ.orderTrigger !== "string") civ.orderTrigger = "";
  if (typeof civ.warsWon !== "number") civ.warsWon = 0;
  if (typeof civ.warsLost !== "number") civ.warsLost = 0;
  if (typeof civ.warCasualties !== "number") civ.warCasualties = 0;
  if (typeof civ.sovereign !== "boolean") civ.sovereign = false;
  if (typeof civ.breakaway !== "boolean") civ.breakaway = !!civ.rogue && !civ.sovereign;
  if (typeof civ.stableRevs !== "number") civ.stableRevs = 0;
  if (!("joinedCivId" in civ)) civ.joinedCivId = null;
  return civ;
}
function restoreCivs() {
  try {
    const d = JSON.parse(localStorage.getItem(CIVS_KEY) || "null");
    if (d && Array.isArray(d.civs)) { civs = d.civs.map(normalizeCiv); civSeq = d.seq || civs.length; }
  } catch (e) {}
}
function restoreDrake() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAKE_KEY) || "null");
    if (d) {
      ships = Array.isArray(d.ships) ? d.ships : [];
      anomalies = Array.isArray(d.anomalies) ? d.anomalies : [];
      comets = Array.isArray(d.comets) ? d.comets : [];
      drakeEvents = Array.isArray(d.events) ? d.events : [];
      shipSeq = d.shipSeq || ships.length; anomalySeq = d.anomalySeq || anomalies.length;
      cometSeq = d.cometSeq || comets.length;
      if (typeof d.anomalyT === "number") anomalyT = d.anomalyT;
      if (typeof d.cometT === "number") cometT = d.cometT;
    }
  } catch (e) {}
}
restoreCivs();
restoreDrake();
/* The event log: newest first, capped, toasted when it matters.
   The panel reads it back; the sky keeps the receipts. */
function drakeEvent(msg, major) {
  drakeEvents.unshift({ msg, at: Date.now() });
  if (drakeEvents.length > 40) drakeEvents.length = 40;
  if (major) showToast(msg.length > 110 ? msg.slice(0, 107) + "..." : msg);
  persistDrake();
  renderDrakePanel();
}
function drakeEventsHTML() {
  if (!drakeEvents.length) return "";
  return drakeEvents.slice(0, 6).map(e => "<div class='ms'>" + e.msg + "</div>").join("");
}

/* ----- Founding: a civilization unique to its species ----- */
const CIV_SYLLABLES = ["ka", "ren", "tho", "mi", "sa", "vel", "or", "an", "tu", "esh", "il", "dra", "mo", "qui", "ze", "pha", "ru", "sen", "tal", "iv"];
const CIV_SUFFIXES = ["Accord", "Reach", "Kindred", "Compact", "Voyage", "Hearth"];
const CIV_DEFAULT_TRAITS = ["Keepers", "Wayfarers", "Tidebound", "Emberkin", "Stonewrought"];
function hslHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  const to = v => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return "#" + to(r) + to(g) + to(b);
}
/* Pure: the identity a world raises, from its seed alone. The
   name is syllables and a suffix; the banner is the planet's hue
   shifted toward the species' own color; the two traits are
   drawn by rules from the home world as it stood at the dawn:
   a hot world makes Star-Watchers, a burrower's world Delvers,
   grazers under berry bushes Growers, the hardy's world
   Endurers, an open sky-and-water world Brokers, and the
   default pool fills whatever the rules leave open. */
function generateCivIdentity(planetId, genomeRef, scene) {
  const planet = findWorld(planetId);
  const seed = planetId + ":" + ((genomeRef && genomeRef.hue) || 0) + ":" + ((genomeRef && genomeRef.size) || 0);
  const rng = drakeSeededRng("civ:" + seed);
  const nSyl = 2 + Math.floor(rng() * 2);
  let stem = "";
  for (let i = 0; i < nSyl; i++) stem += CIV_SYLLABLES[Math.floor(rng() * CIV_SYLLABLES.length)];
  stem = stem.charAt(0).toUpperCase() + stem.slice(1);
  const name = stem + " " + CIV_SUFFIXES[Math.floor(rng() * CIV_SUFFIXES.length)];
  const gHue = genomeRef && isFinite(genomeRef.hue) ? genomeRef.hue : 40;
  const bannerColor = hexLerp(planet ? planet.hue : "#7a6a53", hslHex(gHue, 62, 55), 0.45);
  const creaturesHere = scene ? scene.creatures : [];
  const treesHere = scene ? scene.trees : [];
  const hasNiche = id => creaturesHere.some(c => c.kind !== "sentient" && c.niche === id);
  const ruled = [];
  if (planet && planet.heat >= 0.4) ruled.push("Star-Watchers");
  if (hasNiche("burrower")) ruled.push("Delvers");
  if (hasNiche("grazer") && treesHere.some(t => t.kind === "berry-bush")) ruled.push("Growers");
  if (hasNiche("hardy")) ruled.push("Endurers");
  if (planet && planet.atmosphere >= 0.55 && planet.water >= 0.4) ruled.push("Brokers");
  const traits = ruled.slice(0, 2);
  const pool = CIV_DEFAULT_TRAITS.slice();
  while (traits.length < 2 && pool.length) {
    const t = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    if (!traits.includes(t)) traits.push(t);
  }
  return { name, bannerColor, traits, seed };
}
/* ---------- Energy + infrastructure capacity (v16) ----------
   Every civilization now runs on power. Each revolution, each
   managed planet's energy is accounted: generation from the
   star (live sol and the planet's heat band), from biomass
   (mature trees and fruit plants on its surface), from the
   world's depth (geothermal, scaled by world size), from
   orbit and from stellar capture as the equation climbs;
   demand from population upkeep, production, security
   (inflated by war tiers), and the fleet. Surplus banks;
   deficit taxes production, compliance, and fortitude.
   Fortitude's weights were rebalanced to carry energy at 0.15
   (resources trimmed to 0.25, trend to 0.15, diversity to
   0.05). Routes carry energy after goods: a surplus world
   feeds a deficit colony on its route, and a covered colony
   is a more loyal colony. And a planet can only hold so much:
   capacity = floor(worldMult x (6 + 2 x stage)) units of
   infrastructure, the governor builds toward the need, and
   every paved percent trims the world's resources a little. */
const ENERGY_RULES = {
  foundingGrant: 60,     // the bank a civilization is born with
  bankBase: 80, bankPerStage: 60,
  launchThreshold: 40,   // First Orbit attempts tick only at or above this
  launchCost: 10,        // per First Orbit attempt
  colonyCost: 60,        // a colony ship launch draws this (down to zero if short)
  upkeepPer100: 1.5,     // demand per 100 population
  productionDraw: 0.02,  // demand per point of production
  securityDraw: 0.06,    // demand per security worker, before the war multiplier
  fleetPerClass: 3,      // demand per active ship class
  solarFieldGen: 7, geoPlantGen: 11, fusionPlantGen: 24, ringGen: 13,
  geoBasePerMult: 6, orbitalBase: 14, stellarBase: 12
};
const INFRA_ITEMS = {
  solar:  { name: "Solar Field", cap: 1, gen: ENERGY_RULES.solarFieldGen, surface: true },
  geo:    { name: "Geothermal Plant", cap: 2, gen: ENERGY_RULES.geoPlantGen, surface: true },
  fusion: { name: "Fusion Plant", cap: 3, gen: ENERGY_RULES.fusionPlantGen, surface: true, minStage: 3 },
  ring:   { name: "Orbital Ring", cap: 4, gen: ENERGY_RULES.ringGen, surface: false, minStage: 4 },
  // Civilization features (v17) hold capacity in the same law:
  // the shipyard rides orbit (no surface), the xenolinguistics
  // array stands on the ground. The governor never builds these;
  // the player raises them from badges, through the feature code.
  shipyard: { name: "Orbital Shipyard", cap: 3, gen: 0, surface: false, feature: true },
  xeno:   { name: "Xenolinguistics Array", cap: 2, gen: 0, surface: true, feature: true }
};
function ensureInfra(civ, planetId) {
  if (!civ.infra) civ.infra = {};
  if (!civ.infra[planetId]) civ.infra[planetId] = { solar: 0, geo: 0, fusion: 0, ring: 0, shipyard: 0, xeno: 0 };
  return civ.infra[planetId];
}
/* The capacity law: a planet's size (its macro plane length,
   through worldMult) times what its Drake stage can organize. */
function infraCapacity(planet, stage) {
  if (!planet) return 0;
  return Math.floor(planetWorldMult(planet.seedCount) * (6 + 2 * (stage || 1)));
}
function infraUsed(infra) {
  if (!infra) return 0;
  let n = 0;
  for (const k of Object.keys(INFRA_ITEMS)) n += (infra[k] || 0) * INFRA_ITEMS[k].cap;
  return n;
}
function infraSurfaceUsed(infra) {
  if (!infra) return 0;
  let n = 0;
  for (const k of Object.keys(INFRA_ITEMS)) if (INFRA_ITEMS[k].surface) n += (infra[k] || 0) * INFRA_ITEMS[k].cap;
  return n;
}
function energyBankCap(civ) { return ENERGY_RULES.bankBase + civ.stage * ENERGY_RULES.bankPerStage; }
function energyClassLabel(totalGen) {
  return totalGen >= 150 ? "Stellar" : totalGen >= 50 ? "Planetary" : "Subplanetary";
}
/* One planet's energy account under one civilization: sources
   and draws, read off the living world wherever it lives. */
function planetEnergy(planetId, civ) {
  const planet = findWorld(planetId);
  if (!planet || !civ) return { gen: 0, demand: 0, balance: 0, sources: {}, pop: 0 };
  const infra = ensureInfra(civ, planetId);
  const scene = sceneForPlanet(planetId);
  const trees = (scene && scene.trees) || [];
  const mature = trees.filter(t => t.stage >= 2).length;
  const fruit = trees.filter(t => t.kind && t.kind !== "tree").length;
  const sources = {
    // The star a world actually receives (v19): while the
    // Dyson sphere stands contested or monopolized, a world
    // whose civilization holds no share of it is beamed no
    // compensation, and its effective sol falls with the
    // captured percentage. Under the Accord, or before the
    // sphere, every world reads the full sol.
    solar: effectiveSol(planetId) * 0.6 * (0.4 + (planet.heat || 0)) + infra.solar * ENERGY_RULES.solarFieldGen,
    biomass: mature * 1.5 + fruit * 2,
    geothermal: planetWorldMult(planet.seedCount) * ENERGY_RULES.geoBasePerMult + infra.geo * ENERGY_RULES.geoPlantGen,
    fusion: infra.fusion * ENERGY_RULES.fusionPlantGen,
    orbital: (civ.stage >= 4 ? ENERGY_RULES.orbitalBase : 0) + infra.ring * ENERGY_RULES.ringGen,
    stellar: civ.stage >= 5 ? ENERGY_RULES.stellarBase : 0
  };
  // The energy ladder and the Chaos & Order choice scale every
  // source together (v19): each ladder tier adds an eighth
  // again, Govern runs a quarter hotter, Guide a shade leaner.
  // A civilization pre-ladder and unchosen reads exactly 1.
  const genMult = energyGenMult(civ);
  if (genMult !== 1) for (const k of Object.keys(sources)) sources[k] *= genMult;
  const gen = sources.solar + sources.biomass + sources.geothermal + sources.fusion + sources.orbital + sources.stellar;
  const isHome = planetId === civ.homePlanetId;
  const col = isHome ? null : civ.colonies.find(c => c.planetId === planetId);
  const pop = isHome ? civ.pop : (col ? col.pop : 0);
  const total = Math.max(1, totalPop(civ));
  let demand = pop / 100 * ENERGY_RULES.upkeepPer100 +
               (civ.production || 0) * (pop / total) * ENERGY_RULES.productionDraw;
  if (isHome) {
    demand += total * (civ.securityPct / 100) * ENERGY_RULES.securityDraw * (1 + civ.warTier * 0.5);
    const classes = civ.designs ? Object.keys(civ.designs.classes).filter(k => civ.designs.classes[k]).length : 0;
    demand += classes * ENERGY_RULES.fleetPerClass;
  }
  return { gen: Math.round(gen * 10) / 10, demand: Math.round(demand * 10) / 10,
           balance: Math.round((gen - demand) * 10) / 10, sources, pop };
}
/* The governor builds toward the need: best generation per
   capacity first (fusion, then solar fields, then geothermal,
   then the ring), at most two structures per revolution per
   civilization, never past a planet's capacity. */
function governorBuild(civ, accounts) {
  let builds = 0;
  const order = ["fusion", "solar", "geo", "ring"];
  for (const acc of accounts) {
    if (builds >= 2) break;
    const planet = findWorld(acc.planetId);
    const infra = ensureInfra(civ, acc.planetId);
    const cap = infraCapacity(planet, civ.stage);
    let gen = acc.gen, demand = acc.demand;
    while (builds < 2 && gen < demand * 1.15 && infraUsed(infra) < cap) {
      let built = false;
      for (const key of order) {
        const item = INFRA_ITEMS[key];
        if (item.minStage && civ.stage < item.minStage) continue;
        if (infraUsed(infra) + item.cap > cap) continue;
        infra[key]++; builds++; gen += item.gen; built = true;
        break;
      }
      if (!built) break;
    }
  }
  return builds;
}
/* Settle the energy ledger for one revolution. Order inside
   the settlement (per the brief): production and trade income
   are already counted by the caller; energy transfer runs
   next; compliance and fortitude read the result after. */
function settleEnergy(civ) {
  const planetIds = [civ.homePlanetId, ...civ.colonies.map(c => c.planetId)];
  const accounts = planetIds.map(pid => Object.assign({ planetId: pid }, planetEnergy(pid, civ)));
  // Energy trade: surplus flows to deficit colonies along the
  // routes the haulers fly (stage 4 and up, where routes live).
  const routeKeys = new Set(routesFor(civ).map(r => r.key));
  for (const acc of accounts) {
    if (acc.planetId === civ.homePlanetId) continue;
    const col = civ.colonies.find(c => c.planetId === acc.planetId);
    if (col) col.energyCovered = false;
    if (acc.balance >= 0 || civ.stage < 4) continue;
    for (const donor of accounts) {
      if (donor === acc || donor.balance <= 0) continue;
      if (!routeKeys.has(routeKey(donor.planetId, acc.planetId))) continue;
      const moved = Math.min(donor.balance, -acc.balance);
      donor.balance -= moved; acc.balance += moved; acc.transferred = (acc.transferred || 0) + moved;
      if (acc.balance >= -0.001) break;
    }
    if (col && acc.balance >= -0.001) col.energyCovered = true;
  }
  const gen = accounts.reduce((s, a) => s + a.gen, 0);
  const demand = accounts.reduce((s, a) => s + a.demand, 0);
  const balance = Math.round((gen - demand) * 10) / 10;
  civ.energyStored = Math.max(0, Math.min(energyBankCap(civ), (civ.energyStored || 0) + balance));
  const covered = civ.colonies.filter(c => c.energyCovered).length;
  const result = { gen: Math.round(gen * 10) / 10, demand: Math.round(demand * 10) / 10, balance,
                   deficit: balance < 0, score: clamp01(gen / Math.max(1, demand)),
                   complianceDelta: Math.min(6, covered * 3) + (balance < 0 ? -4 : 0),
                   accounts };
  governorBuild(civ, accounts);
  civ.lastEnergy = result;
  return result;
}
/* Conquest, secession, and reunion move the buildings with the
   world (addition: rogue and captive planets keep their infra). */
function transferInfra(fromCiv, toCiv, planetId) {
  if (!fromCiv || !toCiv || !fromCiv.infra || !fromCiv.infra[planetId]) return false;
  ensureInfra(toCiv, planetId);
  toCiv.infra[planetId] = fromCiv.infra[planetId];
  delete fromCiv.infra[planetId];
  return true;
}
function energyLineHTML(civ) {
  const e = civ.lastEnergy;
  if (!e) return "";
  const parts = civ.infra ? Object.keys(civ.infra).map(pid => {
    const p = findWorld(pid);
    return worldName(pid) + " " + infraUsed(civ.infra[pid]) + "/" + infraCapacity(p, civ.stage);
  }).join(", ") : "";
  return "<div class='ms'>Energy: generation " + Math.round(e.gen) + " - demand " + Math.round(e.demand) +
    " - balance " + (e.balance >= 0 ? "+" : "") + Math.round(e.balance) + " - stored " + Math.round(civ.energyStored || 0) +
    " - class: <b>" + energyClassLabel(e.gen) + "</b></div>" +
    (parts ? "<div class='ms'>Infrastructure (used/capacity): " + parts + "</div>" : "") +
    (civ.energyStalled ? "<div class='ms'>The launch program waits: stored energy is below the " + ENERGY_RULES.launchThreshold + " the First Orbit attempts need.</div>" : "");
}

function freshCiv(id, planetId, identity, genomeRef, foundedRev) {
  return { id, homePlanetId: planetId, name: identity.name, bannerColor: identity.bannerColor,
           traits: identity.traits.slice(), seed: identity.seed,
           genomeRef: genomeRef ? { hue: genomeRef.hue, size: genomeRef.size, diet: genomeRef.diet } : null,
           foundedRev, stage: 1, extinct: false, absorbed: false, rogue: false, parentCivId: null,
           pop: 0, workingPct: 62, securityPct: 0, compliance: 70,
           fortitude: 50, resources: 0.5, production: 0, tradeIncome: 0,
           tension: 0, threat: 0, recentDamage: 0,
           stageRevs: 0, stableRevs: 0, settleCount: 0, lastTotal: 0, lastTrend: 0, lastGrowth: 0, negGrowthRevs: 0,
           colonies: [], foreign: [], routePaid: {},
           designs: null, refitQueue: [],
           warTier: 0, securityHighRevs: 0, warTierRevs: 0,
           attempts: 0, launchAttempts: 0, launchT: 0, shipT: 0,
           scouted: [], drakeComplete: false, contactDone: false,
           // Energy + infrastructure (v16): a founding stockpile,
           // a per-civ bank, the last settlement's accounts, and
           // built infrastructure keyed by planet.
           energyStored: ENERGY_RULES.foundingGrant, lastEnergy: null, energyStalled: false,
           infra: {},
           // Badges + features (v17): the badge record (id to the
           // revolution it was earned), the history the badges
           // read, and the laser's per-planet heat state.
           badges: {}, peakPop: 0, fellToAshes: false, diplomacyWins: 0,
           coloniesLifetime: 0, firstAttemptOutcome: null, stormPending: false,
           laserTier: 1, laserHoldRevs: 0, lasers: {}, lastContactSettle: -99,
           // Tech Levels + Cov'Tech Bank (v18): inherited from the
           // species line at a real founding; a bare record starts
           // empty. techBaseline is the Tech Score the civ was
           // founded with: design and production factors read the
           // growth ABOVE it, so the mandatory questline is priced
           // into the base numbers and only later gains compound.
           tech: freshTech(), techBaseline: 0, techBlock: null,
           // The Dyson Accord, Chaos & Order, and the rogue
           // lifecycle (v19): the energy technology ladder and
           // its sustained-surplus clock; the permanent Govern or
           // Guide choice and the war record it is read from (and
           // that reads it back); and the breakaway state a
           // seceded world lives in until it steadies, joins, is
           // retaken, or goes quiet.
           energyTier: 0, surplusRevs: 0,
           order: null, orderReason: "", orderTrigger: "",
           warsWon: 0, warsLost: 0, warCasualties: 0,
           breakaway: false, sovereign: false, stableRevs: 0, joinedCivId: null };
}
function civForHome(planetId) { return civs.find(c => !c.extinct && c.homePlanetId === planetId) || null; }
function civForPlanet(planetId) {
  const home = civForHome(planetId);
  if (home) return home;
  return civs.find(c => !c.extinct && c.colonies.some(col => col.planetId === planetId)) || null;
}
function totalPop(civ) { return Math.round(civ.pop + civ.colonies.reduce((s, c) => s + c.pop, 0)); }
function securityPop(civ) { return totalPop(civ) * (civ.workingPct / 100) * (civ.securityPct / 100); }
/* The founding itself. Only one civilization per species-home;
   colonies extend it, and a later dawn on the same world, after
   an extinction, founds a new one under a new seed. */
function foundCivilization(planetId) {
  if (civForHome(planetId)) return null;
  const scene = sceneForPlanet(planetId);
  const st = scene.sentience;
  if (!st || !st.dawned) return null;
  const first = scene.creatures.find(c => c.kind === "sentient");
  const genomeRef = first ? first.genome : null;
  const identity = generateCivIdentity(planetId, genomeRef, scene);
  const planet = findWorld(planetId);
  const civ = freshCiv("civ" + (++civSeq), planetId, identity, genomeRef, currentRev(planetId));
  // The species' tech line is inherited whole (v18): level,
  // badges, and the Cov'Tech Bank cross into the civ record,
  // and the score it was founded with becomes the baseline the
  // design and production factors measure growth against.
  civ.tech = JSON.parse(JSON.stringify(techOf(st)));
  civ.techBaseline = techScoreOf(civ.tech);
  if (civ.tech.autoManage === null || civ.tech.autoManage === undefined)
    civ.tech.autoManage = storyMode ? false : true;
  civ.pop = Math.max(600, sentientCount(scene.creatures) * 120);
  civ.lastTotal = civ.pop;
  // A founding on a ruined world clears the ruins (v19): the
  // new civilization is the world's second story, not its echo.
  if (planet && planet.ruined) { planet.ruined = false; persistPlanets(); }
  civs.push(civ);
  life.civsFounded++;
  drakeEvent(identity.name + " is founded on " + (planet ? planet.name : "a world") + ". A civilization takes its place in the equation.", true);
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  renderDrakePanel();
  return civ;
}
/* The revolution hook, driven from stepOrbits: the gate counts
   here, and every living civilization whose home this is
   settles its year here. */
function onPlanetRevolution(planet) {
  if (!planet) return;
  const scene = sceneForPlanet(planet.id);
  const st = scene && scene.sentience;
  if (st) {
    // The gate counts only revolutions the species ends ALIVE:
    // a dawn whose sentients have died out from under the flag
    // (a comet through a stored scene can do it) restarts the
    // clock, exactly as a death in the living sim does.
    const alive = st.dawned && scene.creatures && scene.creatures.some(c => c.kind === "sentient");
    if (alive && !civForHome(planet.id)) {
      st.dawnRevsAlive = (st.dawnRevsAlive || 0) + 1;
      // The tech phase (v18): the first revolution a dawned
      // species ends alive makes it Curious, opens the Workshop,
      // and starts the Mecha Discovery questline.
      const tech = techOf(st);
      if (st.dawnRevsAlive >= 1 && tech.level < 1) advanceTechLevel(planet.id, 1);
      // Founding takes both clocks now (v18): three revolutions
      // endured AND power banked in the Cov'Tech Bank.
      if (st.dawnRevsAlive >= DRAKE_RULES.gateRevs && techStepBanked(tech, "power")) foundCivilization(planet.id);
    } else if (!alive) st.dawnRevsAlive = 0;
  }
  for (const civ of [...civs]) {
    if (!civ.extinct && civ.homePlanetId === planet.id) settleCivRevolution(civ);
  }
  renderDrakePanel();
}

/* ----- Resources and habitability, read off living worlds ----- */
/* Pure-ish: what a world can feed a civilization, 0..1. Where a
   macro scene exists its pools and trees speak; where none has
   been built yet, the planet record answers for it. */
function planetResources(planetId) {
  const p = findWorld(planetId);
  if (!p) return 0;
  const scene = sceneForPlanet(planetId);
  let waterScore, foodScore;
  if (scene && ((scene.bodies && scene.bodies.length) || (scene.trees && scene.trees.length))) {
    const ws = nicheWorldState(scene.bodies, scene.trees, scene.creatures);
    waterScore = clamp01(p.water * 0.5 + Math.min(1, ws.freshPools / 3) * 0.5);
    const fruitPlants = (scene.trees || []).filter(t => t.kind && t.kind !== "tree").length;
    foodScore = clamp01(Math.min(1, ws.matureTrees / 6) * 0.7 + Math.min(1, fruitPlants / 4) * 0.3);
  } else {
    waterScore = clamp01(p.water);
    foodScore = clamp01(p.atmosphere * 0.6 + p.water * 0.4);
  }
  const sizeScore = clamp01(0.35 + (planetWorldMult(p.seedCount || 3) - 0.7) / 2.3 * 0.65);
  let score = 0.35 * waterScore + 0.30 * foodScore + 0.20 * clamp01(p.atmosphere) + 0.15 * sizeScore;
  // Land use (v16): paved surface is not forage. Each full
  // quarter of the planet's capacity built on the surface
  // trims the resources score by 0.05, to a floor of 0.2 off.
  const civ = civForPlanet(planetId);
  if (civ && civ.infra && civ.infra[planetId]) {
    const cap = infraCapacity(p, civ.stage);
    if (cap > 0) {
      const fill = infraSurfaceUsed(civ.infra[planetId]) / cap;
      score -= Math.min(0.2, 0.05 * (fill / 0.25));
    }
  }
  return clamp01(score);
}
function civResources(civ) {
  const parts = [planetResources(civ.homePlanetId)];
  for (const col of civ.colonies) parts.push(planetResources(col.planetId));
  let r = parts.reduce((a, b) => a + b, 0) / parts.length;
  if (civ.traits.includes("Growers")) r = clamp01(r + 0.08);
  return r;
}
/* Pure-ish: how kindly a world would receive a colony, 0..1:
   water in a sane band, air enough to breathe, heat and ice
   held back, and a bonus where life already stands. */
function habitability(planetId) {
  const p = findWorld(planetId);
  if (!p) return 0;
  let score = 0;
  score += p.water >= 0.15 && p.water <= 0.85 ? 0.30 : (p.water > 0.05 ? 0.12 : 0);
  score += p.atmosphere >= 0.25 ? 0.25 * clamp01((p.atmosphere - 0.25) / 0.5 + 0.4) : 0.05;
  score += p.heat <= 0.6 ? 0.20 : 0.05;
  score += p.ice <= 0.6 ? 0.10 : 0.02;
  const scene = sceneForPlanet(planetId);
  if (scene && ((scene.creatures && scene.creatures.length) || (scene.trees && scene.trees.length))) score += 0.15;
  return clamp01(score);
}

/* ----- Trade routes ----- */
function routeKey(a, b) { return [a, b].sort().join("~"); }
function routeDistance(aId, bId) {
  const a = findWorld(aId), b = findWorld(bId);
  if (!a || !b) return 999;
  ensureOrbit(a, 0); ensureOrbit(b, 0);
  return Math.abs(a.orbit.a - b.orbit.a);
}
/* A route's worth per revolution: the habitability of both ends
   over the distance between their orbits. Near routes are rich;
   far routes run thin. That thinness is what starves a far
   colony's loyalty. */
function routeValue(civ, aId, bId) {
  const hab = (habitability(aId) + habitability(bId)) / 2;
  const dist = routeDistance(aId, bId);
  let v = 40 * (0.35 + hab) * (90 / (90 + dist));
  if (civ.traits.includes("Brokers")) v *= 1.15;
  return Math.round(v * 10) / 10;
}
function routesFor(civ) {
  const out = [];
  if (!civ || civ.stage < 4) return out;
  const nodes = [civ.homePlanetId, ...civ.colonies.map(c => c.planetId)];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    out.push({ key: routeKey(nodes[i], nodes[j]), a: nodes[i], b: nodes[j],
               value: routeValue(civ, nodes[i], nodes[j]), partnerKey: civ.id, foreign: false });
  }
  for (const f of civ.foreign || []) {
    out.push({ key: "x:" + routeKey(civ.homePlanetId, f.planetId) + ":" + f.civId, a: civ.homePlanetId, b: f.planetId,
               value: routeValue(civ, civ.homePlanetId, f.planetId), partnerKey: f.civId, foreign: true });
  }
  return out;
}
/* A colony's share of its civilization's trade: the worth of
   its own supply line home, against every route the civ runs. */
function colonyTradeShare(civ, colony) {
  const routes = routesFor(civ);
  const total = routes.reduce((s, r) => s + r.value, 0);
  if (total <= 0) return 0;
  const mine = routes.find(r => r.key === routeKey(civ.homePlanetId, colony.planetId));
  return mine ? mine.value / total : 0;
}

/* ----- The economy: one settlement per revolution ----- */
/* The heart of the endgame. Each revolution the civilization
   settles its year: production from its producers, trade from
   the routes its haulers actually flew, compliance drifting
   with abundance and fear, fortitude weighed from resources,
   compliance, trend, security adequacy, and trade diversity,
   and growth rolled against fortitude and compliance. Under
   compliance 25 the workforce itself decays, and the panel
   names the road that follows: the path to extinction. The
   GOVERNOR then moves security toward the threat, on its own;
   there are no allocation buttons, by the one-focus rule. The
   player's hands are the world, the trade, and the sky. */
function settleCivRevolution(civ) {
  if (!civ || civ.extinct) return null;
  if (!findWorld(civ.homePlanetId)) return null;
  civ.settleCount++;
  civ.resources = civResources(civ);
  const producers = totalPop(civ) * (civ.workingPct / 100) * (1 - civ.securityPct / 100);
  civ.production = Math.round(producers * civ.resources * (0.7 + civ.stage * 0.15));
  // A grown Cov'Tech Bank makes everything a little easier to
  // build (v18): production reads the Tech Score above the
  // founding baseline, up to a quarter again.
  civ.production = Math.round(civ.production * techProductionFactor(civ));
  const routes = routesFor(civ);
  let income = 0, anyPaid = false;
  for (const r of routes) {
    if ((civ.routePaid[r.key] || 0) >= civ.settleCount) { income += r.value; anyPaid = true; }
  }
  // A rogue child raids the routes it was born on.
  if (civs.some(c => c.rogue && !c.extinct && c.parentCivId === civ.id)) income = Math.round(income * 0.8);
  // A Guide civilization trades richer (v19): its routes pay a
  // fifth again. Govern and the unchosen trade at par.
  civ.tradeIncome = Math.round(income * orderTradeMult(civ));
  // Energy settles after income and before compliance and
  // fortitude (v16): a deficit revolution produces at 60
  // percent, and the bank absorbs the balance either way.
  const energy = settleEnergy(civ);
  if (energy.deficit) civ.production = Math.round(civ.production * 0.6);
  // The energy ladder's clock (v19): a surplus revolution is
  // one where generation covered demand; sustained surplus,
  // read with the Drake stage, earns the next technology.
  if (energy.balance > 0) civ.surplusRevs = (civ.surplusRevs || 0) + 1;
  else civ.surplusRevs = 0;
  checkEnergyTier(civ);
  // The Dyson Accord settles with the year (v19): a cooperating
  // civilization contributes production and stored energy to
  // the sphere, and a contested sphere invites its wars.
  settleDyson(civ);
  if (dyson.contested) maybeSwarmWar(civ);
  const pop0 = totalPop(civ);
  const perCapita = pop0 > 0 ? (civ.production + civ.tradeIncome * 10) / pop0 : 0;
  let drift = perCapita > 1.2 ? 3 : perCapita > 0.6 ? 1 : -3;
  if (civ.securityPct > 10) drift -= (civ.securityPct - 10) * 0.35;
  drift -= Math.min(10, civ.recentDamage * 0.5);
  if (civ.tradeIncome > 0) drift += 1.5;
  civ.compliance = drakeClamp100(civ.compliance + drift + energy.complianceDelta);
  // Chaos & Order reads compliance (v19): Govern grinds it
  // down, a hard cap and a steady small tax every settlement;
  // Guide rests it upward toward its higher ceiling.
  if (civ.order === "govern") civ.compliance = Math.min(ORDER_RULES.governCompCap, civ.compliance + ORDER_RULES.governCompDrift);
  else if (civ.order === "guide") civ.compliance = drakeClamp100(civ.compliance + ORDER_RULES.guideCompRest);
  const trend = civ.lastTotal > 0 ? (pop0 - civ.lastTotal) / civ.lastTotal : 0;
  const threatLevel = clamp01(Math.max(civ.tension / 100, civ.recentDamage / 12));
  const secAdequacy = threatLevel <= 0.02 ? 0.7 : clamp01((civ.securityPct / 100) / Math.max(0.08, threatLevel));
  const diversity = clamp01(new Set(routes.map(r => r.partnerKey)).size / 3);
  // Fortitude rebalanced (v16): energy balance joins the
  // weights at 0.15; resources trim to 0.25, trend to 0.15,
  // diversity to 0.05. A deficit revolution also pays 5 off
  // the top, on top of its weak energy term.
  let fort = 100 * (0.25 * civ.resources + 0.25 * (civ.compliance / 100) +
                    0.15 * clamp01(0.5 + trend * 4) + 0.15 * secAdequacy + 0.05 * diversity +
                    0.15 * energy.score);
  if (energy.deficit) fort -= 5;
  if (civ.traits.includes("Endurers")) fort += 8;
  civ.fortitude = drakeClamp100(Math.round(fort));
  // Chaos & Order reads fortitude (v19): Govern's is volatile,
  // a seeded swing of up to eight points either way on top of
  // the weighed value; Guide's is stronger and steadier, a
  // flat bonus with barely a tremor. The rolls run through
  // drakeRng, so fate stays testable.
  if (civ.order) civ.fortitude = drakeClamp100(civ.fortitude + orderFortitudeAdjust(civ));
  let growth = (civ.fortitude - 45) * 0.06 + (civ.compliance - 50) * 0.03;
  if (civ.compliance < 25) { civ.workingPct = Math.max(15, civ.workingPct - 3); growth -= 3; }
  growth = Math.max(-6, Math.min(5, growth));
  civ.lastGrowth = growth;
  civ.pop = Math.max(0, Math.round(civ.pop * (1 + growth / 100)));
  for (const col of civ.colonies) col.pop = Math.max(0, Math.round(col.pop * (1 + growth / 100)));
  civ.lastTrend = pop0 > 0 ? (totalPop(civ) - pop0) / pop0 : 0;
  civ.negGrowthRevs = growth < 0 ? (civ.negGrowthRevs || 0) + 1 : 0;
  // A young colony on a world too poor to feed it starves out
  // inside its first revolution.
  for (const col of [...civ.colonies]) {
    if (civ.settleCount - col.foundedSettle <= 1 && planetResources(col.planetId) < DRAKE_RULES.starveLine) {
      col.pop = Math.floor(col.pop * 0.4);
      if (col.pop < 10) {
        civ.colonies = civ.colonies.filter(c => c !== col);
        // Starving out is the third way a first attempt fails
        // (Scientific Revelation, v17).
        if (col.firstAttempt) noteAttemptFailed(civ);
        drakeEvent("The colony on " + worldName(col.planetId) + " starved out. The world could not feed them.", true);
      }
    }
  }
  // A first-attempt colony that lives through its first full
  // settlement resolves the first attempt as a success (v17):
  // Scientific Revelation can no longer be earned after it.
  for (const col of civ.colonies) {
    if (col.firstAttempt && civ.settleCount - col.foundedSettle >= 1) {
      col.firstAttempt = false;
      if (civ.firstAttemptOutcome == null) civ.firstAttemptOutcome = "success";
    }
  }
  checkWeapons(civ);
  applyRefits(civ);
  // The governor: threat is tension and fresh damage, decaying.
  // Chaos & Order sets the governor's ceiling (v19): Govern
  // drafts deep toward the threat, Guide will not draft past
  // fifteen percent of its people no matter the sky, and the
  // unchosen keep the old forty-five.
  civ.threat = threatLevel;
  const draftCap = civ.order === "govern" ? ORDER_RULES.governDraftCap : civ.order === "guide" ? ORDER_RULES.guideDraftCap : 45;
  const targetSec = Math.min(draftCap, Math.round(threatLevel * (civ.order === "govern" ? ORDER_RULES.governDraftCap : 45)));
  const floorSec = Math.max(5, targetSec);
  if (civ.securityPct < targetSec) civ.securityPct = Math.min(targetSec, civ.securityPct + 6);
  else if (civ.securityPct > floorSec) civ.securityPct = Math.max(floorSec, civ.securityPct - 3);
  if (civ.compliance >= 25 && civ.workingPct < 62) civ.workingPct = Math.min(62, civ.workingPct + 3);
  civ.tension = Math.max(0, civ.tension - 4);
  civ.recentDamage = Math.max(0, civ.recentDamage - 3);
  progressStage(civ, growth, anyPaid);
  for (const col of [...civ.colonies]) maybeGoRogue(civ, col);
  if (civ.rogue) maybeRejoin(civ);
  maybeLaunchConquest(civ);
  // A chosen civilization whose worlds have all lost heart
  // may reform (v19): the second of only two doors out of a
  // Chaos & Order status, and it is a chance, never a promise.
  checkOrderReform(civ);
  if (totalPop(civ) <= 0) { civExtinction(civ); return civ; }
  // Badges settle last (v17): a badge earned this revolution is
  // earned by a civilization that demonstrably survived it.
  checkCivBadges(civ);
  // The tech bank settles with the year (v18): a civ set to
  // auto-manage works its own bank here, one step or upgrade.
  autoManageTech(civ);
  // A breakaway's own year closes the rogue lifecycle (v19):
  // steadied, joined, or decayed, read after everything else
  // in its settlement has landed.
  if (civ.breakaway && !civ.extinct) stepBreakaway(civ);
  civ.lastTotal = totalPop(civ);
  life.revolutionsSurvived++;
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  return civ;
}
/* Extinction, by spiral or by conquest: the worlds fall silent,
   and the home world's sentience state returns to Extinct, so
   the dawn can come again there under the v13 rules. */
function civExtinction(civ, cause) {
  if (!civ || civ.extinct) return;
  civ.extinct = true; civ.pop = 0; civ.colonies = [];
  drakeEvent(civ.name + (cause === "conquest" ? " is destroyed by conquest. Its banner comes down." : " has gone extinct. Its worlds fall silent, and the equation forgets its name."), true);
  const scene = sceneForPlanet(civ.homePlanetId);
  if (scene && scene.sentience && scene.sentience.dawned) {
    scene.sentience.dawned = false;
    scene.sentience.extinct = true;
    scene.sentience.dawnRevsAlive = 0;
    for (let i = scene.creatures.length - 1; i >= 0; i--) {
      if (scene.creatures[i].kind === "sentient") scene.creatures.splice(i, 1);
    }
  }
  persistCivs();
  renderDrakePanel();
}

/* ----- Stages of the equation ----- */
function advanceStage(civ, n) {
  if (!civ || civ.stage >= n) return false;
  civ.stage = n; civ.stageRevs = 0; civ.stableRevs = 0;
  // Every class already flying queues a refit at the new stage,
  // completing over the next revolution.
  if (civ.designs) for (const cls of Object.keys(civ.designs.classes)) {
    if (civ.designs.classes[cls] && !civ.refitQueue.includes(cls)) civ.refitQueue.push(cls);
  }
  // An active Orbital Shipyard does not wait for the revolution:
  // its refits complete on the spot (v17).
  if (civ.designs && shipyardActive(civ)) applyRefits(civ);
  if (n === 2) {
    life.flag_first_signals = 1; unlock("first-signals");
    awardBadge(civ, "skybound");
    drakeEvent(civ.name + " completes First Signals. Their voices carry between worlds now.", true);
  }
  if (n === 3) {
    if (!civ.designs) generateDesigns(civ);
    advanceTechLevel(civ.homePlanetId, 5);   // Hullwright (v18)
    drakeEvent(civ.name + " breaks orbit. Colonization, and the dangers of open space, begin.", true);
  }
  if (n === 4) {
    rollClassDesign(civ, "hauler");
    advanceTechLevel(civ.homePlanetId, 6);   // Webwright (v18)
    drakeEvent(civ.name + " weaves the first strands of a Trade Web.", true);
  }
  if (n === 5) {
    life.flag_trade_web = 1; unlock("trade-web");
    advanceTechLevel(civ.homePlanetId, 7);   // Starwright (v18)
    drakeEvent(civ.name + " begins The Long Watch.", true);
  }
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
function progressStage(civ, growth, anyRoutePaid) {
  civ.stageRevs++;
  if (civ.stage === 1) {
    if (growth >= 0) civ.stableRevs++; else civ.stableRevs = 0;
    if (civ.stableRevs >= DRAKE_RULES.signalsRevs) advanceStage(civ, 2);
  } else if (civ.stage === 4) {
    if (anyRoutePaid) advanceStage(civ, 5);
  } else if (civ.stage === 5 && !civ.drakeComplete) {
    if (civ.stageRevs >= DRAKE_RULES.longWatchRevs) {
      civ.drakeComplete = true;
      life.flag_long_watch = 1; unlock("the-long-watch");
      drakeEvent(civ.name + " completes The Long Watch. The equation balances. For now.", true);
      if (typeof syncProgress === "function") syncProgress();
      if (storyMode && story.phase === 9 && typeof evalDrakeGoal === "function") evalDrakeGoal(0);
    }
  }
}
/* One launch attempt at First Orbit. The wrecks come first;
   every failure teaches, and the chance climbs until one
   vessel holds the sky. */
function attemptLaunch(civ, roll) {
  if (!civ || civ.extinct || civ.stage !== 2) return null;
  // The energy gate (v16): attempts only tick while the bank
  // holds the threshold, and every attempt draws its cost.
  if ((civ.energyStored || 0) < ENERGY_RULES.launchThreshold) { civ.energyStalled = true; return "waiting"; }
  civ.energyStalled = false;
  civ.energyStored -= ENERGY_RULES.launchCost;
  civ.launchAttempts++;
  const r = roll === undefined ? drakeRng() : roll;
  const chance = DRAKE_RULES.launchBase + civ.launchAttempts * DRAKE_RULES.launchPerAttempt;
  if (r < chance) {
    drakeEvent(civ.name + " puts its first vessel into orbit, and it stays there.", true);
    advanceStage(civ, 3);
    return "success";
  }
  drakeEvent("A launch of " + civ.name + " fails. The sky is not given; it is taken, one wreck at a time.", false);
  persistCivs();
  return "failure";
}

/* ----- Weapons of War ----- */
/* A civilization that holds a quarter of its workers under arms
   across two revolution settlements learns war, and keeps
   learning while the force stands: Militia, Orbital Fleets,
   Interplanetary Strike, Starforge Arms. With fleets come the
   means to conquer as well as colonize. */
function checkWeapons(civ) {
  if (civ.securityPct >= DRAKE_RULES.securityUnlock) civ.securityHighRevs++;
  else civ.securityHighRevs = 0;
  checkLaserFocus(civ);
  if (civ.warTier === 0 && civ.securityHighRevs >= 2) {
    civ.warTier = 1; civ.warTierRevs = 0;
    rollClassDesign(civ, "warship");
    drakeEvent(civ.name + " unlocks Weapons of War: Militia. Its people learn to aim at the sky.", true);
  } else if (civ.warTier >= 1 && civ.warTier < 4) {
    if (civ.securityPct >= DRAKE_RULES.securityHold) {
      civ.warTierRevs++;
      if (civ.warTierRevs >= 2) {
        civ.warTier++; civ.warTierRevs = 0;
        rollClassDesign(civ, "warship");
        drakeEvent(civ.name + " advances its Weapons of War: " + WAR_TIERS[civ.warTier] + ".", true);
      }
    } else civ.warTierRevs = 0;
  }
}
/* ----- Vehicle designs: a language per civilization ----- */
/* At the moment colonization unlocks, a civilization's design
   language is set for good: a hull style, a drive, a silhouette,
   all from its seed. Each class of vehicle is then designed as
   it unlocks (scout and colony ship at Colonization, the trade
   hauler at the Trade Web, the warship at Weapons of War), with
   durability and speed scaled to the Drake stage the
   civilization stood at when the class was born. On every stage
   gained, the existing classes queue a refit that completes
   over one revolution at the new stage's numbers. */
const HULL_STYLES = ["Needle", "Bulwark", "Crescent", "Spindle", "Ark", "Lattice"];
const ENGINE_KINDS = ["Ion", "Solar Sail", "Chemical", "Torch", "Weave"];
const CLASS_BASE_SPEED = { scout: 1.6, colony: 1.0, hauler: 1.2, warship: 1.4 };
const CLASS_TITLES = {
  scout: ["Pathfinder", "Far-Eye", "First Step", "Lookout"],
  colony: ["Ark", "Seedship", "Long Cradle", "New Hearth"],
  hauler: ["Burden", "Good Road", "Fair Weight", "Long Haul"],
  warship: ["Aegis", "Long Spear", "Watchfire", "Iron Oath"]
};
function generateDesignLanguage(civ) {
  const rng = drakeSeededRng("design:" + civ.seed);
  return { hullStyle: HULL_STYLES[Math.floor(rng() * HULL_STYLES.length)],
           engine: ENGINE_KINDS[Math.floor(rng() * ENGINE_KINDS.length)],
           finSweep: Math.round(rng() * 40 - 20),
           hullLen: Math.round(18 + rng() * 22), hullWid: Math.round(6 + rng() * 8) };
}
function rollClassDesign(civ, cls) {
  if (!civ.designs) civ.designs = { language: generateDesignLanguage(civ), classes: {} };
  const rng = drakeSeededRng("class:" + civ.seed + ":" + cls + ":" + civ.stage);
  const titles = CLASS_TITLES[cls] || ["Vessel"];
  const design = { cls,
    name: titles[Math.floor(rng() * titles.length)] + " " + civ.designs.language.hullStyle,
    durability: 25 + civ.stage * 16 + Math.floor(rng() * 11),
    speed: +(CLASS_BASE_SPEED[cls] * (0.8 + civ.stage * 0.08)).toFixed(3),
    stage: civ.stage };
  // A grown Cov'Tech Bank designs better ships (v18): the Tech
  // Score above the founding baseline feeds durability and
  // speed, capped, because the mandatory questline is already
  // priced into the base numbers above.
  const techExcess = Math.max(0, techScoreOf(civ.tech) - (civ.techBaseline || 0));
  if (techExcess > 0) {
    design.durability = Math.round(design.durability * (1 + Math.min(0.6, techExcess / 600)));
    design.speed = +(design.speed * (1 + Math.min(0.3, techExcess / 1200))).toFixed(3);
    design.techScore = techExcess;
  }
  // An active Orbital Shipyard builds stronger hulls (v17):
  // classes designed while one flies over a managed world gain
  // a quarter again their durability.
  if (shipyardActive(civ)) {
    design.durability = Math.round(design.durability * FEATURE_RULES.shipyardDurabilityBonus);
    design.shipyard = true;
  }
  civ.designs.classes[cls] = design;
  return design;
}
function generateDesigns(civ) {
  civ.designs = { language: generateDesignLanguage(civ), classes: {} };
  rollClassDesign(civ, "scout");
  rollClassDesign(civ, "colony");
  return civ.designs;
}
function applyRefits(civ) {
  if (!civ.refitQueue || !civ.refitQueue.length || !civ.designs) return;
  for (const cls of civ.refitQueue) {
    const d = rollClassDesign(civ, cls);
    drakeEvent("The " + cls + " fleet of " + civ.name + " is refit to " + d.name + ".", false);
  }
  civ.refitQueue = [];
  persistCivs();
}

/* ----- Ships: real entities on real routes ----- */
function shipPos(ship) {
  // Possession (v22): a possessed ship is where the player put
  // it; the route resumes from the manual position on release.
  if (ship && ship.manualPos) return ship.manualPos;
  if (ship.mission === "patrol") {
    const p = findWorld(ship.planetId || ship.fromId);
    if (!p) return { ux: 0, uy: 0, x: W / 2, y: H / 2 };
    const c = planetOrbitPos(p, W, H, false);
    const ux = c.ux + Math.cos(ship.patrolA || 0) * 26, uy = c.uy + Math.sin(ship.patrolA || 0) * 26;
    const sp = unitsToStage(ux, uy);
    return { ux, uy, x: sp.x, y: sp.y };
  }
  const a = findWorld(ship.fromId), b = findWorld(ship.toId);
  if (!a || !b) return { ux: 0, uy: 0, x: W / 2, y: H / 2 };
  const pa = planetOrbitPos(a, W, H, false), pb = planetOrbitPos(b, W, H, false);
  const t = Math.max(0, Math.min(1, ship.t));
  let ux = pa.ux + (pb.ux - pa.ux) * t, uy = pa.uy + (pb.uy - pa.uy) * t;
  const dx = pb.ux - pa.ux, dy = pb.uy - pa.uy;
  const dist = Math.hypot(dx, dy) || 1;
  const lift = Math.sin(t * Math.PI) * dist * 0.16;
  ux += (-dy / dist) * lift; uy += (dx / dist) * lift;
  const sp = unitsToStage(ux, uy);
  return { ux, uy, x: sp.x, y: sp.y };
}
function makeShip(civ, cls, fromId, toId, mission) {
  if (!civ || civ.extinct) return null;
  const d = civ.designs && civ.designs.classes[cls];
  // Battle wear (v21): a design that has fought carries its
  // damage home; new hulls of that class launch worn until
  // the wear is repaired away by refits over time (wear
  // itself never blocks a launch, it only thins the hull).
  const effDur = d ? Math.max(5, Math.round(d.durability * (1 - (d.wear || 0)))) : 30;
  const ship = { id: "ship" + (++shipSeq), civId: civ.id, cls, fromId, toId, t: 0,
    speed: d ? d.speed : 1, durability: effDur, durabilityNow: effDur,
    mission: mission || cls, routeKey: mission === "trade" ? routeKey(fromId, toId) : null,
    planetId: null, patrolA: 0, ux: 0, uy: 0 };
  const pos = shipPos(ship);
  ship.ux = pos.ux; ship.uy = pos.uy;
  ships.push(ship);
  persistDrake();
  return ship;
}
function removeShip(ship) { ships = ships.filter(s => s !== ship); }
function destroyShip(ship, why) {
  if (!ships.includes(ship)) return false;
  removeShip(ship);
  life.shipsLost++;
  const civ = civs.find(c => c.id === ship.civId);
  if (civ && (ship.mission === "colony" || ship.mission === "scout")) civ.attempts++;
  // A colony ship lost in the dark is a failed first attempt,
  // if it was the first (Scientific Revelation, v17).
  if (civ && ship.mission === "colony") noteAttemptFailed(civ);
  drakeEvent("A " + ship.cls + " ship of " + (civ ? civ.name : "a lost fleet") + " is lost: " + why + ".", false);
  persistDrake();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
function stepShips(dt) {
  const ts = parseFloat(ui.timescale.value) || 1;
  const step = dt * ts;
  for (const ship of [...ships]) {
    if (!ships.includes(ship)) continue;
    // Possession (v22): the player flies this ship; its route
    // clock pauses while held and resumes on release.
    if (isPossessed(ship)) continue;
    const civ = civs.find(c => c.id === ship.civId);
    if (ship.mission === "patrol") {
      ship.patrolA = (ship.patrolA || 0) + step * 0.01 * ship.speed;
      const pos = shipPos(ship); ship.ux = pos.ux; ship.uy = pos.uy;
      continue;
    }
    ship.t += step * 0.0011 * ship.speed;
    const pos = shipPos(ship); ship.ux = pos.ux; ship.uy = pos.uy;
    // An anomaly in the path chews on any ship whose civilization
    // has not yet learned to bend around them (Trade Web, stage 4).
    if (civ && civ.stage < 4) {
      let died = false;
      for (const an of anomalies) {
        if (an.integrity > 0 && Math.hypot(ship.ux - an.ux, ship.uy - an.uy) <= an.r) {
          ship.durabilityNow -= an.strength * step * 0.10;
          if (ship.durabilityNow <= 0) { destroyShip(ship, "an anomaly tore it apart"); died = true; }
          break;
        }
      }
      if (died) continue;
    }
    if (ship.t >= 1) arriveShip(ship);
  }
}
function arriveShip(ship) {
  const civ = civs.find(c => c.id === ship.civId);
  if (ship.mission === "trade") {
    if (civ) { civ.routePaid[ship.routeKey] = civ.settleCount + 1; persistCivs(); }
    const f = ship.fromId; ship.fromId = ship.toId; ship.toId = f; ship.t = 0;
    const pos = shipPos(ship); ship.ux = pos.ux; ship.uy = pos.uy;
    persistDrake();
    return "trade";
  }
  if (ship.mission === "signal") {
    // A xenolinguistics signal ship (v17): it was heard, or it
    // was not; the resolution already happened at the sending.
    // The hull simply goes home and is struck from the board.
    removeShip(ship);
    persistDrake();
    return "signal";
  }
  if (ship.mission === "scout") {
    removeShip(ship);
    if (civ && !civ.scouted.includes(ship.toId)) {
      civ.scouted.push(ship.toId);
      drakeEvent(civ.name + " has scouted " + worldName(ship.toId) + ". Its skies and shores are charted.", false);
      persistCivs();
    }
    persistDrake();
    return "scouted";
  }
  if (ship.mission === "colony") return resolveColonyArrival(ship);
  if (ship.mission === "conquest") {
    const targetId = ship.toId;
    removeShip(ship);
    persistDrake();
    if (civ) {
      // The Battle Spectacle (v21): the arrival stages the
      // fight when the presentation is armed; the resolution
      // lands when the battle does. Unarmed, it resolves at
      // once, exactly as it always has.
      if (stageBattleFor("conquest", civ, targetId, null, undefined)) return "staged";
      return resolveConquest(civ, targetId);
    }
    return null;
  }
  removeShip(ship);
  return null;
}

/* ----- Colonization and first contact ----- */
/* The civilization chooses its own targets: the most habitable
   world it does not already hold, with another civilization's
   world discounted for the trouble it promises. The player's
   work is upstream: paint a world worth landing on. */
function bestColonyTarget(civ) {
  let best = null, bestScore = -1;
  for (const p of planets) {
    if (p.id === civ.homePlanetId) continue;
    if (civ.colonies.some(c => c.planetId === p.id)) continue;
    const owner = civForPlanet(p.id);
    const score = habitability(p.id) - (owner && owner.id !== civ.id ? 0.25 : 0);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}
function launchScout(civ, targetId) {
  if (!civ || civ.extinct || civ.stage < 3 || !findWorld(targetId)) return null;
  if (!civ.designs || !civ.designs.classes.scout) rollClassDesign(civ, "scout");
  return makeShip(civ, "scout", civ.homePlanetId, targetId, "scout");
}
function launchColonyShip(civ, targetId) {
  if (!civ || civ.extinct || civ.stage < 3 || !findWorld(targetId)) return null;
  // No hull, no launch (v18): colonization waits on the
  // workbench. The Pressure Hull and Life Support builds must
  // sit in the Cov'Tech Bank before any colony ship flies.
  const block = colonyLaunchBlock(civ);
  if (block) {
    if (civ.techBlock !== block) {
      civ.techBlock = block;
      drakeEvent(civ.name + " cannot launch colony ships yet: the Cov'Tech Bank holds no " + block + ". The Workshop comes first.", true);
      persistCivs();
    }
    return null;
  }
  if (civ.techBlock) { civ.techBlock = null; persistCivs(); }
  if (!civ.designs || !civ.designs.classes.colony) rollClassDesign(civ, "colony");
  // A colony ship is the most expensive thing a civilization
  // flies (v16): the launch draws the cost from the bank,
  // draining it to zero if the bank runs short rather than
  // stranding the program entirely.
  civ.energyStored = Math.max(0, (civ.energyStored || 0) - Math.min(ENERGY_RULES.colonyCost, civ.energyStored || 0));
  return makeShip(civ, "colony", civ.homePlanetId, targetId, "colony");
}
function foundColonyHere(civ, targetId) {
  const amount = Math.max(10, Math.round(civ.pop * DRAKE_RULES.colonyShare));
  civ.pop = Math.max(0, civ.pop - amount);
  // Landing on a ruined world clears the ruins (v19): the new
  // colony builds among them, then over them.
  const targetRec = findWorld(targetId);
  if (targetRec && targetRec.ruined) {
    targetRec.ruined = false;
    persistPlanets();
    drakeEvent("The colonists of " + civ.name + " land among the ruins on " + targetRec.name + " and raise new walls from the old stones.", false);
  }
  const colony = { planetId: targetId, pop: amount, foundedRev: currentRev(targetId), foundedSettle: civ.settleCount,
                   firstAttempt: civ.firstAttemptOutcome == null };
  civ.colonies.push(colony);
  // Badges (v17): the lifetime count feeds Diaspora.
  civ.coloniesLifetime = (civ.coloniesLifetime || 0) + 1;
  if (civ.coloniesLifetime >= 3) awardBadge(civ, "diaspora");
  ensureInfra(civ, targetId);
  life.coloniesFounded++;
  if (!life.flag_first_colony) { life.flag_first_colony = 1; unlock("first-colony"); }
  raiseBanner(findWorld(targetId), civ);
  if (civ.stage === 3) advanceStage(civ, 4);
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  return colony;
}
function resolveColonyArrival(ship, roll) {
  const civ = civs.find(c => c.id === ship.civId);
  const targetId = ship.toId;
  removeShip(ship);
  persistDrake();
  if (!civ || civ.extinct) return null;
  if (civ.colonies.some(c => c.planetId === targetId)) return "already";
  const owner = civForPlanet(targetId);
  const scene = sceneForPlanet(targetId);
  const foreignDawn = !owner && scene.sentience && scene.sentience.dawned;
  if ((owner && owner.id !== civ.id) || foreignDawn) return resolveFirstContact(civ, targetId, owner, roll);
  civ.attempts++;
  const hab = habitability(targetId);
  let chance = 0.25 + hab * 0.40 + Math.min(0.20, civ.attempts * 0.04);
  if (civ.scouted.includes(targetId)) chance += 0.15;
  chance = Math.min(0.95, chance);
  const r = roll === undefined ? drakeRng() : roll;
  if (r >= chance) {
    life.shipsLost++;
    noteAttemptFailed(civ);
    drakeEvent("A colony ship of " + civ.name + (hab < 0.3
      ? " crashed on approach to " + worldName(targetId) + ". The world refused them."
      : " was lost in the dark between worlds, bound for " + worldName(targetId) + "."), true);
    persistCivs();
    if (typeof syncProgress === "function") syncProgress();
    return "failed";
  }
  foundColonyHere(civ, targetId);
  return "founded";
}
/* First contact. A colony ship that finds another sentient
   species, dawned or already civilized, does not land on an
   empty world: it is met. Diplomacy is the long shot, and trade
   is what buys it: a Trade Web civilization, or born Brokers,
   talk better. Otherwise the defenders fight, and usually win.
   The contact flag lands either way: the meeting is the event. */
function resolveFirstContact(civ, targetId, ownerCiv, roll) {
  civ.contactDone = true;
  if (!life.flag_first_contact) { life.flag_first_contact = 1; unlock("first-contact"); }
  // A built Xenolinguistics Array talks better (v17).
  const chance = 0.15 + (civ.stage >= 4 ? 0.10 : 0) + (civ.traits.includes("Brokers") ? 0.10 : 0) +
                 (xenoActive(civ) ? FEATURE_RULES.xenoDiplomacyBonus : 0);
  const r = roll === undefined ? drakeRng() : roll;
  if (r < chance) {
    foundColonyHere(civ, targetId);
    noteDiplomacy(civ);
    civ.compliance = drakeClamp100(civ.compliance + 5);
    if (ownerCiv) {
      ownerCiv.compliance = drakeClamp100(ownerCiv.compliance + 5);
      if (!civ.foreign.some(f => f.civId === ownerCiv.id)) civ.foreign.push({ civId: ownerCiv.id, planetId: targetId });
      if (!ownerCiv.foreign.some(f => f.civId === civ.id)) ownerCiv.foreign.push({ civId: civ.id, planetId: civ.homePlanetId });
    }
    drakeEvent("First contact at " + worldName(targetId) + ": against the odds, " + civ.name + " and the people of that world choose diplomacy. The world is shared, and trade opens between them.", true);
    activateOrder(civ, "contact");
    if (ownerCiv) activateOrder(ownerCiv, "contact");
    persistCivs();
    if (typeof syncProgress === "function") syncProgress();
    return "diplomacy";
  }
  life.shipsLost++;
  const civPopBefore = civ.pop, ownerPopBefore = ownerCiv ? ownerCiv.pop : 0;
  civ.pop = Math.max(0, Math.round(civ.pop * 0.98));
  civ.compliance = drakeClamp100(civ.compliance - 6);
  civ.tension = Math.min(100, civ.tension + 15);
  if (ownerCiv) {
    ownerCiv.pop = Math.max(0, Math.round(ownerCiv.pop * 0.99));
    ownerCiv.tension = Math.min(100, ownerCiv.tension + 10);
  } else {
    const scene = sceneForPlanet(targetId);
    if (scene && scene.creatures.length) scene.creatures.splice(0, Math.max(1, Math.floor(scene.creatures.length * 0.1)));
  }
  // The dead of a fought first contact enter the war record
  // (v19), and the meeting itself, kind or armed, is a first
  // Diplomacy & Conflict event for everyone who was in it.
  civ.warCasualties = (civ.warCasualties || 0) + Math.max(0, civPopBefore - civ.pop);
  if (ownerCiv) ownerCiv.warCasualties = (ownerCiv.warCasualties || 0) + Math.max(0, ownerPopBefore - ownerCiv.pop);
  drakeEvent("First contact at " + worldName(targetId) + ": the defenders fight off the landing, and the ship of " + civ.name + " is lost. The sky between them stays armed.", true);
  activateOrder(civ, "contact");
  if (ownerCiv) activateOrder(ownerCiv, "contact");
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  return "fight";
}

/* ----- Rogue worlds and the road home ----- */
/* A far colony on a thin route is a rebellion waiting for a
   reason. Its share of the civilization's trade is its loyalty;
   when the share and the compliance both run low, the roll
   comes up sooner or later. A rogue keeps its world and its
   people, raids its parent's routes, and can still be talked
   home if the player fattens its world until its would-be
   share is worth having again. */
function maybeGoRogue(civ, colony, roll) {
  if (!civ || civ.extinct || civ.stage < 4) return false;
  if (routeDistance(civ.homePlanetId, colony.planetId) < 90) return false;
  const share = colonyTradeShare(civ, colony);
  if (share >= DRAKE_RULES.rogueShare) return false;
  let chance = (DRAKE_RULES.rogueShare - share) * 2.2 + Math.max(0, 50 - civ.compliance) * 0.004;
  // Energy loyalty (v16): a colony whose deficit the routes
  // covered this settlement is half as ready to break away.
  // This evaluation runs after energy settlement by design.
  if (colony.energyCovered) chance *= 0.5;
  // The Chaos & Order law of secession (v19, binding): a
  // planet's fortitude feeds its rogue chance ONLY under
  // Govern, where a brittle world is a flight risk. Under
  // Guide, fortitude has no say at all: worlds leave a Guide
  // over neglected trade, never over fear. The unchosen keep
  // the base formula above, untouched.
  if (civ.order === "govern") chance += Math.max(0, ORDER_RULES.rogueFortLine - civ.fortitude) * ORDER_RULES.rogueFortWeight;
  const r = roll === undefined ? drakeRng() : roll;
  if (r >= chance) return false;
  civ.colonies = civ.colonies.filter(c => c !== colony);
  const rng = drakeSeededRng("rogue:" + civ.seed + ":" + colony.planetId);
  const suffix = ["Free", "Unbound", "Secession"][Math.floor(rng() * 3)];
  const rogue = freshCiv("civ" + (++civSeq), colony.planetId,
    { name: civ.name + " " + suffix, bannerColor: hexLerp(civ.bannerColor, "#c23b2e", 0.35),
      traits: civ.traits.concat(["Breakaway"]), seed: civ.seed + ":rogue:" + colony.planetId },
    civ.genomeRef, currentRev(colony.planetId));
  rogue.pop = colony.pop; rogue.lastTotal = colony.pop;
  transferInfra(civ, rogue, colony.planetId);   // a rogue keeps its world's buildings (v16)
  rogue.stage = Math.max(2, civ.stage - 1);
  rogue.compliance = Math.max(20, civ.compliance - 15);
  rogue.rogue = true; rogue.parentCivId = civ.id;
  // The rogue lifecycle (v19): a seceded world is a BREAKAWAY,
  // not yet a civilization. Its economy is improvised, its
  // parent may still recapture it or talk it home, and its own
  // Chaos & Order choice waits for the sovereignty it has not
  // earned. The lifecycle runs in stepBreakaway, at the close
  // of each of its own settlements.
  rogue.breakaway = true; rogue.sovereign = false; rogue.stableRevs = 0;
  if (civ.designs) rogue.designs = JSON.parse(JSON.stringify(civ.designs));
  civs.push(rogue);
  civ.tension = Math.min(100, civ.tension + 30);
  life.flag_rogue = 1; unlock("rogue-world");
  raiseBanner(findWorld(colony.planetId), rogue, { silent: true });
  drakeEvent(worldName(colony.planetId) + " goes rogue: " + rogue.name + " breaks from " + civ.name + ", keeps its people, and turns its ships to raiding the routes.", true);
  drakeEvent("It is a breakaway, not yet a civilization: " + civ.name + " may still recapture it or talk it home. If it steadies its own economy, it will claim sovereignty, and the window closes forever.", false);
  // A first rogue world is a first Diplomacy & Conflict event
  // for the parent (v19): its Chaos & Order choice is made now,
  // from the record it has so far.
  activateOrder(civ, "rogue");
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
function maybeRejoin(civ, roll) {
  if (!civ || !civ.rogue || civ.extinct) return false;
  const parent = civs.find(c => c.id === civ.parentCivId && !c.extinct);
  if (!parent) return false;
  const link = routeValue(parent, parent.homePlanetId, civ.homePlanetId);
  const total = routesFor(parent).reduce((s, r) => s + r.value, 0) + link;
  const share = total > 0 ? link / total : 0;
  if (share < DRAKE_RULES.rejoinShare) return false;
  const chance = 0.25 + share + (parent.traits.includes("Brokers") ? 0.10 : 0) +
                 (xenoActive(parent) ? FEATURE_RULES.xenoDiplomacyBonus : 0);
  const r = roll === undefined ? drakeRng() : roll;
  if (r >= chance) return false;
  parent.colonies.push({ planetId: civ.homePlanetId, pop: civ.pop, foundedRev: currentRev(civ.homePlanetId), foundedSettle: parent.settleCount });
  noteDiplomacy(parent);
  transferInfra(civ, parent, civ.homePlanetId);   // the buildings come home too (v16)
  civ.pop = 0; civ.extinct = true; civ.absorbed = true;
  raiseBanner(findWorld(civ.homePlanetId), parent, { silent: true });
  drakeEvent(civ.name + " comes home. Trade made the argument no fleet could, and " + parent.name + " flies one banner again.", true);
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}

/* ----- Conquest ----- */
/* A civilization with Orbital Fleets or better, and tension
   running high, may send its warships at a rogue world or a
   rival's planet. The resolution is arithmetic and luck:
   security strength times war tier times fortitude, the
   defender holding the home advantage. The winner takes the
   world and half its people; the loser, if the world was its
   home and it holds nothing else, is destroyed. The player
   commands none of it. The player only made the world where
   it could happen. */
function maybeLaunchConquest(civ) {
  if (!civ || civ.extinct || civ.warTier < 2 || civ.tension < 50) return null;
  if (ships.some(s => s.civId === civ.id && s.mission === "conquest")) return null;
  let target = null;
  const rogue = civs.find(c => c.rogue && !c.extinct && c.id !== civ.id);
  if (rogue) target = rogue.homePlanetId;
  else {
    const other = civs.find(c => !c.extinct && c.id !== civ.id);
    if (other) target = other.homePlanetId;
  }
  if (!target || target === civ.homePlanetId) return null;
  if (!civ.designs || !civ.designs.classes.warship) rollClassDesign(civ, "warship");
  drakeEvent(civ.name + " launches a conquest fleet toward " + worldName(target) + ".", true);
  // A war fleet in flight is a broken Accord while any of the
  // sphere stands built (v19): cooperation reads the sky.
  if (dyson.active && dyson.progress > 0 && !dyson.contested) {
    dyson.contested = true; dyson.quietRevs = 0;
    drakeEvent("The Dyson Accord breaks: a war fleet is in flight, and the sphere's beaming falters over worlds that hold no share of it.", true);
    persistDysonState();
  }
  return makeShip(civ, "warship", civ.homePlanetId, target, "conquest");
}
/* The conquest comparison, pure (v21): the same arithmetic
   resolveConquest has always used, lifted out so the Battle
   Spectacle can read the outcome it must stage before it
   stages it. Chaos & Order arms its sides (v19): Govern's
   security strikes a third harder, Guide's a shade softer,
   and the unchosen fight at the old weight. A recapture is
   not a foreign war: a parent retaking its own breakaway
   fights a world whose will to resist is discounted by the
   claim, so the same fleet costs less. */
function conquestStrengths(civ, targetId, roll) {
  const defender = civForPlanet(targetId);
  const r = roll === undefined ? 0.5 : roll;
  const atk = securityPop(civ) * orderSecMult(civ) * Math.max(1, civ.warTier) * (0.7 + civ.fortitude / 100) * (0.9 + r * 0.2);
  let def = 0;
  if (defender) def = securityPop(defender) * orderSecMult(defender) * Math.max(1, defender.warTier) * (0.7 + defender.fortitude / 100) * 1.15 * (0.9 + r * 0.2);
  const recapture = !!(defender && defender.breakaway && !defender.sovereign && defender.parentCivId === civ.id);
  if (recapture) def *= BREAKAWAY_RULES.recaptureDefMult;
  return { atk, def, defender, recapture };
}
/* opts (v21, the Battle Spectacle's levers, all optional):
   atkMult/defMult scale a side's strength (Press), concede
   ("attacker" or "defender") forces the outcome to the other
   side (Withdraw), and casMultAtk/casMultDef scale the
   casualty counts (Press makes both sides bleed more;
   Withdraw makes the conceding side bleed less). With no
   opts this is exactly the resolution it has always been. */
function resolveConquest(civ, targetId, roll, opts) {
  if (!civ || civ.extinct) return null;
  const defender0 = civForPlanet(targetId);
  if (defender0 && defender0.id === civ.id) return null;
  const r = roll === undefined ? drakeRng() : roll;
  const S = conquestStrengths(civ, targetId, r);
  const defender = S.defender, recapture = S.recapture;
  const atk = S.atk * (opts && opts.atkMult ? opts.atkMult : 1);
  const def = S.def * (opts && opts.defMult ? opts.defMult : 1);
  const casA = opts && opts.casMultAtk ? opts.casMultAtk : 1;
  const casD = opts && opts.casMultDef ? opts.casMultDef : 1;
  const attackerWins = opts && opts.concede === "attacker" ? false
    : opts && opts.concede === "defender" ? true : atk > def;
  // The war record is counted before the banners move (v19):
  // casualties are the people each side loses from its own
  // rolls in this resolution, winners lightly, losers heavily.
  const defColony = defender && defender.homePlanetId !== targetId ? defender.colonies.find(c => c.planetId === targetId) : null;
  const planet = findWorld(targetId);
  if (attackerWins) {
    const atkCas = Math.round(securityPop(civ) * 0.04 * casA);
    const defCas = defender ? Math.round((defender.homePlanetId === targetId ? defender.pop : (defColony ? defColony.pop : 0)) * 0.5 * casD) : 0;
    if (recapture) {
      transferInfra(defender, civ, targetId);
      const homePop = defender.pop;
      civ.colonies.push({ planetId: targetId, pop: homePop, foundedRev: currentRev(targetId), foundedSettle: civ.settleCount });
      defender.pop = 0; defender.extinct = true; defender.absorbed = true;
      civ.compliance = drakeClamp100(civ.compliance - 4);
      raiseBanner(planet, civ, { silent: true });
      drakeEvent(civ.name + " recaptures " + worldName(targetId) + ": the breakaway ends, its fleet stands down, and its people are home again under one banner.", true);
      noteWar(civ, defender, true, atkCas, Math.round(homePop * 0.1 * casD));
      persistCivs();
      if (typeof syncProgress === "function") syncProgress();
      return "recapture";
    }
    if (defender) transferInfra(defender, civ, targetId);   // conquest takes the infrastructure too (v16)
    if (defender && defender.homePlanetId === targetId) {
      const takenPop = Math.round(defender.pop * 0.5);
      civ.colonies.push({ planetId: targetId, pop: takenPop, foundedRev: currentRev(targetId), foundedSettle: civ.settleCount });
      if (defender.colonies.length) {
        const big = defender.colonies.reduce((m, c) => (c.pop > m.pop ? c : m), defender.colonies[0]);
        defender.colonies = defender.colonies.filter(c => c !== big);
        defender.homePlanetId = big.planetId;
        defender.pop = big.pop;
        defender.lastTotal = totalPop(defender);
        drakeEvent(defender.name + " loses its home world and falls back to " + worldName(big.planetId) + ".", false);
      } else {
        defender.pop = 0;
        civExtinction(defender, "conquest");
      }
    } else if (defender) {
      const col = defender.colonies.find(c => c.planetId === targetId);
      if (col) {
        const takenPop = Math.round(col.pop * 0.5);
        defender.colonies = defender.colonies.filter(c => c !== col);
        civ.colonies.push({ planetId: targetId, pop: takenPop, foundedRev: currentRev(targetId), foundedSettle: civ.settleCount });
      }
    } else {
      civ.colonies.push({ planetId: targetId, pop: Math.max(10, Math.round(civ.pop * 0.05)), foundedRev: currentRev(targetId), foundedSettle: civ.settleCount });
    }
    civ.compliance = drakeClamp100(civ.compliance - 12);
    awardBadge(civ, "warmonger");
    civ.tension = Math.min(100, civ.tension + 20);
    if (defender && !defender.extinct) defender.tension = Math.min(100, defender.tension + 25);
    raiseBanner(planet, civ, { silent: true });
    drakeEvent(civ.name + " conquers " + worldName(targetId) + ". The banner changes; the people remain, and they remember.", true);
    noteWar(civ, defender, true, atkCas, defCas);
    persistCivs();
    if (typeof syncProgress === "function") syncProgress();
    return "attacker";
  }
  civ.tension = Math.min(100, civ.tension + 10);
  if (defender) defender.tension = Math.min(100, defender.tension + 15);
  drakeEvent(worldName(targetId) + " holds against the fleet of " + civ.name + ". The conquest fails, and the failure is remembered on both sides.", true);
  noteWar(civ, defender, false, Math.round(securityPop(civ) * 0.08 * casA), defender ? Math.round(securityPop(defender) * 0.03 * casD) : 0);
  persistCivs();
  return "defender";
}

/* ----- Interstellar phenomena ----- */
/* Once any civilization reaches First Orbit, space itself
   needs tending. Anomalies bloom and drift: electrostatic
   fields unravel a civilization's work, magnetic fields throw
   a world's weather into chaos. Comets fall on real courses.
   The player's hands are the first defense: scrub an anomaly
   with a press and drag, tap a comet to blow it apart, or
   sweep fast past one to swat it off its course. But a
   civilization that climbs the equation defends itself better
   and better, until the player's hands are only the backup. */
function phenomenaActive() { return civs.some(c => !c.extinct && c.stage >= 2); }
/* How much of a phenomenon's bite lands on a civilization's
   worlds, by the defending civilization's own stage. */
function defenseEffectScale(civ) {
  if (!civ) return 1;
  if (civ.stage >= 5) return 0.15;
  if (civ.stage >= 3) return 0.5;
  return 1;
}
function spawnAnomaly() {
  if (anomalies.length >= DRAKE_RULES.anomalyMax) return null;
  const ang = drakeRng() * Math.PI * 2;
  const rad = 80 + drakeRng() * (ORBIT_RULES.viewR * 0.85 - 80);
  const an = { id: "an" + (++anomalySeq), kind: drakeRng() < 0.5 ? "electrostatic" : "magnetic",
    ux: Math.cos(ang) * rad, uy: Math.sin(ang) * rad,
    r: 34 + drakeRng() * 18, integrity: 100, strength: 0.6 + drakeRng() * 0.6, hit: {} };
  anomalies.push(an);
  persistDrake();
  return an;
}
function spawnComet(targetId, roll) {
  const targets = planets.filter(p => !p.moonOf);
  if (!targets.length) return null;
  const target = targetId ? findWorld(targetId) : targets[Math.floor(drakeRng() * targets.length)];
  if (!target || target.moonOf) return null;
  const owner = civForPlanet(target.id);
  const stage = owner ? owner.stage : 0;
  // The defending civilization's own sky-watch answers first:
  // a shield burns some comets up, a fleet intercepts more, and
  // The Long Watch stops most of what falls.
  if (stage >= 3) {
    const intercept = stage >= 5 ? 0.75 : stage >= 4 ? 0.40 : 0.25;
    const r = roll === undefined ? drakeRng() : roll;
    if (r < intercept) {
      life.cometsStopped++;
      drakeEvent(stage >= 4
        ? "The defenses of " + owner.name + " intercept a comet bound for " + target.name + ", far out in the dark."
        : "A comet burns up in the sky of " + target.name + ", stopped cold by the shield of " + owner.name + ".", false);
      if (typeof syncProgress === "function") syncProgress();
      return null;
    }
  }
  const ang = drakeRng() * Math.PI * 2;
  const R = ORBIT_RULES.viewR + 60;
  const pos = planetOrbitPos(target, W, H, false);
  const dx = pos.ux - Math.cos(ang) * R, dy = pos.uy - Math.sin(ang) * R;
  const d = Math.hypot(dx, dy) || 1;
  let speed = 0.55;
  if (stage >= 2) speed *= 0.8;   // early warning: spotted sooner, tracked slower
  if (owner && owner.traits.includes("Star-Watchers")) speed *= 0.85;
  const comet = { id: "comet" + (++cometSeq), ux: Math.cos(ang) * R, uy: Math.sin(ang) * R,
    vx: dx / d * speed, vy: dy / d * speed, targetId: target.id, deflected: false };
  comets.push(comet);
  drakeEvent("A comet is falling toward " + target.name + ".", false);
  persistDrake();
  return comet;
}
function applyAnomalyPassThrough(anomaly, planetId, scaleOverride) {
  const owner = civForPlanet(planetId);
  const scale = typeof scaleOverride === "number" ? scaleOverride : defenseEffectScale(owner);
  const planet = findWorld(planetId);
  if (!planet) return scale;
  if (anomaly.kind === "electrostatic") {
    if (owner) {
      owner.compliance = drakeClamp100(owner.compliance - 6 * scale);
      owner.recentDamage += 6 * scale;
      if (owner.stage === 1) owner.stableRevs = 0;
      if (owner.stage === 2) owner.launchT = 0;
      drakeEvent(planet.name + " passes through an electrostatic anomaly. Instruments die across " + owner.name + ", and the work of a season unravels.", false);
    } else {
      drakeEvent(planet.name + " passes through an electrostatic anomaly. The sky crackles over an empty world.", false);
    }
  } else {
    const scene = sceneForPlanet(planetId);
    if (scene) {
      if (scene.weather && !scene.weather.event) {
        scene.weather.event = { kind: "thunderstorm", t: 0, dur: WEATHER_EVENT_DUR.thunderstorm || 540,
                                strikeT: 40, precipT: 0, hailT: 0, windDir: 1, chaos: true };
      }
      let deaths = 0;
      for (let i = scene.creatures.length - 1; i >= 0; i--) {
        if (drakeRng() < 0.18 * scale) { scene.creatures.splice(i, 1); deaths++; }
      }
      if (owner) owner.recentDamage += 4 * scale;
      drakeEvent(planet.name + " passes through a magnetic anomaly. Its weather goes mad" + (deaths ? ", and " + deaths + (deaths === 1 ? " creature dies" : " creatures die") + " in the strangeness" : "") + ".", false);
      if (planetId === currentMacroPlanetId && view !== "macro") persistMacroScene(planetId);
    }
  }
  persistCivs();
  return scale;
}
function applyCometImpact(planetId, comet) {
  const owner = civForPlanet(planetId);
  let scale = defenseEffectScale(owner);
  if (owner && owner.traits.includes("Delvers")) scale *= 0.5;   // a burrowing people rides out the fire underground
  const planet = findWorld(planetId);
  if (!planet) return scale;
  const scene = sceneForPlanet(planetId);
  let killedC = 0, killedT = 0;
  if (scene) {
    const cf = 0.25 * scale, tf = 0.20 * scale;
    for (let i = scene.creatures.length - 1; i >= 0; i--) if (drakeRng() < cf) { scene.creatures.splice(i, 1); killedC++; }
    for (let i = scene.trees.length - 1; i >= 0; i--) if (drakeRng() < tf) { scene.trees.splice(i, 1); killedT++; }
    if (planetId === currentMacroPlanetId && view !== "macro") persistMacroScene(planetId);
  }
  if (owner) {
    if (owner.homePlanetId === planetId) owner.pop = Math.max(0, Math.round(owner.pop * (1 - 0.05 * scale)));
    else {
      const col = owner.colonies.find(c => c.planetId === planetId);
      if (col) col.pop = Math.max(0, Math.round(col.pop * (1 - 0.05 * scale)));
    }
    owner.compliance = drakeClamp100(owner.compliance - 8 * scale);
    owner.recentDamage += 8 * scale;
    owner.tension = Math.min(100, owner.tension + 8);
  }
  drakeEvent("A comet strikes " + planet.name + "." + (killedC || killedT
    ? " The surface burns: " + killedC + (killedC === 1 ? " creature" : " creatures") + " and " + killedT + (killedT === 1 ? " tree are" : " trees are") + " lost."
    : " The world shudders, and survives."), true);
  persistCivs(); persistDrake();
  if (typeof syncProgress === "function") syncProgress();
  return scale;
}
function explodeComet(comet, how) {
  if (!comet || !comets.includes(comet)) return false;
  comets = comets.filter(c => c !== comet);
  life.cometsStopped++;
  drakeEvent("A comet bound for " + worldName(comet.targetId) + " is blown apart in the dark.", false);
  persistDrake();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
function deflectComet(comet) {
  if (!comet || !comets.includes(comet)) return false;
  const away = Math.atan2(comet.uy, comet.ux);
  const sp = Math.hypot(comet.vx, comet.vy) || 0.55;
  comet.vx = Math.cos(away) * sp; comet.vy = Math.sin(away) * sp;
  comet.deflected = true;
  life.cometsStopped++;
  drakeEvent("A comet is swatted off its course and tumbles away into the dark.", false);
  persistDrake();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
/* Scrubbing: a press-drag across an anomaly unravels it, thread
   by thread. The amount is the pointer's own travel, so a fast
   hand scrubs faster. */
function scrubAnomalyAt(p, amount) {
  const u = stageToUnits(p.x, p.y);
  for (const an of anomalies) {
    if (an.integrity <= 0) continue;
    if (Math.hypot(u.x - an.ux, u.y - an.uy) <= an.r + 6) {
      an.integrity -= amount;
      if (an.integrity <= 0) {
        anomalies = anomalies.filter(a => a !== an);
        life.anomaliesScrubbed++;
        drakeEvent("An anomaly is scrubbed out of the sky, thread by thread, until the dark is clean again.", false);
        persistDrake();
        if (typeof syncProgress === "function") syncProgress();
        return "dispersed";
      }
      return "scrubbing";
    }
  }
  return null;
}
function stepPhenomena(dt) {
  const ts = parseFloat(ui.timescale.value) || 1;
  const step = dt * ts;
  if (phenomenaActive()) {
    anomalyT -= step;
    if (anomalyT <= 0) { spawnAnomaly(); anomalyT = DRAKE_RULES.anomalyEvery[0] + drakeRng() * (DRAKE_RULES.anomalyEvery[1] - DRAKE_RULES.anomalyEvery[0]); }
    cometT -= step;
    if (cometT <= 0) { spawnComet(); cometT = DRAKE_RULES.cometEvery[0] + drakeRng() * (DRAKE_RULES.cometEvery[1] - DRAKE_RULES.cometEvery[0]); }
  }
  for (const an of anomalies) {
    if (an.integrity <= 0) continue;
    for (const p of planets) {
      const pos = planetOrbitPos(p, W, H, false);
      const inside = Math.hypot(pos.ux - an.ux, pos.uy - an.uy) <= an.r;
      if (inside && !an.hit[p.id]) { an.hit[p.id] = 1; applyAnomalyPassThrough(an, p.id); }
      else if (!inside && an.hit[p.id]) delete an.hit[p.id];
    }
  }
  for (const comet of [...comets]) {
    comet.ux += comet.vx * step; comet.uy += comet.vy * step;
    const target = findWorld(comet.targetId);
    if (target) {
      const pos = planetOrbitPos(target, W, H, false);
      const rr = planetDisplayR(target, false) / (orbitScale(W, H) || 1);
      if (Math.hypot(pos.ux - comet.ux, pos.uy - comet.uy) <= Math.max(10, rr * 0.8)) {
        comets = comets.filter(c => c !== comet);
        applyCometImpact(comet.targetId, comet);
        continue;
      }
    }
    for (const ship of [...ships]) {
      if (Math.hypot(ship.ux - comet.ux, ship.uy - comet.uy) <= 14) destroyShip(ship, "a comet crossed its path");
    }
    if (Math.hypot(comet.ux, comet.uy) > ORBIT_RULES.viewR + 160) comets = comets.filter(c => c !== comet);
  }
}
/* The player's hands in space: a tap on a comet kills it before
   any planet is selected or painted; every press-drag scrubs
   what it crosses and can swat a comet aside. */
function drakePointerDown(p) {
  for (const comet of comets) {
    const sp = unitsToStage(comet.ux, comet.uy);
    if (Math.hypot(p.x - sp.x, p.y - sp.y) <= 16) { explodeComet(comet, "tap"); return true; }
  }
  return false;
}
function drakePointerDrag(p, moved) {
  if (moved > 0) scrubAnomalyAt(p, moved * 0.55);
  if (moved > 24) {
    for (const comet of comets) {
      const sp = unitsToStage(comet.ux, comet.uy);
      if (Math.hypot(p.x - sp.x, p.y - sp.y) <= 26) { deflectComet(comet); break; }
    }
  }
}

/* ----- Banners: the flag on a taken world ----- */
/* When a colony lands, the moment is marked the way peoples
   have always marked it: a pole rises on the world's disc, and
   a flag in the civilization's banner color, carrying its
   seeded glyph, unfurls and waves for a few seconds. Afterward
   the world keeps a small banner marker beside its disc, so
   colonized worlds read at a glance. raiseBanner and
   drawBannerGlyph are the reusable pair: a later build (the
   Welcome animation) will draw banners with the same hand. */
const BANNER_GLYPHS = ["star", "wave", "peak", "ring", "flame", "leaf"];
function bannerGlyph(civ) {
  const rng = drakeSeededRng("glyph:" + (civ ? civ.seed : "none"));
  return BANNER_GLYPHS[Math.floor(rng() * BANNER_GLYPHS.length)];
}
function raiseBanner(planet, civ, opts) {
  if (!planet || !civ) return null;
  planet.bannerCivId = civ.id;
  planet.bannerColor = civ.bannerColor;
  planet.bannerGlyph = bannerGlyph(civ);
  planet.flagRaiseT = drakeNow;
  persistPlanets();
  if (!opts || !opts.silent) drakeEvent(civ.name + " raises its banner on " + planet.name + ".", true);
  return planet;
}
function bannerMarkerFor(planet) {
  if (!planet || !planet.bannerCivId) return null;
  return { civId: planet.bannerCivId, color: planet.bannerColor || "#d7b36a", glyph: planet.bannerGlyph || "star" };
}
function drawGlyphMark(x, y, s, glyph, color, gc) {
  const c2 = gc || ctx;
  c2.strokeStyle = color; c2.fillStyle = color; c2.lineWidth = 1.4;
  c2.beginPath();
  if (glyph === "ring") { c2.arc(x, y, s, 0, 6.29); c2.stroke(); return; }
  if (glyph === "star") {
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3;
      c2.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
      c2.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
    }
    c2.stroke(); return;
  }
  if (glyph === "peak") {
    c2.moveTo(x - s, y + s * 0.7); c2.lineTo(x, y - s * 0.8); c2.lineTo(x + s, y + s * 0.7);
    c2.stroke(); return;
  }
  if (glyph === "wave") {
    c2.moveTo(x - s, y);
    c2.quadraticCurveTo(x - s * 0.5, y - s, x, y);
    c2.quadraticCurveTo(x + s * 0.5, y + s, x + s, y);
    c2.stroke(); return;
  }
  if (glyph === "flame") {
    c2.moveTo(x, y - s);
    c2.quadraticCurveTo(x + s, y + s * 0.4, x, y + s);
    c2.quadraticCurveTo(x - s, y + s * 0.4, x, y - s);
    c2.fill(); return;
  }
  c2.ellipse(x, y, s, s * 0.55, -0.6, 0, 6.29); c2.fill();   // leaf
}
/* The reusable banner: a pole, a cloth in the banner color, and
   the civilization's mark on it. Drawn small beside a colonized
   world's disc, and available to any later ceremony. */
function drawBannerGlyph(x, y, size, color, glyph, gc) {
  const c2 = gc || ctx;
  c2.beginPath(); c2.moveTo(x, y + size * 1.2); c2.lineTo(x, y - size);
  c2.strokeStyle = "#cfd8e6"; c2.lineWidth = 1.6; c2.stroke();
  c2.beginPath();
  c2.moveTo(x, y - size); c2.lineTo(x + size * 1.7, y - size * 0.72);
  c2.lineTo(x + size * 1.7, y + size * 0.15); c2.lineTo(x, y - size * 0.1);
  c2.lineTo(x, y - size);
  c2.fillStyle = color; c2.fill();
  drawGlyphMark(x + size * 0.8, y - size * 0.3, size * 0.42, glyph, "rgba(6,10,18,0.85)", c2);
}
/* The ceremony itself: the pole climbs, the cloth unfurls, and
   the flag waves, all inside a few seconds of the landing. */
function drawFlagRaise(x, y, r, bm, age) {
  const rise = Math.min(1, Math.max(0, age / 45));
  const unfurl = Math.min(1, Math.max(0, (age - 35) / 55));
  const poleH = r * 1.15 * rise;
  const baseY = y - r * 0.25;
  ctx.beginPath(); ctx.moveTo(x, baseY); ctx.lineTo(x, baseY - poleH);
  ctx.strokeStyle = "#cfd8e6"; ctx.lineWidth = 2; ctx.stroke();
  if (unfurl > 0) {
    const fw = r * 0.85 * unfurl, fh = r * 0.42;
    const wave = Math.sin(age * 0.22) * 2 * unfurl;
    ctx.beginPath();
    ctx.moveTo(x, baseY - poleH);
    ctx.quadraticCurveTo(x + fw * 0.5, baseY - poleH + wave, x + fw, baseY - poleH + wave * 0.4);
    ctx.lineTo(x + fw, baseY - poleH + fh + wave * 0.4);
    ctx.quadraticCurveTo(x + fw * 0.5, baseY - poleH + fh - wave, x, baseY - poleH + fh);
    ctx.lineTo(x, baseY - poleH);
    ctx.fillStyle = bm.color; ctx.fill();
    if (unfurl > 0.6) drawGlyphMark(x + fw * 0.45, baseY - poleH + fh * 0.5, r * 0.13, bm.glyph, "rgba(6,10,18,0.85)");
  }
}
/* Everything Drake draws in the Planetary view beyond the discs
   themselves: trade threads, ships, anomalies, comets. */
function drawDrakeSpace(layout) {
  for (const civ of civs) {
    if (civ.extinct || civ.stage < 4) continue;
    ctx.strokeStyle = civ.bannerColor; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5;
    for (const r of routesFor(civ)) {
      const a = layout[r.a], b = layout[r.b];
      if (!a || !b) continue;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  for (const an of anomalies) {
    const sp = unitsToStage(an.ux, an.uy);
    const rr = an.r * (orbitScale(W, H) || 1);
    const pulse = 0.75 + 0.25 * Math.sin(drakeNow * 0.08 + an.ux);
    ctx.beginPath(); ctx.arc(sp.x, sp.y, Math.max(2, rr * pulse), 0, 6.29);
    ctx.fillStyle = an.kind === "electrostatic" ? "rgba(120,200,255,0.13)" : "rgba(200,120,255,0.13)"; ctx.fill();
    ctx.beginPath(); ctx.arc(sp.x, sp.y, Math.max(2, rr * pulse), -1.57, -1.57 + 6.29 * Math.max(0, an.integrity) / 100);
    ctx.strokeStyle = an.kind === "electrostatic" ? "rgba(120,200,255,0.8)" : "rgba(200,120,255,0.8)"; ctx.lineWidth = 2; ctx.stroke();
  }
  for (const comet of comets) {
    const sp = unitsToStage(comet.ux, comet.uy);
    const target = findWorld(comet.targetId);
    if (target) {
      const tp = planetOrbitPos(target, W, H, false);
      ctx.beginPath(); ctx.moveTo(sp.x, sp.y); ctx.lineTo(tp.x, tp.y);
      ctx.strokeStyle = "rgba(255,120,90,0.25)"; ctx.lineWidth = 1; ctx.stroke();
    }
    const vlen = Math.hypot(comet.vx, comet.vy) || 1;
    ctx.beginPath(); ctx.moveTo(sp.x, sp.y);
    ctx.lineTo(sp.x - comet.vx / vlen * 16, sp.y - comet.vy / vlen * 16);
    ctx.strokeStyle = "rgba(180,230,255,0.7)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 3.5, 0, 6.29); ctx.fillStyle = "#dff4ff"; ctx.fill();
  }
  for (const ship of ships) {
    const civ = civs.find(c => c.id === ship.civId);
    const pos = shipPos(ship);
    // The LOD bake (v22): a designed class flies as its baked
    // sprite, silhouette, two-tone, and glow. Undesigned hulls
    // keep the plain diamond.
    const bake = civ ? bakeForDesign(civ, ship.cls, "lod") : null;
    if (bake) { drawBakeGrid(ctx, bake, pos.x, pos.y, 1.15); continue; }
    ctx.beginPath();
    ctx.moveTo(pos.x + 5, pos.y); ctx.lineTo(pos.x, pos.y - 3.5);
    ctx.lineTo(pos.x - 5, pos.y); ctx.lineTo(pos.x, pos.y + 3.5);
    ctx.lineTo(pos.x + 5, pos.y);
    ctx.fillStyle = civ ? civ.bannerColor : "#cfe4ff"; ctx.fill();
    ctx.beginPath(); ctx.arc(pos.x, pos.y, 1.4, 0, 6.29); ctx.fillStyle = "#ffffff"; ctx.fill();
  }
  // Lasers (v17): the armed planet's reach ring, and the beams
  // themselves, brief and bright, drawn from the firing platform.
  if (laserArm) {
    const lc = civForPlanet(laserArm);
    const plat = laserPlatformFor(laserArm);
    if (lc && plat) {
      ctx.beginPath(); ctx.arc(plat.x, plat.y, laserRangeFor(lc, laserArm), 0, 6.29);
      ctx.strokeStyle = (lc.laserTier || 1) >= 2 ? "rgba(255,209,102,0.35)" : "rgba(127,231,255,0.35)";
      ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  for (const b of laserBeams) {
    ctx.globalAlpha = Math.max(0, b.life);
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2);
    ctx.strokeStyle = b.tier >= 2 ? "#ffd166" : "#7fe7ff"; ctx.lineWidth = b.tier >= 2 ? 3.5 : 2; ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/* ----- The continuous pass: missions, patrols, the sky ----- */
function ensureHaulers(civ) {
  if (!civ.designs || !civ.designs.classes.hauler) rollClassDesign(civ, "hauler");
  for (const r of routesFor(civ)) {
    if (r.foreign) continue;
    if (!ships.some(s => s.civId === civ.id && s.mission === "trade" && s.routeKey === r.key)) {
      makeShip(civ, "hauler", r.a, r.b, "trade");
    }
  }
}
function civMissionTick(civ) {
  if (ships.some(s => s.civId === civ.id && (s.mission === "scout" || s.mission === "colony"))) return null;
  const target = bestColonyTarget(civ);
  if (!target) return null;
  const owner = civForPlanet(target.id);
  if (!owner && !civ.scouted.includes(target.id) && habitability(target.id) >= 0.3) return launchScout(civ, target.id);
  return launchColonyShip(civ, target.id);
}
function stepDrake(dt) {
  drakeNow += dt;
  const ts = parseFloat(ui.timescale.value) || 1;
  const step = dt * ts;
  for (const civ of civs) {
    if (civ.extinct) continue;
    if (civ.stage === 2) {
      // The launch clock only ticks on a charged bank (v16):
      // below the threshold the program waits on energy, and
      // the panel says so.
      if ((civ.energyStored || 0) >= ENERGY_RULES.launchThreshold) {
        civ.energyStalled = false;
        civ.launchT += step;
        if (civ.launchT >= DRAKE_RULES.launchEvery) { civ.launchT = 0; attemptLaunch(civ); }
      } else civ.energyStalled = true;
    }
    if (civ.stage >= 3) {
      civ.shipT += step;
      if (civ.shipT >= DRAKE_RULES.shipEvery) { civ.shipT = 0; civMissionTick(civ); }
    }
    if (civ.stage >= 4) ensureHaulers(civ);
    if (civ.warTier >= 1 && !ships.some(s => s.civId === civ.id && s.mission === "patrol")) {
      const sh = makeShip(civ, "warship", civ.homePlanetId, civ.homePlanetId, "patrol");
      if (sh) sh.planetId = civ.homePlanetId;
    }
  }
  stepShips(dt);
  stepPhenomena(dt);
  stepLaser(dt);
}

/* ----- Panels: the civilization card ----- */
function drakeFactorsHTML(civ) {
  const facts = [
    ["R*", true, "a star burns above them"],
    ["fp", planets.length >= 2, "worlds within reach"],
    ["ne", habitability(civ.homePlanetId) >= 0.35, "a habitable home"],
    ["fl", true, "life arose"],
    ["fi", true, "intelligence dawned"],
    ["fc", civ.stage >= 2, civ.stage === 1 ? "first signals, in progress" : "they speak between worlds"],
    ["L", civ.drakeComplete, civ.stage >= 5 ? "the long watch, in progress" : "how long they last"]
  ];
  const bio = biodiversityFactor(civ.homePlanetId);
  return facts.map(([k, on, label]) => "<div class='ms'>" + (on ? "&#10003; " : "&#183; ") + "<b>" + k + "</b> - " + label + "</div>").join("") +
    "<div class='ms'>&#183; <b>Biodiversity</b> - " + bio.creatureSpecies + " creature species, " + bio.plantSpecies +
    " plant species on the home world (fl x" + bio.fl.toFixed(2) + ", fi x" + bio.fi.toFixed(2) + ")</div>";
}
function drakePanelHTML(planetId) {
  const rec = findWorld(planetId);
  if (!rec) return "";
  const civ = civForPlanet(planetId);
  if (!civ) {
    const scene = sceneForPlanet(planetId);
    const st = scene.sentience;
    if (st && st.dawned) {
      const tech = techOf(st);
      let h = "<div class='ms'><b>Drake's Equation</b> - a dawned species, not yet a civilization. Revolutions survived since the dawn: " +
        Math.min(st.dawnRevsAlive || 0, DRAKE_RULES.gateRevs) + "/" + DRAKE_RULES.gateRevs + ".</div>";
      h += techLineHTML(planetId);
      if ((st.dawnRevsAlive || 0) >= DRAKE_RULES.gateRevs && !techStepBanked(tech, "power"))
        h += "<div class='ms'>Ready in every way but power: bank a generator and battery in the Workshop, and the founding follows.</div>";
      else if (!techStepBanked(tech, "power"))
        h += "<div class='ms'>A civilization follows when they endure, and when the Cov'Tech Bank holds power: a generator and a battery, built by hand.</div>";
      return h;
    }
    return "<div class='ms'><b>Drake's Equation</b> - no civilization here. Where sentience dawns and endures three revolutions, a civilization follows.</div>";
  }
  let h = "<div class='ms'><b style='color:" + civ.bannerColor + "'>&#9873;</b> <b>" + civ.name + "</b> - " +
    (civ.rogue ? "rogue civilization, broken away" : "Planetary Civilization") +
    " - Stage " + civ.stage + ": " + DRAKE_STAGE_NAMES[civ.stage] + (civ.drakeComplete ? " - the equation complete" : "") + "</div>";
  h += "<div class='ms'>Traits: " + civ.traits.join(", ") + " - Banner glyph: " + bannerGlyph(civ) + "</div>";
  h += badgeRowHTML(civ);
  h += techLineHTML(planetId);
  h += "<div class='ms'>Auto-manage Tech Bank: <b>" + (techAutoEnabled(civ) ? "On" : "Off") + "</b> " +
    "<button type='button' class='feat-btn' data-autotech='" + civ.id + "'>" + (techAutoEnabled(civ) ? "Turn off" : "Turn on") + "</button></div>";
  h += drakeFactorsHTML(civ);
  h += "<div class='ms'>Population " + totalPop(civ) + " - Working " + Math.round(civ.workingPct) + "% - Security " + Math.round(civ.securityPct) + "%</div>";
  h += "<div class='ms'>Compliance " + Math.round(civ.compliance) + " - Fortitude " + Math.round(civ.fortitude) + " - Resources " + Math.round(civ.resources * 100) + "%</div>";
  h += energyLineHTML(civ);
  h += dysonLineHTML(civ);
  if (civ.compliance < 25 || civ.negGrowthRevs >= 2) {
    h += "<div class='ms' style='color:#ff8f7a'>On the path to extinction: compliance is failing, the working population thins, and births slow. Feed their world, their trade, and their sky.</div>";
  }
  if (civ.warTier > 0) h += "<div class='ms'>Weapons of War: <b>" + WAR_TIERS[civ.warTier] + "</b> (tier " + civ.warTier + " of 4)</div>";
  if (civ.colonies.length) h += "<div class='ms'>Colonies: " + civ.colonies.map(c => worldName(c.planetId) + " (" + c.pop + ")").join(", ") + "</div>";
  if (civ.designs) {
    const lang = civ.designs.language;
    h += "<div class='ms'>Design language: " + lang.hullStyle + " hulls, " + lang.engine + " drive" +
      Object.keys(civ.designs.classes).map(k => {
        const d = civ.designs.classes[k];
        return d ? " - " + k + ": " + d.name + " (durability " + d.durability + ", speed " + d.speed + ")" : "";
      }).join("") + "</div>";
  }
  h += featureLinesHTML(civ, planetId);
  h += "<div class='ms'>The civilization balances itself: population, work, security, compliance, fortitude. There are no allocation buttons: your influence is indirect, through its world, its sky, and its trade; the rest is theirs.</div>";
  return h;
}
function renderDrakePanel() {
  const a = document.getElementById("drakeListInfo");
  if (a) a.innerHTML = (civs.length
    ? civs.map(c => drakePanelHTML(c.homePlanetId)).join("")
    : "<div class='ms'>No civilizations yet. They begin where sentience endures.</div>") + drakeEventsHTML();
  const b = document.getElementById("drakePanel");
  if (b) b.innerHTML = drakePanelHTML(selectedPlanetId) + drakeEventsHTML();
}

/* ----- Story Phase 9: Drake's Equation ----- */
/* Objectives: survive to the founding, complete First Signals,
   raise the first colony, sustain the Trade Web, and hold The
   Long Watch. The evaluator syncs the witnessed flags from the
   civilization itself and writes Checkpoint 10, and only there,
   when all five hold. */
function evalDrakeGoal(dt) {
  if (!storyMode || story.phase !== 9) return null;
  const civ = civForHome("home");
  const D = story.drake;
  if (civ && !D.founded) { D.founded = true; persistStory(); }
  if (civ && civ.stage >= 2 && !D.signals) { D.signals = true; persistStory(); }
  if (civ && (civ.colonies.length > 0 || civ.stage >= 4) && !D.colony) { D.colony = true; persistStory(); }
  if (civ && civ.stage >= 5 && !D.trade) { D.trade = true; persistStory(); }
  if (civ && civ.drakeComplete && !D.watch) { D.watch = true; persistStory(); }
  let done = null;
  if (D.founded && D.signals && D.colony && D.trade && D.watch && story.checkpoints < 10) {
    done = reachCheckpoint(10, "Drake's Equation");
    showStoryComplete();
  }
  if (typeof updateStoryCard === "function") updateStoryCard();
  return done;
}
function resetDrakeForTest() {
  civs = []; civSeq = 0;
  ships = []; shipSeq = 0;
  anomalies = []; anomalySeq = 0;
  comets = []; cometSeq = 0;
  drakeEvents = [];
  anomalyT = 1800; cometT = 2600; drakeNow = 0;
  resetDysonState();   // the sphere forgets with the sky (v19)
  try { localStorage.removeItem(CIVS_KEY); localStorage.removeItem(DRAKE_KEY); } catch (e) {}
}
/* ---------- Civilization Badges + Features (v17) ----------
   Badges are a civilization's own honors: earned once, kept
   forever, shown on its card with the revolution it was earned
   in, and announced in the event log the moment they land.
   They are civ-side, not player achievements: no server
   milestones, no new client counters.
   Features are player-operated abilities on worlds the civ
   manages. A feature is Available while its conditions hold,
   and Dark with the unmet condition named while they do not.
   The accelerator, the shipyard, the array, and the laser all
   live here; the dynamic background module closes the section. */
const BADGES = [
  { id: "revelation", name: "Scientific Revelation", desc: "Its first colonization attempt failed, and it learned from the wreck." },
  { id: "skybound", name: "Skybound", desc: "Reached First Orbit: First Signals complete." },
  { id: "diaspora", name: "Diaspora", desc: "Founded three colonies over its lifetime." },
  { id: "web-of-worlds", name: "Web of Worlds", desc: "Four trade routes active at once." },
  { id: "phoenix", name: "Phoenix", desc: "Fell below a quarter of its peak population and climbed back past half." },
  { id: "enduring", name: "Enduring", desc: "Survived ten revolutions since its founding." },
  { id: "stormtouched", name: "Stormtouched", desc: "Took a tornado or hurricane on its home world and lived the revolution out." },
  { id: "peacemaker", name: "Peacemaker", desc: "Won two diplomacy successes: first contacts or rogue rejoins by talk." },
  { id: "warmonger", name: "Warmonger", desc: "Won a conquest." },
  { id: "laser-focus", name: "Laser Focus", desc: "Holds Scientific Revelation with Weapons of War at tier 2 or better." },
  { id: "not-a-moon", name: "That's Not a Moon", desc: "Its Orbital Laser grew into a Planetary Laser." }
];
const BADGE_BY_ID = {};
for (const b of BADGES) BADGE_BY_ID[b.id] = b;
function hasBadge(civ, id) { return !!(civ && civ.badges && civ.badges[id] !== undefined); }
function awardBadge(civ, id) {
  if (!civ || civ.extinct || !BADGE_BY_ID[id]) return false;
  if (!civ.badges) civ.badges = {};
  if (civ.badges[id] !== undefined) return false;
  civ.badges[id] = currentRev(civ.homePlanetId);
  drakeEvent(civ.name + " earns the " + BADGE_BY_ID[id].name + " badge.", true);
  persistCivs();
  // Revelation is half of Laser Focus; recheck the moment it lands.
  if (id === "revelation") checkLaserFocus(civ);
  return true;
}
/* The first colonization attempt's failure, from any of its
   three doors: lost en route, crashed on approach, or starved
   out inside its first revolution. Only the FIRST attempt
   counts; a success resolved first closes the door forever. */
function noteAttemptFailed(civ) {
  if (!civ || civ.firstAttemptOutcome != null) return false;
  civ.firstAttemptOutcome = "failed";
  return awardBadge(civ, "revelation");
}
function noteDiplomacy(civ) {
  if (!civ || civ.extinct) return;
  civ.diplomacyWins = (civ.diplomacyWins || 0) + 1;
  if (civ.diplomacyWins >= 2) awardBadge(civ, "peacemaker");
}
function noteStormImpact(planetId) {
  const civ = civForPlanet(planetId);
  if (civ && civ.homePlanetId === planetId && !civ.extinct) { civ.stormPending = true; persistCivs(); return true; }
  return false;
}
function checkLaserFocus(civ) {
  if (!civ || civ.extinct) return false;
  if (hasBadge(civ, "revelation") && (civ.warTier || 0) >= 2) return awardBadge(civ, "laser-focus");
  return false;
}
/* Settlement-time badge checks: the ones that read history
   rather than a single event. Runs at the end of a revolution
   the civ survived (the caller checks extinction first). */
function checkCivBadges(civ) {
  if (!civ || civ.extinct) return;
  const total = totalPop(civ);
  if (total > (civ.peakPop || 0)) civ.peakPop = total;
  if (civ.peakPop >= 200) {
    if (total < civ.peakPop * 0.25) civ.fellToAshes = true;
    else if (civ.fellToAshes && total > civ.peakPop * 0.5) awardBadge(civ, "phoenix");
  }
  if (civ.settleCount >= 10) awardBadge(civ, "enduring");
  if (routesFor(civ).length >= 4) awardBadge(civ, "web-of-worlds");
  if (civ.stormPending) { civ.stormPending = false; awardBadge(civ, "stormtouched"); }
  checkLaserFocus(civ);
  // The Planetary Laser window (v17): both badges held and the
  // guard at a quarter strength, three settlements running.
  if (hasBadge(civ, "revelation") && hasBadge(civ, "laser-focus") && (civ.securityPct || 0) >= 25) civ.laserHoldRevs = (civ.laserHoldRevs || 0) + 1;
  else civ.laserHoldRevs = 0;
  if ((civ.laserTier || 1) < 2 && civ.laserHoldRevs >= 3) {
    civ.laserTier = 2;
    drakeEvent("The laser of " + civ.name + " is rebuilt at planetary scale. Its reach now covers the neighboring orbits.", true);
    awardBadge(civ, "not-a-moon");
    persistCivs();
  }
}

/* ---------- Feature rules and states ---------- */
const FEATURE_RULES = {
  acceleratorMinGen: 45,          // the ring drinks: generation at or above this
  acceleratorCostPerEnergy: 0.6,  // stored energy per beam-energy point fired
  acceleratorCooldown: 240,       // ring cycle time, dt units (about 4 seconds)
  stockChance: 0.12,              // antimatter / strange stock from a collision
  shipyardCap: INFRA_ITEMS.shipyard.cap,
  xenoCap: INFRA_ITEMS.xeno.cap,
  contactEnergyCost: 15,          // a signal ship's stored-energy fare
  xenoDiplomacyBonus: 0.15,       // +15% diplomacy with an array built
  shipyardDurabilityBonus: 1.25   // +25% durability on designs rolled under one
};
function civManages(civ, planetId) {
  if (!civ || civ.extinct || !planetId) return false;
  return civ.homePlanetId === planetId || civ.colonies.some(c => c.planetId === planetId);
}
/* The one place feature availability is decided. Returns
   { ok, active, reason }: reason names the unmet condition in
   words when the feature is Dark. */
function featureState(civ, planetId, feat) {
  if (!civ) return { ok: false, active: false, reason: "No civilization manages this world." };
  if (civ.extinct) return { ok: false, active: false, reason: civ.name + " is gone." };
  if (!civManages(civ, planetId)) return { ok: false, active: false, reason: civ.name + " does not manage this world." };
  const infra = (civ.infra && civ.infra[planetId]) || {};
  if (feat === "accelerator") {
    if (!hasBadge(civ, "revelation")) return { ok: false, active: false, reason: "Requires the Scientific Revelation badge." };
    if (civ.stage < 3) return { ok: false, active: false, reason: "Requires Drake stage 3 (Colonization); " + civ.name + " is at stage " + civ.stage + "." };
    const pe = planetEnergy(planetId, civ);
    if (pe.gen < FEATURE_RULES.acceleratorMinGen) return { ok: false, active: false, reason: "The ring needs generation of " + FEATURE_RULES.acceleratorMinGen + " or more; this world generates " + Math.round(pe.gen) + "." };
    return { ok: true, active: view === "accelerator" && !!accelSession && accelSession.civId === civ.id && accelSession.planetId === planetId, reason: "" };
  }
  if (feat === "shipyard") {
    if (!hasBadge(civ, "diaspora")) return { ok: false, active: false, reason: "Requires the Diaspora badge." };
    if (civ.stage < 4) return { ok: false, active: false, reason: "Requires Drake stage 4 (Trade Web); " + civ.name + " is at stage " + civ.stage + "." };
    const on = (infra.shipyard || 0) > 0;
    if (!on && infraCapacity(planetId) - infraUsed(infra) < FEATURE_RULES.shipyardCap)
      return { ok: false, active: false, reason: "Infrastructure capacity is full on this world; the shipyard needs " + FEATURE_RULES.shipyardCap + " free." };
    return { ok: true, active: on, reason: "" };
  }
  if (feat === "xeno") {
    if (!hasBadge(civ, "peacemaker")) return { ok: false, active: false, reason: "Requires the Peacemaker badge." };
    const on = (infra.xeno || 0) > 0;
    if (!on && infraCapacity(planetId) - infraUsed(infra) < FEATURE_RULES.xenoCap)
      return { ok: false, active: false, reason: "Infrastructure capacity is full on this world; the array needs " + FEATURE_RULES.xenoCap + " free." };
    return { ok: true, active: on, reason: "" };
  }
  if (feat === "laser") {
    if (!hasBadge(civ, "laser-focus")) return { ok: false, active: false, reason: "Requires the Laser Focus badge." };
    const ls = laserStateFor(civ, planetId);
    return { ok: true, active: laserArm === planetId, reason: "", heat: ls.heat, overheated: ls.overheated, tier: civ.laserTier || 1 };
  }
  return { ok: false, active: false, reason: "Unknown feature." };
}
function shipyardActive(civ) {
  if (!civ || civ.extinct || !civ.infra) return false;
  const ids = [civ.homePlanetId, ...civ.colonies.map(c => c.planetId)];
  return ids.some(pid => civ.infra[pid] && (civ.infra[pid].shipyard || 0) > 0);
}
function xenoActive(civ) {
  if (!civ || civ.extinct || !civ.infra) return false;
  const ids = [civ.homePlanetId, ...civ.colonies.map(c => c.planetId)];
  return ids.some(pid => civ.infra[pid] && (civ.infra[pid].xeno || 0) > 0);
}
function toggleShipyard(civ, planetId) {
  if (!civ) return { ok: false, reason: "No civilization manages this world." };
  const infra = ensureInfra(civ, planetId);
  if ((infra.shipyard || 0) > 0) {
    infra.shipyard = 0;
    drakeEvent("The Orbital Shipyard over " + worldName(planetId) + " stands down.", false);
    persistCivs();
    return { ok: true, active: false };
  }
  const st = featureState(civ, planetId, "shipyard");
  if (!st.ok) return { ok: false, reason: st.reason };
  infra.shipyard = 1;
  drakeEvent(civ.name + " raises an Orbital Shipyard over " + worldName(planetId) + ". Refits finish at once here, and new designs fly stronger.", true);
  persistCivs();
  return { ok: true, active: true };
}
function toggleXeno(civ, planetId) {
  if (!civ) return { ok: false, reason: "No civilization manages this world." };
  const infra = ensureInfra(civ, planetId);
  if ((infra.xeno || 0) > 0) {
    infra.xeno = 0;
    drakeEvent("The Xenolinguistics Array on " + worldName(planetId) + " goes quiet.", false);
    persistCivs();
    return { ok: true, active: false };
  }
  const st = featureState(civ, planetId, "xeno");
  if (!st.ok) return { ok: false, reason: st.reason };
  infra.xeno = 1;
  drakeEvent(civ.name + " raises a Xenolinguistics Array on " + worldName(planetId) + ". Its voice now carries further, and kinder.", true);
  persistCivs();
  return { ok: true, active: true };
}
/* The deliberate contact (v17): the player points the array at
   another dawned world. A signal ship flies; the diplomacy
   roll resolves on the spot. Success opens routes both ways
   when the world belongs to a civilization, and steadies the
   sender. Failure is silence, never hostility. */
function attemptContact(civ, targetId, roll) {
  if (!civ || civ.extinct) return { ok: false, reason: "No living civilization to speak." };
  if (!hasBadge(civ, "peacemaker")) return { ok: false, reason: "Requires the Peacemaker badge." };
  if (!xenoActive(civ)) return { ok: false, reason: "Requires a built Xenolinguistics Array." };
  if (!targetId || targetId === civ.homePlanetId || civManages(civ, targetId))
    return { ok: false, reason: "Choose another civilization's world, or a dawned world with no ruler." };
  const target = planets.find(p => p.id === targetId) || moons.find(m => m.id === targetId);
  if (!target) return { ok: false, reason: "That world is not in this system." };
  const owner = civForPlanet(targetId);
  if (!owner && !(target.sentience && target.sentience.dawned))
    return { ok: false, reason: "No dawned species lives on " + worldName(targetId) + " to answer." };
  if (civ.settleCount - (civ.lastContactSettle || -99) < 1)
    return { ok: false, reason: "The array is still listening for the last signal's echo. One contact per revolution." };
  if ((civ.energyStored || 0) < FEATURE_RULES.contactEnergyCost)
    return { ok: false, reason: "A signal ship costs " + FEATURE_RULES.contactEnergyCost + " stored energy; " + civ.name + " holds " + Math.round(civ.energyStored || 0) + "." };
  civ.energyStored -= FEATURE_RULES.contactEnergyCost;
  civ.lastContactSettle = civ.settleCount;
  if (!civ.designs) civ.designs = generateDesigns(civ);
  if (!civ.designs.classes.scout) rollClassDesign(civ, "scout");
  makeShip(civ, "scout", civ.homePlanetId, targetId, "signal");
  const chance = 0.15 + (civ.stage >= 4 ? 0.10 : 0) + (civ.traits.includes("Brokers") ? 0.10 : 0) + FEATURE_RULES.xenoDiplomacyBonus;
  const r = roll === undefined ? drakeRng() : roll;
  if (r < chance) {
    // The route opens the way first contact opens it: an entry
    // in the foreign ledger, mirrored on the other side when
    // the other side is a civilization of its own.
    if (owner && !owner.extinct) {
      if (!civ.foreign.some(f => f.civId === owner.id)) civ.foreign.push({ civId: owner.id, planetId: targetId });
      if (!owner.foreign.some(f => f.civId === civ.id)) owner.foreign.push({ civId: civ.id, planetId: civ.homePlanetId });
    } else if (!civ.foreign.some(f => f.planetId === targetId)) {
      civ.foreign.push({ civId: "wild:" + targetId, planetId: targetId });
    }
    civ.compliance = drakeClamp100(civ.compliance + 5);
    noteDiplomacy(civ);
    drakeEvent(civ.name + " signals " + worldName(targetId) + ", and something answers in kind. A route of words opens.", true);
    // A deliberate signal answered in kind is a first contact
    // like any other (v19): the choice is made from the record.
    activateOrder(civ, "contact");
    if (owner) activateOrder(owner, "contact");
    persistCivs(); persistDrake();
    return { ok: true, outcome: "diplomacy", chance };
  }
  drakeEvent(civ.name + " signals " + worldName(targetId) + ". The dark answers with silence.", false);
  persistCivs(); persistDrake();
  return { ok: true, outcome: "silence", chance };
}

/* ---------- The Orbital Laser, and its Planetary heir ---------- */
const LASER_RULES = {
  range: 200,               // stage px, from the platform
  moonBonus: 1.25,          // an outermost-moon platform reaches further
  planetaryRangeMult: 2.2,  // the Planetary Laser covers neighboring orbits
  cometHeat: 0.22,          // fraction of heat capacity per comet shot
  anomalyHeat: 0.45,        // fraction per anomaly shot (orbital)
  planetaryHeatMult: 2.3,   // the aggressive ratio: planetary heat per shot
  anomalyDamage: 55,        // orbital integrity damage: two shots for a full anomaly
  energyCostComet: 3,
  energyCostAnomaly: 6,
  dissipOrbital: 0.12,      // fraction of capacity shed per window
  dissipPlanetary: 0.07,    // slower relative cooling for the bigger gun
  dissipWindow: 600         // dt units (about 10 seconds)
};
let laserBeams = [];
let laserArm = null;    // planetId whose laser is targeting
let contactArm = null;  // civId whose array is choosing a world
function laserStateFor(civ, planetId) {
  if (!civ.lasers) civ.lasers = {};
  if (!civ.lasers[planetId]) civ.lasers[planetId] = { heat: 0, overheated: false };
  return civ.lasers[planetId];
}
function laserCapacityFor(civ, planetId) {
  // Heat capacity IS the planet's energy generation: a world
  // that makes more power can fire more before it glows.
  return Math.max(20, planetEnergy(planetId, civ).gen);
}
function laserPlatformFor(planetId) {
  const layout = planetLayout(planets, selectedPlanetId, W, H);
  const base = layout[planetId];
  if (!base) return null;
  const ms = moonsOf(planetId);
  if (ms.length) {
    const pos = moonScreenPos(ms[ms.length - 1], layout);
    if (pos) return { x: pos.x, y: pos.y, r: pos.r, fromMoon: true, moonId: ms[ms.length - 1].id };
  }
  return { x: base.x, y: base.y, r: base.r, fromMoon: false, moonId: null };
}
function laserRangeFor(civ, planetId) {
  const plat = laserPlatformFor(planetId);
  let range = LASER_RULES.range;
  if (plat && plat.fromMoon) range *= LASER_RULES.moonBonus;
  if ((civ.laserTier || 1) >= 2) range *= LASER_RULES.planetaryRangeMult;
  return range;
}
/* Fire the laser of the civ managing planetId at a stage-space
   point. Returns null when the click hits nothing (the caller
   lets it fall through), a refusal object with the reason, or
   the shot's outcome. */
function laserFireAt(civ, planetId, point) {
  let target = null;
  for (const c of comets) {
    const sp = unitsToStage(c.ux, c.uy);
    if (Math.hypot(point.x - sp.x, point.y - sp.y) <= 20) { target = { kind: "comet", obj: c, x: sp.x, y: sp.y, rad: 10 }; break; }
  }
  if (!target) for (const an of anomalies) {
    if (an.integrity <= 0) continue;
    const sp = unitsToStage(an.ux, an.uy);
    const rr = an.r * (orbitScale(W, H) || 1);
    if (Math.hypot(point.x - sp.x, point.y - sp.y) <= rr + 12) { target = { kind: "anomaly", obj: an, x: sp.x, y: sp.y, rad: rr }; break; }
  }
  if (!target) return null;
  const st = featureState(civ, planetId, "laser");
  if (!st.ok) { showToast(st.reason); return { ok: false, reason: st.reason }; }
  const plat = laserPlatformFor(planetId);
  if (!plat) return { ok: false, reason: "No platform." };
  if (Math.hypot(plat.x - target.x, plat.y - target.y) > laserRangeFor(civ, planetId) + target.rad) {
    showToast("Out of range. The beam from " + worldName(planetId) + " cannot reach that far.");
    return { ok: false, reason: "out-of-range" };
  }
  const ls = laserStateFor(civ, planetId);
  const cap = laserCapacityFor(civ, planetId);
  if (ls.overheated) { showToast("The laser over " + worldName(planetId) + " is OVERHEATED and cooling."); return { ok: false, reason: "overheated" }; }
  const cost = target.kind === "comet" ? LASER_RULES.energyCostComet : LASER_RULES.energyCostAnomaly;
  if ((civ.energyStored || 0) < cost) { showToast("The shot needs " + cost + " stored energy; " + civ.name + " holds " + Math.round(civ.energyStored || 0) + "."); return { ok: false, reason: "energy" }; }
  civ.energyStored -= cost;
  const tier = civ.laserTier || 1;
  let heatAdd = cap * (target.kind === "comet" ? LASER_RULES.cometHeat : LASER_RULES.anomalyHeat);
  if (tier >= 2) heatAdd *= LASER_RULES.planetaryHeatMult;
  ls.heat = Math.min(cap, ls.heat + heatAdd);
  if (ls.heat >= cap - 0.001) { ls.heat = cap; ls.overheated = true; }
  laserBeams.push({ x1: plat.x, y1: plat.y, x2: target.x, y2: target.y, life: 1, tier });
  let destroyed = false;
  if (target.kind === "comet") {
    destroyed = explodeComet(target.obj, "laser");
  } else {
    target.obj.integrity -= tier >= 2 ? 1000 : LASER_RULES.anomalyDamage;
    if (target.obj.integrity <= 0) {
      anomalies = anomalies.filter(a => a !== target.obj);
      life.anomaliesScrubbed++;
      destroyed = true;
      drakeEvent("The laser of " + civ.name + " unmakes an anomaly over " + worldName(planetId) + ".", false);
      if (typeof syncProgress === "function") syncProgress();
    }
    persistDrake();
  }
  persistCivs();
  renderPlanetInfo();
  return { ok: true, kind: target.kind, destroyed, heat: ls.heat, cap, fromMoon: plat.fromMoon };
}
/* Heat only ever leaves through time. The Planetary Laser
   sheds a smaller fraction of its (larger) heat per window:
   the aggressive ratio cuts both ways. */
function stepLaser(dt) {
  const ts = parseFloat(ui.timescale.value) || 1;
  for (const civ of civs) {
    if (!civ.lasers) continue;
    for (const pid of Object.keys(civ.lasers)) {
      const st = civ.lasers[pid];
      if (!st || st.heat <= 0) continue;
      const cap = laserCapacityFor(civ, pid);
      const rate = cap * ((civ.laserTier || 1) >= 2 ? LASER_RULES.dissipPlanetary : LASER_RULES.dissipOrbital) / LASER_RULES.dissipWindow;
      st.heat = Math.max(0, st.heat - rate * dt * ts);
      if (st.overheated && st.heat < cap * 0.4) st.overheated = false;
    }
  }
  for (const b of laserBeams) b.life -= dt / 26;
  laserBeams = laserBeams.filter(b => b.life > 0);
}
function planetAtPoint(p) {
  const layout = planetLayout(planets, selectedPlanetId, W, H);
  for (const m of moons) { const pos = moonScreenPos(m, layout); if (pos && Math.hypot(p.x - pos.x, p.y - pos.y) <= pos.r + 3) return m; }
  for (const pl of planets) { const pos = layout[pl.id]; if (pos && Math.hypot(p.x - pos.x, p.y - pos.y) <= pos.r) return pl; }
  return null;
}

/* ---------- The Particle Accelerator ---------- */
const HIDDEN_PARTICLES = [
  { id: "graviton", name: "Graviton", glyph: "G", color: "#ffd166", r: 4, mass: 0.8, charge: 0 },
  { id: "tachyon", name: "Tachyon", glyph: "T", color: "#7bf1ff", r: 3, mass: 0.2, charge: 0 },
  { id: "darklet", name: "Darklet", glyph: "D", color: "#5e548e", r: 5, mass: 2.4, charge: 0 },
  { id: "chronon", name: "Chronon", glyph: "C", color: "#f4a261", r: 4, mass: 1.1, charge: 0 },
  { id: "axion", name: "Axion", glyph: "A", color: "#90e0a8", r: 3, mass: 0.5, charge: 0 },
  { id: "gluonx", name: "Gluon X", glyph: "gX", color: "#3ddc84", r: 4, mass: 0.9, charge: 0 }
];
const HIDDEN_BY_ID = {};
for (const hp of HIDDEN_PARTICLES) HIDDEN_BY_ID[hp.id] = hp;
const ACCEL_PARTICLES = [
  { id: "up", name: "Up Quark" }, { id: "down", name: "Down Quark" },
  { id: "qelectron", name: "Electron (field)" }, { id: "qphoton", name: "Photon (field)" },
  { id: "gluon", name: "Gluon" },
  { id: "proton", name: "Proton" }, { id: "neutron", name: "Neutron" },
  { id: "hydrogen", name: "Hydrogen" }, { id: "electron", name: "Electron" },
  { id: "photon", name: "Photon" }, { id: "antiproton", name: "Antiproton" },
  { id: "antielectron", name: "Positron" }, { id: "strange", name: "Strange" }
];
/* Session-only state, on purpose: the unlock set, the stock
   tally, and the ring itself live in memory and die with the
   page. The UI says so in plain words. Nothing hidden is ever
   written to storage. */
const hiddenUnlocked = new Set();
const accelStock = { antimatter: 0, strange: 0 };
let accelSession = null;
let accelSpin = 0;
const accelFx = [];
function hiddenForPair(aId, bId) {
  const key = [aId, bId].sort().join("+");
  const rng = drakeSeededRng("accel:" + key);
  const def = HIDDEN_PARTICLES[Math.floor(rng() * HIDDEN_PARTICLES.length)];
  const center = 34 + Math.floor(rng() * 48);   // beam energy 34..81
  return { def, lo: center - 9, hi: center + 9, key };
}
function revealHidden(def) {
  if (hiddenUnlocked.has(def.id)) return false;
  hiddenUnlocked.add(def.id);
  if (!TYPES[def.id]) TYPES[def.id] = { label: def.name, charge: def.charge, mass: def.mass, r: def.r, color: def.color, anti: null };
  if (!QCOMPONENTS[def.id]) QCOMPONENTS[def.id] = { name: def.name, glyph: def.glyph, color: def.color, r: def.r, mass: def.mass };
  buildBankCats();
  return true;
}
function hiddenBankItems() {
  return [...hiddenUnlocked].map(id => ({ id: "hidden-" + id, name: HIDDEN_BY_ID[id].name, cat: "Hidden", kind: "spawn", type: id, color: HIDDEN_BY_ID[id].color, glyph: HIDDEN_BY_ID[id].glyph }));
}
function enterAccelerator(planetId) {
  const civ = civForPlanet(planetId);
  const st = featureState(civ, planetId, "accelerator");
  if (!st.ok) { showToast(st.reason); return false; }
  accelSession = { civId: civ.id, planetId, cooldown: 0, anim: null };
  accelSpin = 0;
  view = "accelerator";
  closeBank();
  const ov = document.getElementById("accelOverlay");
  if (ov) ov.classList.add("open");
  populateAccelPanel();
  if (typeof updateZoomUI === "function") updateZoomUI();
  return true;
}
function exitAccelerator() {
  const ov = document.getElementById("accelOverlay");
  if (ov) ov.classList.remove("open");
  accelSession = null;
  if (view === "accelerator") view = "planetary";
  if (typeof updateZoomUI === "function") updateZoomUI();
  renderPlanetInfo();
}
function populateAccelPanel() {
  const opts = ACCEL_PARTICLES.map(pt => "<option value='" + pt.id + "'>" + pt.name + "</option>").join("");
  const a = document.getElementById("accelA"), b = document.getElementById("accelB");
  if (a) { a.innerHTML = opts; a.value = "proton"; }
  if (b) { b.innerHTML = opts; b.value = "antiproton"; }
  updateAccelPanel();
}
function updateAccelPanel(resultMsg) {
  const info = document.getElementById("accelInfo");
  const civ = accelSession ? civs.find(c => c.id === accelSession.civId) : null;
  if (info && civ && accelSession) {
    const pe = planetEnergy(accelSession.planetId, civ);
    info.textContent = civ.name + " - " + worldName(accelSession.planetId) +
      " - generation " + Math.round(pe.gen) + " - stored energy " + Math.round(civ.energyStored || 0) +
      (accelSession.cooldown > 0 ? " - ring cycling: " + Math.ceil(accelSession.cooldown / 60) + "s" : " - ring ready");
  }
  const res = document.getElementById("accelResult");
  if (res && typeof resultMsg === "string") res.textContent = resultMsg;
  const found = document.getElementById("accelFound");
  if (found) found.textContent = (hiddenUnlocked.size
    ? "Revealed this sitting: " + [...hiddenUnlocked].map(id => HIDDEN_BY_ID[id].name).join(", ") + ". "
    : "Nothing hidden revealed yet. ") +
    "Collision stock: antimatter " + accelStock.antimatter + ", strange " + accelStock.strange + ".";
  const fire = document.getElementById("accelFire");
  if (fire) fire.disabled = !accelSession || accelSession.cooldown > 0;
}
/* One shot of the ring. Energy below the pair's band makes
   sparks; inside it, the seeded hidden particle shows itself;
   above it, the collision is too violent to hold anything
   new: a shower of the inputs. Every shot costs stored energy
   and starts the ring's cooldown. */
function acceleratorFire(aId, bId, energyVal, roll) {
  if (!accelSession) return { ok: false, reason: "The ring is not open." };
  const civ = civs.find(c => c.id === accelSession.civId);
  const st = featureState(civ, accelSession.planetId, "accelerator");
  if (!st.ok) return { ok: false, reason: st.reason };
  if (accelSession.cooldown > 0) return { ok: false, reason: "The ring is still cycling from the last shot." };
  const energy = Math.max(5, Math.min(100, Math.round(energyVal || 0)));
  const cost = Math.round(energy * FEATURE_RULES.acceleratorCostPerEnergy);
  if ((civ.energyStored || 0) < cost) {
    const msg = "Firing at " + energy + " costs " + cost + " stored energy; " + civ.name + " holds " + Math.round(civ.energyStored || 0) + ".";
    updateAccelPanel(msg);
    return { ok: false, reason: msg };
  }
  civ.energyStored -= cost;
  accelSession.cooldown = FEATURE_RULES.acceleratorCooldown;
  const pair = hiddenForPair(aId, bId);
  const r = roll === undefined ? drakeRng() : roll;
  let outcome, revealed = null, msg;
  if (r < FEATURE_RULES.stockChance) {
    const stockKind = aId.startsWith("anti") || bId.startsWith("anti") ? "antimatter" : "strange";
    accelStock[stockKind]++;
    outcome = "stock";
    msg = "The collision condenses into bank stock: +1 " + stockKind + ".";
  } else if (energy >= pair.lo && energy <= pair.hi) {
    const isNew = revealHidden(pair.def);
    revealed = pair.def;
    outcome = "discovery";
    msg = isNew
      ? "The detectors go quiet, then loud: a " + pair.def.name + " has been seen. It joins the Quantum and Atomic banks for this sitting."
      : "The " + pair.def.name + " shows itself again, right where the band said it would be.";
  } else if (energy > pair.hi) {
    outcome = "shower";
    msg = "Too hot: the collision blows apart into a shower of the inputs. Nothing new survives it.";
  } else {
    outcome = "sparks";
    msg = "Too cold: sparks and a thin shower of the inputs. The ring wanted more energy than that.";
  }
  accelSession.anim = { t: 0, dur: 90, outcome, revealed, collided: false };
  persistCivs();
  updateAccelPanel(msg);
  return { ok: true, outcome, revealed, cost, band: { lo: pair.lo, hi: pair.hi } };
}
function stepAccelerator(dt) {
  const ts = parseFloat(ui.timescale.value) || 1;
  accelSpin += dt * 0.02 * ts;
  if (accelSession) {
    if (accelSession.cooldown > 0) {
      const before = Math.ceil(accelSession.cooldown / 60);
      accelSession.cooldown = Math.max(0, accelSession.cooldown - dt * ts);
      if (Math.ceil(accelSession.cooldown / 60) !== before) updateAccelPanel();
    }
    const an = accelSession.anim;
    if (an) {
      an.t += dt * ts;
      if (!an.collided && an.t >= an.dur * 0.62) {
        an.collided = true;
        const col = an.outcome === "discovery" && an.revealed ? an.revealed.color : an.outcome === "shower" ? "#ffb35e" : "#ffd166";
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * 6.29, s = 0.6 + Math.random() * 2.4;
          accelFx.push({ x: W / 2, y: H / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color: col });
        }
      }
      if (an.t >= an.dur * 1.6) accelSession.anim = null;
    }
  }
  for (const f of accelFx) { f.x += f.vx * dt * ts; f.y += f.vy * dt * ts; f.life -= 0.02 * dt * ts; }
  for (let i = accelFx.length - 1; i >= 0; i--) if (accelFx[i].life <= 0) accelFx.splice(i, 1);
}
function drawAccelerator() {
  paintBackground("quantum");
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.32;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.29); ctx.strokeStyle = "rgba(127,231,255,0.25)"; ctx.lineWidth = 10; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.29); ctx.strokeStyle = "rgba(215,179,106,0.8)"; ctx.lineWidth = 2; ctx.stroke();
  const pulse = 0.7 + 0.3 * Math.sin(accelSpin * 3);
  if (typeof ctx.createRadialGradient === "function") {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 42 * pulse + 10);
    g.addColorStop(0, "rgba(255,240,200,0.9)"); g.addColorStop(1, "rgba(255,180,80,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 52, 0, 6.29); ctx.fill();
  }
  const an = accelSession && accelSession.anim;
  const speed = an ? 1 + (an.t / an.dur) * 2.2 : 1;
  for (const sgn of [0, Math.PI]) {
    const a = accelSpin * speed + sgn;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 6, 0, 6.29);
    ctx.fillStyle = sgn === 0 ? "#7fe7ff" : "#ffb35e"; ctx.fill();
  }
  for (const f of accelFx) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.beginPath(); ctx.arc(f.x, f.y, 2.4, 0, 6.29); ctx.fillStyle = f.color; ctx.fill();
  }
  ctx.globalAlpha = 1;
  let mi = 0;
  for (const id of hiddenUnlocked) {
    const d = HIDDEN_BY_ID[id];
    const a = accelSpin * 0.4 + mi * 1.7;
    const mx = cx + Math.cos(a) * (R + 36), my = cy + Math.sin(a) * (R + 36);
    ctx.beginPath(); ctx.arc(mx, my, d.r + 2, 0, 6.29); ctx.fillStyle = d.color; ctx.fill();
    ctx.fillStyle = "#cfe4ff"; ctx.font = "11px Inter,sans-serif"; ctx.textAlign = "center";
    ctx.fillText(d.name, mx, my - 12); ctx.textAlign = "left";
    mi++;
  }
  ctx.fillStyle = "#f4f7fd"; ctx.font = "bold 16px Inter,sans-serif";
  const civ = accelSession ? civs.find(c => c.id === accelSession.civId) : null;
  ctx.fillText("Particle Accelerator" + (civ ? " - " + civ.name + " over " + worldName(accelSession.planetId) : ""), 16, 28);
  ctx.fillStyle = "#9db0c6"; ctx.font = "12px Inter,sans-serif";
  ctx.fillText("Two beams, one ring, and energies no bank sells. What collides here may not exist anywhere else.", 16, 48);
}

/* ---------- Feature lines + buttons (planet info, civ card) ---------- */
function badgeRowHTML(civ) {
  const ids = Object.keys((civ && civ.badges) || {});
  if (!ids.length) return "";
  return "<div class='ms'>Badges: " + ids.map(id => "<b>" + (BADGE_BY_ID[id] ? BADGE_BY_ID[id].name : id) + "</b> (rev " + civ.badges[id] + ")").join(", ") + "</div>";
}
function featureLinesHTML(civ, planetId) {
  if (!civ || civ.extinct) return "";
  const line = (name, st, extra) => "<div class='ms'>" + name + ": " + (st.active ? "<b>Active</b>" : st.ok ? "<b>Available</b>" : "Dark: " + st.reason) + (extra || "") + "</div>";
  let h = line("Particle Accelerator", featureState(civ, planetId, "accelerator"));
  h += line("Orbital Shipyard", featureState(civ, planetId, "shipyard"));
  h += line("Xenolinguistics Array", featureState(civ, planetId, "xeno"));
  const lz = featureState(civ, planetId, "laser");
  let extra = "";
  if (lz.ok) {
    const cap = laserCapacityFor(civ, planetId);
    extra = " - heat " + Math.round((lz.heat || 0) / Math.max(1, cap) * 100) + "% of capacity" +
      (lz.overheated ? " - OVERHEATED, cooling" : "") +
      " - " + ((civ.laserTier || 1) >= 2 ? "Planetary tier" : "Orbital tier");
  }
  h += line((civ.laserTier || 1) >= 2 ? "Planetary Laser" : "Orbital Laser", lz, extra);
  return h;
}
/* The planet card's Open dropdown (v21, GUI pass 4.10): the
   feature surfaces live behind ONE dropdown on the card, not
   a farm of buttons. The legacy buttons stay in the DOM
   (hidden, in the card's farm span) with their handlers and
   labels untouched; the dropdown mirrors their availability
   and fires the same handlers, so refusal text and behavior
   are the features' own. */
function syncPlanetOpenSel(entries) {
  const sel = document.getElementById("planetOpenSel");
  if (!sel) return;
  sel.innerHTML = "<option value=''>Choose a surface...</option>" + entries.map(en =>
    "<option value='" + en.id + "'>" + en.label + "</option>").join("");
  sel.value = "";
}
function renderFeatureButtons(p) {
  const ids = ["accelBtn", "shipyardBtn", "xenoBtn", "contactBtn", "laserBtn", "workshopBtn"];
  const els = {};
  for (const id of ids) { els[id] = document.getElementById(id); if (els[id]) els[id].style.display = "none"; }
  if (!p) { syncPlanetOpenSel([]); return; }
  const entries = [];
  const show = (id, label) => {
    const e = els[id]; if (e) { e.style.display = ""; e.textContent = label; }
    if (id !== "contactBtn") entries.push({ id, label });
  };
  // The Workshop (v18) belongs to the species line, not only to
  // a founded civ: it opens the revolution the species turns
  // Curious, long before any founding.
  const wtech = techForPlanet(p.id);
  if (wtech && wtech.level >= 1) show("workshopBtn", "Workshop");
  const civ = civForPlanet(p.id);
  if (!civ || civ.extinct) { syncPlanetOpenSel(entries); return; }
  show("accelBtn", "Particle Accelerator");
  const sy = featureState(civ, p.id, "shipyard");
  show("shipyardBtn", "Orbital Shipyard" + (sy.active ? ": On" : "") + (sy.ok ? "" : " (needs: " + sy.reason + ")"));
  const xe = featureState(civ, p.id, "xeno");
  show("xenoBtn", "Xenolinguistics Array" + (xe.active ? ": On" : "") + (xe.ok ? "" : " (needs: " + xe.reason + ")"));
  if (xe.active) show("contactBtn", contactArm === civ.id ? "Signaling: choose a world" : "Signal a World");
  const lz = featureState(civ, p.id, "laser");
  show("laserBtn", ((civ.laserTier || 1) >= 2 ? "Planetary Laser" : "Orbital Laser") +
    (laserArm === p.id ? ": Targeting" : "") + (lz.overheated ? " (overheated)" : "") + (lz.ok ? "" : " (needs: " + lz.reason + ")"));
  show("studioBtn", "Design Studio");
  syncPlanetOpenSel(entries);
}

/* ---------- Dynamic Backgrounds (v17) ----------
   One module, five readers. Every view's sky is derived from
   the state the simulation already keeps: no new simulation,
   only light. paintBackground returns the spec it used, so
   tests (and the Planetary starfield) can read the decision. */
function bgMix(a, b, t) { return hexLerp(a, b, Math.max(0, Math.min(1, t))); }
function backgroundSpec(v) {
  if (v === "macro") {
    const phase = dayPhaseAt(weather.dayT).id;
    const light = phase === "day" ? 1 : phase === "dawn" ? 0.55 : phase === "dusk" ? 0.5 : 0.16;
    const climate = climateAt(W / 2);
    const dayPalettes = {
      temperate: ["#5f9ec9", "#9dc3dd", "#d9e7ec"],
      coastal: ["#4f9fd8", "#93c6e4", "#dceef2"],
      humid: ["#3f7d8c", "#6fa5a8", "#b9d3c8"],
      arid: ["#c2a06b", "#d9bd8a", "#ecdcbc"],
      alpine: ["#8fa9c4", "#c3d2e0", "#e8eef2"]
    };
    let stops = (dayPalettes[climate] || dayPalettes.temperate).map(c => bgMix("#05070f", c, 0.25 + light * 0.75));
    const ev = weather.event;
    let storm = 0;
    if (ev && ["thunderstorm", "lightningstorm", "lightning", "tornado", "hurricane", "windstorm"].includes(ev.kind)) storm = 0.7;
    else if (weather.pattern === "precipitating") storm = 0.5;
    else if (weather.pattern === "overcast") storm = 0.35;
    if (ev && ev.kind === "blizzard") stops = stops.map(c => bgMix(c, "#d7dee8", 0.55));
    else if (storm > 0) stops = stops.map(c => bgMix(c, "#39424f", storm));
    return { stops, phase, climate, storm, light };
  }
  if (v === "particle") {
    const t = (parseFloat(ui.temp.value) || 0) / 100;
    let sp = 0, n = 0;
    for (const p of particles) { if (n >= 40) break; sp += Math.hypot(p.vx, p.vy); n++; }
    const energy = clamp01((n ? sp / n : 0) / 3 * 0.6 + t * 0.55);
    return { stops: [bgMix("#0a1428", "#33122e", energy), bgMix("#0d1b33", "#421a3a", energy), bgMix("#081020", "#1c0b26", energy)], energy };
  }
  if (v === "quantum") {
    const activity = clamp01(0.2 + qpLinks.length * 0.09 + qpGhosts.length * 0.06 + (qpWormhole ? 0.22 : 0) + qpWitnessed.size * 0.04);
    return { stops: [bgMix("#04060d", "#170b2e", activity), bgMix("#070a18", "#1e1240", activity), bgMix("#030409", "#0d0722", activity)], activity };
  }
  if (v === "molecular") {
    const t = (parseFloat(ui.temp.value) || 0) / 100;
    const density = atoms.length ? clamp01(bonds.length / atoms.length) : 0;
    const heat = clamp01(t * 0.6 + density * 0.5);
    return { stops: [bgMix("#07131a", "#2e1a10", heat), bgMix("#0a1e26", "#3a2412", heat), bgMix("#050d12", "#170d08", heat)], heat, density };
  }
  if (v === "cellular") {
    // The living medium (v20): a deep green water whose light
    // is the Sol through water, warming as the star strengthens
    // and souring a little where toxins gather.
    const sol = clamp01(getSol() / 100);
    const tox = clamp01((typeof cellToxins !== "undefined" ? cellToxins.length : 0) / 16);
    return { stops: [bgMix("#04140d", "#0d3320", sol * 0.55), bgMix("#07231a", "#14452a", sol * 0.45), bgMix("#030d08", "#0a2417", sol * 0.3)]
             .map(c => bgMix(c, "#3a2a4a", tox * 0.25)), sol, tox };
  }
  if (v === "planetary") {
    const alive = civs.filter(c => !c.extinct).length;
    const lifeScore = planets.length + moons.length * 0.5 + alive * 2 + Math.min(3, ships.length * 0.15);
    return {
      stops: ["#04060e", bgMix("#060a18", "#0d1440", clamp01(alive * 0.3)), "#03040a"],
      starCount: Math.round(90 + Math.min(120, lifeScore * 9)),
      starAlpha: 0.35 + Math.min(0.3, alive * 0.08),
      lifeScore
    };
  }
  return { stops: ["#080d18", "#080d18", "#05080f"] };
}
function paintBackground(v) {
  const spec = backgroundSpec(v);
  const fade = v !== "planetary" && ui.trails && ui.trails.checked;
  ctx.globalAlpha = fade ? 0.22 : 1;
  if (typeof ctx.createLinearGradient === "function") {
    const g = ctx.createLinearGradient(0, 0, 0, Math.max(1, H));
    g.addColorStop(0, spec.stops[0]);
    g.addColorStop(0.55, spec.stops[1]);
    g.addColorStop(1, spec.stops[2]);
    ctx.fillStyle = g;
  } else ctx.fillStyle = spec.stops[1];
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  return spec;
}

/* ---------- Sol + Weather Phenomena (v9) ----------
   THE SOL is the local star's intensity, one value for the whole
   system, shared by every planet's macro surface and kept on this
   device. It does not replace any system: it leans on them through
   solFactor, speeding ice melt, wet-sand and mud drying, and tree
   growth, and aging still pool water a little faster when fierce.
   In Freeplay the macro Sol slider drives it. In Story the slider
   is locked for the whole run (the star is beyond the player's
   reach); after the Chain of Life opens Planetary, sol changes
   only by painting the star itself with cosmic tools (Part 3).

   WEATHER grows out of the Sol. When enough water has gathered
   and the sol runs hot, pools evaporate: vapor motes rise, gather
   in the sky band, and coalesce into CLOUDS, the first Weather
   Phenomenon. Loaded clouds open the rest of the panel: rain,
   storms, hail, snow, blizzards, tornadoes, hurricanes. A
   phenomenon, once witnessed, can return whenever its conditions
   gather again. Weather state is per macro scene and rides the
   same scene stores and per-planet persistence as the ecosystem. */
const SOL_KEY = "hwgame_sol_v1";
let solValue = 50;
try { const s = parseFloat(localStorage.getItem(SOL_KEY)); if (isFinite(s)) solValue = Math.max(0, Math.min(100, s)); } catch (e) { solValue = 50; }
function getSol() { return solValue; }
function setSol(v) {
  const n = Number(v);
  if (!isFinite(n)) return solValue;
  solValue = Math.max(0, Math.min(100, n));
  try { localStorage.setItem(SOL_KEY, String(solValue)); } catch (e) {}
  updateSolUI();
  return solValue;
}
/* Story rule (Hayden): the player cannot touch the Sol in Story,
   not before Planetary opens and not after. The slider renders
   disabled with the lock note for the whole Story run; the star
   itself, worked from Planetary view, is the only Story lever. */
function solLocked() { return !!storyMode; }
function updateSolUI() {
  if (ui.sol) { ui.sol.value = String(Math.round(solValue)); ui.sol.disabled = solLocked(); }
  if (ui.solVal) ui.solVal.textContent = String(Math.round(solValue));
  if (ui.solLock) {
    ui.solLock.hidden = !storyMode;
    if (storyMode) ui.solLock.textContent = story.planetaryUnlocked
      ? "The star is yours to work, from Planetary view"
      : "The star is beyond your reach";
  }
}
/* Pure: how a sol value scales the world's standing systems. The
   melt curve is the spec's own: x0.4 at sol 0 rising to x2 at sol
   100. Growth runs x0.6 to x1.5 across the same span. Drying runs
   x0.5 to x2. Aging stays exactly 1 at or below the default sol of
   50 and rises only slightly above it, to x1.5 at sol 100. */
function solFactor(kind, sol) {
  const s = Math.max(0, Math.min(100, typeof sol === "number" && isFinite(sol) ? sol : 50));
  switch (kind) {
    case "melt": return 0.4 + 1.6 * (s / 100);
    case "growth": return 0.6 + 0.9 * (s / 100);
    case "dry": return 0.5 + 1.5 * (s / 100);
    case "age": return 1 + Math.max(0, s - 50) / 50 * 0.5;
    case "evap": return s < WEATHER_RULES.evapSolMin ? 0 : (s - WEATHER_RULES.evapSolMin + 1) / (100 - WEATHER_RULES.evapSolMin + 1);
  }
  return 1;
}

const WEATHER_RULES = {
  evapSolMin: 55,        // below this sol, no evaporation at all
  evapPoolMinVol: 3,     // a pool must hold this much water to evaporate
  evapLooseSolMin: 65,   // loose drops evaporate only under a hotter sol...
  evapLooseMin: 6,       // ...and only when at least this many are loose
  evapInterval: 55,      // dt of full-pace heat per point of water lost
  vaporCap: 240,         // rising motes per scene, hard cap
  vaporRise: 0.55,       // mote climb speed scale
  skyBand: 0.18,         // the top 18 percent of the scene is sky
  cloudVaporNeed: 18,    // sky motes that coalesce into one cloud
  cloudMax: 4,
  cloudMoisturePerMote: 0.02,
  eventCheckEvery: 120,  // dt between weather rolls when calm
  strikeRadius: 36,      // a lightning strike's ground reach
  snowSlowMax: 0.45,     // deep snow takes this much of a creature's pace
  flareSol: 90, flareSustain: 1800,   // a fierce star, held, can flare
  freezeSol: 10, freezeSustain: 1200, // a cold star, held, deep-freezes
  starPlasma: 4, starDust: -4, starComet: -10   // cosmic stamps on the star itself
};
/* ---------- Wind (v16) ----------
   Wind is a per-scene state of its own: a direction (dirX,
   -1..1) and a speed (0..~1.6), driven by the pattern machine.
   Fair is calm, Building raises the speed, fronts (pattern
   changes) swing the direction, and gusts ride on top as noise.
   The old scalar weather.wind survives as the speed's mirror,
   so every v9 reader keeps its meaning. High ground feels
   more of it (altitude multiplier). Wind moves clouds, slants
   precipitation, carries vapor, seeds, and leaves, erodes
   dunes downwind, dries pools faster, drags creatures, and
   drives two phenomena outright: the blizzard (snow plus a
   real wind) and the windstorm (a sustained gale in a building
   sky, force only: it breaks nothing but loose things). */
const WIND_RULES = {
  fairTarget: 0.15, buildingTarget: 1.35, overcastTarget: 0.7,
  precipitatingTarget: 0.95, clearingTarget: 0.3,
  riseRate: 0.0016,      // speed approach per dt toward a rising target
  fallRate: 0.0022,      // and toward a falling one
  gustAmp: 0.18,         // noise on top of the base speed
  blizzardWind: 0.6,     // the blizzard's primary driver
  windstormSpeed: 1.2,   // a gale, sustained...
  windstormSustain: 600, // ...for about ten seconds (dt units)
  dragSpeed: 0.9         // creatures feel drag past this
};
function ensureWindState(w) {
  if (!w) return { dirX: 1, dirTarget: 1, speed: 0.3, peak: 0.3, gustT: 0, windstormT: 0 };
  if (!w.windState) {
    const s = typeof w.wind === "number" ? w.wind : 0.3;
    w.windState = { dirX: 1, dirTarget: 1, speed: s, peak: s, gustT: 0, windstormT: 0 };
  }
  return w.windState;
}
function windSpeedOf(w) { const ws = ensureWindState(w || weather); return ws.speed; }
function windDirXOf(w) { const ws = ensureWindState(w || weather); return ws.dirX; }
function windPeakOf(w) { const ws = ensureWindState(w || weather); return Math.max(ws.peak, ws.speed); }
function windAltitudeFactor(x) { return 1 + Math.max(0, altitudeAt(x)) / 120 * 0.8; }
function windDirectionWord(w) {
  const d = windDirXOf(w), s = windSpeedOf(w);
  if (s < 0.08) return "Calm";
  return d >= 0 ? "Eastward" : "Westward";
}
function windStrengthWord(w) {
  const s = windSpeedOf(w);
  return s < 0.25 ? "Still" : s < 0.6 ? "Breeze" : s < 1.05 ? "Strong" : "Gale";
}
/* Dry wind drinks: high speed over a dry sky raises the
   evaporation pace; a wet sky's wind does not. */
function evaporationWindFactor(w) {
  const ws = ensureWindState(w || weather);
  let moisture = 0;
  for (const c of (w || weather).clouds) moisture = Math.max(moisture, c.moisture);
  return 1 + Math.max(0, ws.speed - 0.4) * (1 - moisture) * 0.8;
}
/* Pure: how far a falling drop lands from where it left the
   cloud, given the wind. The slant in the render and the shift
   on the ground are this same number. */
function precipOffsetX(w) { return windDirXOf(w) * windSpeedOf(w) * 14; }
function stepWind(dt) {
  const ws = ensureWindState(weather);
  const targets = { fair: WIND_RULES.fairTarget, building: WIND_RULES.buildingTarget,
                    overcast: WIND_RULES.overcastTarget, precipitating: WIND_RULES.precipitatingTarget,
                    clearing: WIND_RULES.clearingTarget };
  const target = targets[weather.pattern] !== undefined ? targets[weather.pattern] : WIND_RULES.fairTarget;
  const rate = target > ws.speed ? WIND_RULES.riseRate : WIND_RULES.fallRate;
  ws.speed += (target - ws.speed) * Math.min(1, rate * dt * 10);
  // Gusts: noise on top, never below zero, capped at the gale line.
  ws.gustT = (ws.gustT || 0) + dt;
  const gust = Math.sin(ws.gustT * 0.05) * WIND_RULES.gustAmp * 0.5 + (Math.random() - 0.5) * 0.01 * dt;
  ws.speed = Math.max(0, Math.min(1.6, ws.speed + gust * 0.1));
  // Direction eases toward the front's chosen quarter.
  ws.dirX += ((ws.dirTarget || 1) - ws.dirX) * Math.min(1, 0.004 * dt);
  ws.dirX = Math.max(-1, Math.min(1, ws.dirX));
  // The peak remembers the worst of it, decaying slowly: the
  // violent phenomena read the peak, not the instant.
  ws.peak = Math.max(ws.speed, (ws.peak || 0) - dt * 0.0004);
  weather.wind = ws.speed;
  // The windstorm watch: a sustained gale in a building sky.
  if (weather.pattern === "building" && ws.speed >= WIND_RULES.windstormSpeed && !weather.event) {
    ws.windstormT = (ws.windstormT || 0) + dt;
    if (ws.windstormT >= WIND_RULES.windstormSustain) {
      ws.windstormT = 0;
      startWeatherEvent("windstorm", { force: true });
    }
  } else ws.windstormT = Math.max(0, (ws.windstormT || 0) - dt * 0.5);
  return ws;
}
function freshWeather() {
  return { vapor: [], clouds: [], skyVapor: 0, lastVaporX: 0, fx: [],
           event: null, tornado: null, witnessed: {},
           snowCover: 0, wind: 0.3, rainAcc: 0, meltAcc: 0, looseT: 0,
           checkT: 0, solHighT: 0, solLowT: 0, flareCool: 0,
           deepFreeze: false, flashT: 0,
           windState: { dirX: 1, dirTarget: 1, speed: 0.3, peak: 0.3, gustT: 0, windstormT: 0 },
           // Pattern weather (v10): the day clock and the pattern
           // state machine ride the same per-scene weather state.
           pattern: "fair", patternT: 0, dayT: 0 };
}
let weather = freshWeather();
function resetWeatherForTest() { weather = freshWeather(); }

/* ----- Evaporation and vapor ----- */
/* Pure: does this pool evaporate under this sol? It needs both the
   heat (sol at or past the line) and the water (volume at or past
   the line). Either one missing, nothing rises. */
function evaporationApplies(pool, sol) {
  return !!pool && pool.mat === "water" &&
    (typeof sol === "number" ? sol : solValue) >= WEATHER_RULES.evapSolMin &&
    poolBodyCount(pool) >= WEATHER_RULES.evapPoolMinVol;
}
/* Pure: loose single drops evaporate as a crowd, at a higher sol
   and only when enough of them are loose in the scene. */
function looseEvaporationApplies(dropCount, sol) {
  return (typeof sol === "number" ? sol : solValue) >= WEATHER_RULES.evapLooseSolMin &&
    dropCount >= WEATHER_RULES.evapLooseMin;
}
function spawnVapor(x, y, n) {
  for (let i = 0; i < (n || 1); i++) {
    if (weather.vapor.length >= WEATHER_RULES.vaporCap) return;
    weather.vapor.push({ x: x + (Math.random() - 0.5) * 16, y: y - Math.random() * 4,
                         vx: (Math.random() - 0.5) * 0.25, vy: 0.75 + Math.random() * 0.55,
                         seed: Math.random() * 6.28 });
  }
}
/* One point of a pool's water leaves as vapor. Returns the
   volume left (0 means the pool is gone from the world). A
   cluster loses a MEMBER, never a slice of a sphere (v16); a
   legacy volume body loses a point of volume, as it always has. */
function evaporatePoolUnit(b) {
  if (!bodies.includes(b)) return 0;
  life.evaporations++;
  spawnVapor(b.x, b.y - b.r, 3);
  if (b.clusterId && b.clusterSize >= 2 && macroBodyVolume(b) <= 1) {
    const left = b.clusterSize - 1, cid = b.clusterId;
    bodies = bodies.filter(x => x !== b);
    for (const m of bodies) if (m.clusterId === cid) {
      m.clusterSize = left;
      if (left < 2) { m.clusterId = null; m.clusterSize = 1; if (m.form === "pool") m.form = null; }
    }
    if (typeof syncProgress === "function") syncProgress();
    return left;
  }
  b.volume = macroBodyVolume(b) - 1;
  if (b.volume <= 0) { bodies = bodies.filter(x => x !== b); return 0; }
  if (b.volume < 2) { b.form = null; b.r = waterRadius(1); b.mass = MATERIALS.water.mass; }
  else { b.r = waterRadius(b.volume); b.mass = MATERIALS.water.mass * b.volume; }
  if (typeof syncProgress === "function") syncProgress();
  return b.volume;
}
/* Grow a pool by one point of water: a new linked drop beside
   a cluster, or a point of volume on a legacy body (v16). */
function growPoolUnit(p) {
  if (!p) return null;
  if (p.clusterId && p.clusterSize >= 2 && macroBodyVolume(p) <= 1) {
    const b = makeMacroBody("water", wrapWorldX(p.x + p.r * 1.2), Math.max(p.r, p.y - 1), 0, 0);
    b.clusterId = p.clusterId; b.clusterSize = p.clusterSize + 1;
    b.freshAge = poolFreshAge(p); b.clusterFreshAge = b.freshAge; b.form = "pool";
    bodies.push(b);
    for (const m of bodies) if (m.clusterId === p.clusterId) m.clusterSize = b.clusterSize;
    return b;
  }
  p.volume = macroBodyVolume(p) + 1;
  if (p.volume >= 2) p.form = "pool";
  p.r = waterRadius(p.volume); p.mass = MATERIALS.water.mass * p.volume;
  return p;
}
function stepEvaporation(dt, sol) {
  if (sol >= WEATHER_RULES.evapSolMin) {
    const pace = solFactor("evap", sol);
    // One evaporation clock per pool cluster (v16), kept on its
    // representative; the dry wind leans on the pace (v16).
    for (const b of poolRepresentatives(bodies)) {
      if (!evaporationApplies(b, sol)) { b.evapT = 0; continue; }
      // The zone's climate leans on the pace (Climate, v10): arid
      // air drinks faster, humid air holds its water.
      b.evapT = (b.evapT || 0) + dt * pace * climateFactorAt("evap", b.x) * evaporationWindFactor();
      if (b.evapT >= WEATHER_RULES.evapInterval) { b.evapT = 0; evaporatePoolUnit(b); }
    }
  }
  const loose = bodies.filter(b => b.mat === "water" && poolBodyCount(b) < 2);
  if (looseEvaporationApplies(loose.length, sol)) {
    weather.looseT += dt * solFactor("evap", sol);
    if (weather.looseT >= WEATHER_RULES.evapInterval) {
      weather.looseT = 0;
      const drop = loose[0];
      bodies = bodies.filter(b => b !== drop);
      life.evaporations++;
      spawnVapor(drop.x, drop.y - 6, 2);
    }
  } else weather.looseT = 0;
}
/* Vapor rises; what reaches the sky band is gathered. Gathered
   vapor feeds the clouds that exist, and when enough has gathered
   with room in the sky, it coalesces into a new cloud. */
function stepVapor(dt) {
  const skyY = H * WEATHER_RULES.skyBand;
  const keep = [];
  for (const m of weather.vapor) {
    m.y -= WEATHER_RULES.vaporRise * m.vy * dt * 2;
    // Vapor motes travel with the wind before they coalesce (v16).
    m.x += (m.vx + Math.sin(frame * 0.02 + m.seed) * 0.15 + windDirXOf(weather) * windSpeedOf(weather) * 0.3) * dt;
    if (m.y <= skyY) {
      weather.skyVapor++;
      weather.lastVaporX = m.x;
      if (weather.clouds.length) {
        const c = weather.clouds[0];
        // Humid and coastal skies load faster; arid skies shrug
        // vapor off (Climate, v10).
        c.moisture = Math.min(1, c.moisture + WEATHER_RULES.cloudMoisturePerMote * climateFactorAt("moisture", c.x));
      }
    } else keep.push(m);
  }
  weather.vapor = keep;
  if (weather.skyVapor >= WEATHER_RULES.cloudVaporNeed && weather.clouds.length < WEATHER_RULES.cloudMax) {
    weather.skyVapor -= WEATHER_RULES.cloudVaporNeed;
    formCloud(weather.lastVaporX || macroWorldW() / 2);
  }
}
/* A cloud is born: the first Weather Phenomenon, witnessed the
   moment it forms. */
function formCloud(x) {
  // Clouds gather near the altitude band (Terrain, v10): over high
  // ground the sky sits a little lower, closer to the peaks.
  const c = { x: typeof x === "number" ? x : macroWorldW() / 2, y: Math.max(24, H * 0.10 - altitudeAt(typeof x === "number" ? x : macroWorldW() / 2) * 0.12),
              w: 90 + Math.random() * 50, moisture: 0.22,
              drift: (Math.random() - 0.5) * 0.1 };
  weather.clouds.push(c);
  life.cloudsFormed++;
  witnessWeather("clouds");
  if (typeof syncProgress === "function") syncProgress();
  return c;
}

/* ----- The phenomena panel ----- */
const PHENOMENA = [
  { id: "clouds", name: "Clouds", needsText: "vapor rising off gathered water under a strong sol" },
  { id: "rain", name: "Rain", needsText: "a cloud loaded past half its moisture" },
  { id: "thunderstorm", name: "Thunderstorm", needsText: "a heavy cloud under a strong sol" },
  { id: "lightningstorm", name: "Lightning Storm", needsText: "a fierce sol over a gathering cloud" },
  { id: "hail", name: "Hail", needsText: "a loaded cloud in cold air" },
  { id: "snow", name: "Snow", needsText: "a moist cloud in freezing air" },
  { id: "blizzard", name: "Blizzard", needsText: "snow with a violent wind behind it" },
  { id: "windstorm", name: "Windstorm", needsText: "a gale sustained in a building sky: force only, it breaks nothing but loose things" },
  { id: "tornado", name: "Tornado", needsText: "a saturated cloud under a fierce sol: extreme instability" },
  { id: "hurricane", name: "Hurricane", needsText: "a saturated cloud under the fiercest sol, sustained" }
];
const PHENOMENON_BY_ID = {};
for (const p of PHENOMENA) PHENOMENON_BY_ID[p.id] = p;
/* ----- Normal weather patterns (v10) -----
   Weather mostly follows a PATTERN now, not threshold dice. A day
   of about 180 seconds turns through Dawn, Day, Dusk, and Night;
   the phase leans on the pattern machine and on the effective
   temperature (nights cool the air for phenomenon checks, midday
   warms it). The pattern itself walks Fair -> Building ->
   Overcast -> Precipitating -> Clearing -> Fair, driven by cloud
   moisture, the day phase, and the scene's climate wetness.
   Ordinary rain, snow, and hail fall out of the pattern machine.
   The violent phenomena keep their v9 thresholds as an EXTREME
   layer on top (maybeStartWeather, extremes only). */
const WEATHER_DAY_LEN = 10800;   // dt: about 180 s at 60 steps a second
const DAY_PHASES = [
  { id: "dawn",  name: "Dawn",  until: 0.20, tempBias: -1 },
  { id: "day",   name: "Day",   until: 0.55, tempBias: 2 },
  { id: "dusk",  name: "Dusk",  until: 0.75, tempBias: 0 },
  { id: "night", name: "Night", until: 1.01, tempBias: -4 }
];
/* Pure: the phase of the day at a day-clock reading. */
function dayPhaseAt(dayT) {
  const frac = (((dayT || 0) % WEATHER_DAY_LEN) + WEATHER_DAY_LEN) % WEATHER_DAY_LEN / WEATHER_DAY_LEN;
  for (const p of DAY_PHASES) if (frac < p.until) return p;
  return DAY_PHASES[DAY_PHASES.length - 1];
}
const PATTERN_NAMES = { fair: "Fair", building: "Building", overcast: "Overcast",
                        precipitating: "Precipitating", clearing: "Clearing" };
function wettestCloud() {
  let best = null;
  for (const c of weather.clouds) if (!best || c.moisture > best.moisture) best = c;
  return best;
}
function setPattern(p) {
  if (weather.pattern === p) return weather.pattern;
  weather.pattern = p;
  weather.patternT = 0;
  // A front swings the wind (v16): when the sky turns toward
  // building, overcast, or precipitation, the wind picks a new
  // quarter, and eases around to it in stepWind.
  if (p === "building" || p === "overcast" || p === "precipitating") {
    const ws = ensureWindState(weather);
    ws.dirTarget = Math.random() < 0.45 ? -(ws.dirTarget || 1) : (ws.dirTarget || 1);
  }
  return p;
}
/* The pattern's own precipitation: what falls is decided by the
   LOCAL air over the wettest cloud (snow above the snow line,
   hail out of a cold loaded sky, rain otherwise), and the pattern
   machine is the authority, so the start is forced past the
   global predicates the extreme layer still answers to. */
function startPatternPrecipitation() {
  const cloud = wettestCloud();
  if (!cloud) { setPattern("building"); return null; }
  let kind = precipKindAt(cloud.x);
  if (kind === "rain" && parseFloat(ui.temp.value) <= 15 && cloud.moisture >= 0.6) kind = "hail";
  const ev = startWeatherEvent(kind, { force: true });
  if (ev) setPattern("precipitating");
  return ev;
}
/* One pattern step, run while no event owns the sky. Clouds thin
   at night and under fair or clearing skies; by day a building
   sky gathers ambient moisture, faster over wet climates. */
function stepPattern(dt) {
  if (weather.pattern === undefined) { weather.pattern = "fair"; weather.patternT = 0; }
  weather.patternT += dt;
  const phase = dayPhaseAt(weather.dayT || 0);
  for (const c of weather.clouds) {
    if (phase.id === "night") c.moisture = Math.max(0, c.moisture - dt * 0.0006);
    else if (weather.pattern === "fair" || weather.pattern === "clearing") c.moisture = Math.max(0, c.moisture - dt * 0.0003);
    else if (weather.pattern === "building" && phase.id === "day")
      c.moisture = Math.min(1, c.moisture + dt * 0.0002 * sceneWetness());
  }
  const cloud = wettestCloud();
  const moist = cloud ? cloud.moisture : 0;
  switch (weather.pattern) {
    case "fair":
      if (cloud && moist > 0.22) setPattern("building");
      break;
    case "building":
      if (!cloud) setPattern("fair");
      else if (moist >= 0.42) setPattern("overcast");
      else if (weather.patternT > 3600 && moist < 0.3) setPattern("fair");
      break;
    case "overcast":
      if (moist >= 0.55) startPatternPrecipitation();
      else if (moist < 0.28) setPattern("clearing");
      break;
    case "precipitating":
      setPattern("clearing");   // the event ended elsewhere; settle
      break;
    case "clearing":
      if (moist >= 0.5) setPattern("overcast");
      else if (moist < 0.2 || weather.patternT > 900) setPattern("fair");
      break;
  }
  return weather.pattern;
}
function weatherPatternLine() {
  const phase = dayPhaseAt(weather.dayT || 0);
  return "<div class='ms'>Pattern: <b>" + (PATTERN_NAMES[weather.pattern] || "Fair") + "</b> - " +
    phase.name + " of the day cycle</div>";
}

/* The conditions the weather engine reads, gathered in one place:
   the wettest cloud's load, the air temperature, the sol, the
   wind, and the sky's contents. Predicates read only this. tempEff
   is the temperature the day phase makes of the raw one (Pattern
   Weather, v10): nights run cold, midday runs warm. */
function currentConditions() {
  let moisture = 0;
  for (const c of weather.clouds) moisture = Math.max(moisture, c.moisture);
  const temp = parseFloat(ui.temp.value);
  const phase = dayPhaseAt(weather.dayT || 0);
  return { moisture, temp, tempEff: temp + phase.tempBias, sol: solValue,
           wind: windSpeedOf(weather), windPeak: windPeakOf(weather), windDir: windDirXOf(weather),
           clouds: weather.clouds.length, skyVapor: weather.skyVapor,
           pattern: weather.pattern || "fair", phase: phase.id };
}
/* Pure: can this phenomenon happen under these conditions? Every
   threshold is the spec's: moisture, temperature, and sol. The
   temperature read is the effective one when the conditions carry
   it (the live day phase), the raw one otherwise. */
function phenomenonReady(kind, cond) {
  const c = cond || currentConditions();
  const t = c.tempEff !== undefined ? c.tempEff : c.temp;
  switch (kind) {
    case "clouds": return c.clouds > 0;
    case "rain": return c.moisture >= 0.55;
    case "thunderstorm": return c.moisture >= 0.8 && c.sol >= 60;
    case "lightningstorm": return c.sol >= 75 && c.moisture >= 0.4;
    case "hail": return c.moisture >= 0.6 && t <= 25;
    case "snow": return c.moisture >= 0.5 && t <= 10;
    case "blizzard": return c.moisture >= 0.5 && t <= 10 && c.wind >= WIND_RULES.blizzardWind;
    // Wind-peak paths (v16): a sky that has already screamed
    // once needs a little less moisture and sol to do it again.
    // The windPeak falls back to the plain wind when a crafted
    // condition carries no peak, so the v9 thresholds stand.
    case "tornado": return (c.moisture >= 0.85 && c.sol >= 80) ||
      (c.moisture >= 0.8 && c.sol >= 75 && (c.windPeak !== undefined ? c.windPeak : c.wind) >= 1.1);
    case "hurricane": return (c.moisture >= 0.95 && c.sol >= 85) ||
      (c.moisture >= 0.9 && c.sol >= 80 && (c.windPeak !== undefined ? c.windPeak : c.wind) >= 1.3);
    case "windstorm": return c.pattern === "building" && c.wind >= WIND_RULES.windstormSpeed;
  }
  return false;
}
/* locked (conditions absent) / possible (conditions gathering) /
   witnessed (seen in this world, and able to return). */
function weatherStateOf(id) {
  if (weather.witnessed[id]) return "witnessed";
  if (id === "clouds") return (weather.skyVapor > 0 || weather.vapor.length > 0) ? "possible" : "locked";
  return phenomenonReady(id) ? "possible" : "locked";
}
function windLineHTML() {
  const arrow = windSpeedOf(weather) < 0.08 ? "" : (windDirXOf(weather) >= 0 ? " →" : " ←");
  return "<div class='ms'>Wind: <b>" + windDirectionWord(weather) + "</b> - " + windStrengthWord(weather) + arrow + "</div>";
}
function weatherListHTML() {
  return weatherPatternLine() + windLineHTML() + climateListHTML() + PHENOMENA.map(p => {
    const st = weatherStateOf(p.id);
    const tag = st === "witnessed" ? "Witnessed" : (st === "possible" ? "Possible" : "Locked");
    const right = st === "witnessed" ? "Seen in this world; it can return when its conditions gather"
      : st === "possible" ? "The conditions are gathering now"
      : "Needs: " + p.needsText;
    return "<div class='ms " + (st === "witnessed" ? "done" : "") + "'><b>" + tag + "</b> " + p.name + " - " + right + "</div>";
  }).join("");
}
function renderWeatherPanel() {
  const box = document.getElementById("weatherListInfo");
  if (box) box.innerHTML = weatherListHTML();
}
/* First sight of a phenomenon: the witness flags and achievements
   land here, once per world. Storms share one witness flag: any
   true storm proves the sky can turn. */
function witnessWeather(kind) {
  if (weather.witnessed[kind]) return false;
  weather.witnessed[kind] = true;
  if (kind === "clouds") { life.flag_first_cloud = 1; unlock("first-cloud"); }
  else if (kind === "rain") { life.flag_first_rain = 1; unlock("first-rain"); }
  else if (kind === "blizzard") { life.flag_blizzard = 1; unlock("deep-freeze"); }
  else if (kind === "windstorm") { life.flag_windstorm = 1; }
  if (kind === "thunderstorm" || kind === "lightningstorm" || kind === "tornado" || kind === "hurricane") {
    life.flag_storm_witness = 1; unlock("storm-witness");
  }
  renderWeatherPanel();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
/* Is the weather dangerous right now? Creature AI reads this to
   put shelter ahead of every other need. */
function weatherDanger() {
  return !!(weather.event && (weather.event.kind === "blizzard" || weather.event.kind === "tornado" || weather.event.kind === "hurricane")) ||
    windSpeedOf(weather) >= WIND_RULES.windstormSpeed;   // a gale is shelter weather too (v16)
}
/* A creature counts as sheltered while it stands in the footprint
   of a standing shelter (the throttled lifeShelter detection). */
function creatureSheltered(c) {
  return !!lifeShelter && Math.abs(c.x - lifeShelter.x) < 70;
}

/* ----- Events ----- */
const WEATHER_EVENT_DUR = { rain: 600, thunderstorm: 540, lightningstorm: 540, hail: 420,
                            snow: 720, blizzard: 540, tornado: 1500, hurricane: 3000, windstorm: 480 };
const WEATHER_EVENT_CHANCE = { rain: 0.5, thunderstorm: 0.3, lightningstorm: 0.3, hail: 0.3,
                               snow: 0.35, blizzard: 0.25, tornado: 0.12, hurricane: 0.08, windstorm: 0.2 };
const WEATHER_EVENT_ORDER = ["hurricane", "tornado", "thunderstorm", "blizzard", "hail", "snow", "lightningstorm", "rain"];
const WEATHER_EVENT_LINES = {
  rain: "Rain. The clouds let go, and the pools drink deep.",
  thunderstorm: "Thunderstorm. The sky breaks open, loud and bright.",
  lightningstorm: "Lightning storm. The star's temper cracks the sky.",
  hail: "Hail. Ice falls like thrown stones.",
  snow: "Snow. The world goes quiet and white.",
  blizzard: "Blizzard. Wind and whiteout: everything living needs shelter, now.",
  tornado: "Tornado. The sky reaches down and takes hold of the ground.",
  hurricane: "Hurricane. The storm of storms has come to stay a while.",
  windstorm: "Windstorm. No rain, no snow: just the wind, arriving all at once and staying."
};
/* Start an event, if the sky allows it. Tests may force one;
   the engine itself never forces. Starting is what witnesses a
   phenomenon (clouds are witnessed at formation instead). */
function startWeatherEvent(kind, opts) {
  opts = opts || {};
  if (weather.event || !PHENOMENON_BY_ID[kind] || kind === "clouds") return null;
  if (!opts.force && !phenomenonReady(kind)) return null;
  weather.event = { kind, t: 0, dur: WEATHER_EVENT_DUR[kind] || 600,
                    strikeT: 40, precipT: 0, hailT: 0, windDir: Math.random() < 0.5 ? -1 : 1 };
  if (kind === "tornado") {
    const fromLeft = Math.random() < 0.5;
    weather.tornado = { x: fromLeft ? -40 : macroWorldW() + 40, dir: fromLeft ? 1 : -1,
                        speed: (W + 120) / (WEATHER_EVENT_DUR.tornado || 1500) };
  }
  life.weatherEvents++;
  witnessWeather(kind);
  // A tornado or hurricane over a civilization's home world is
  // an impact it must survive the revolution to be honored for
  // (Stormtouched, v17).
  if (kind === "tornado" || kind === "hurricane") noteStormImpact(currentMacroPlanetId);
  showToast(WEATHER_EVENT_LINES[kind] || ("Weather: " + kind));
  if (typeof updateStoryCard === "function") updateStoryCard();
  if (typeof syncProgress === "function") syncProgress();
  return weather.event;
}
/* The EXTREME layer (Pattern Weather, v10): ordinary rain, snow,
   and hail belong to the pattern machine now. What still rolls
   here, rarest first, is the violence: thunderstorms, lightning
   storms, tornadoes, and hurricanes, each on its standing v9
   thresholds, and only while the sky is building or overcast.
   Witnessed phenomena return the same way; witnessing only ever
   happens once. */
const EXTREME_EVENT_ORDER = ["hurricane", "tornado", "thunderstorm", "lightningstorm"];
function maybeStartWeather() {
  if (weather.pattern !== "building" && weather.pattern !== "overcast") return null;
  const cond = currentConditions();
  for (const kind of EXTREME_EVENT_ORDER) {
    if (!phenomenonReady(kind, cond)) continue;
    if (Math.random() < (WEATHER_EVENT_CHANCE[kind] || 0.2)) return startWeatherEvent(kind);
  }
  return null;
}
/* Rain gives the water back: pools grow toward their cap and wash
   fresh again, and when no pool can hold more, the rain gathers a
   new one on the ground. */
function addRainWater() {
  const pools = poolRepresentatives(bodies);
  for (const p of pools) adjustPoolFreshAge(p, -500);
  const growable = pools.filter(p => poolBodyCount(p) < MACRO_RULES.waterMergeMaxVol);
  if (growable.length) {
    const p = growable[Math.floor(Math.random() * growable.length)];
    return growPoolUnit(p);
  }
  weather.rainAcc++;
  if (weather.rainAcc >= 3) {
    weather.rainAcc = 0;
    const b = spawnBody("water", 60 + Math.random() * Math.max(60, macroWorldW() - 120), H - 40, 0, 0);
    b.volume = 2; b.form = "pool"; b.r = waterRadius(2); b.mass = MATERIALS.water.mass * 2; b.freshAge = 0;
    return b;
  }
  return null;
}
/* A lightning strike at a ground point: flash, and the world
   takes the hit. A tree in reach is split into logs and leaves
   (the uproot path), a creature in reach is struck down or near,
   and fused rock in reach fractures the way an extreme impact
   would fracture it. Returns what was hit, for the record. */
function lightningStrike(x) {
  const floorY = groundY(x), R = WEATHER_RULES.strikeRadius;
  flashes.push({ x, y: floorY - 70, r: 26, life: 1 });
  weather.flashT = 6;
  // The strike leaves a plasma core (addition 3): a breath of
  // vapor flash-heated past ionization at the strike point,
  // dangerous and brief.
  if (bodies.length < MAXB) {
    const core = makeMacroBody("vapor", x, Math.max(10, floorY - 26), 0, -0.2);
    depositHeat(core, 430);
    bodies.push(core);
  }
  const out = { x, treeHit: false, creatureHit: false, rockHit: false };
  for (const tr of [...trees]) {
    if (Math.abs(tr.x - x) <= R) { uprootTree(tr, "impact"); out.treeHit = true; break; }
  }
  for (const c of [...creatures]) {
    if (!c.burrowed && Math.abs(c.x - x) <= R) {
      const deaths = [];
      hurtCreature(c, 85, deaths);
      if (deaths.length) killCreature(c, "lightning");
      out.creatureHit = true;
      break;
    }
  }
  for (const b of [...bodies]) {
    if (b.form === "fused" && Math.abs(b.x - x) <= R + 14) {
      bodies = bodies.filter(q => q !== b).concat(fractureBodies(b));
      life.rocksFractured++; life.combinedBreaks++; checkCombinedBreaks();
      out.rockHit = true;
      break;
    }
  }
  return out;
}
/* One hailstone: a small ice body out of the sky. On its way it
   strips leaves off any tree under the fall line and bruises a
   creature standing in the open. The pellet lands as ice. */
function spawnHail(x) {
  const hx = typeof x === "number" ? x : 20 + Math.random() * Math.max(40, macroWorldW() - 40);
  const b = spawnBody("ice", hx, 24, (Math.random() - 0.5) * 0.6, 2.5);
  b.r = 4; b.mass = 0.3; b.hp = 3;
  for (const tr of trees) {
    if (Math.abs(tr.x - hx) < 30 && tr.leaves > 0.05) {
      tr.leaves = Math.max(0, tr.leaves - 0.2);
      spawnBody("leaf", tr.x + (Math.random() - 0.5) * 16, tr.y - 20, (Math.random() - 0.5) * 1.2, 0.4);
      break;
    }
  }
  for (const c of creatures) {
    if (!c.burrowed && Math.abs(c.x - hx) < 20) {
      const deaths = [];
      hurtCreature(c, 2.5, deaths);
      if (deaths.length) killCreature(c, "hail");
      break;
    }
  }
  return b;
}
/* The tornado's work on one step: everything light enough in its
   reach is lifted and flung in the swirl, creatures are battered
   and thrown, and trees standing in its path come up by the roots.
   Shelter logs are bodies: the swirl scatters them like the rest. */
function stepTornado(dt) {
  const tor = weather.tornado;
  if (!tor) return;
  tor.x += tor.dir * tor.speed * dt;
  const ty = groundY(tor.x) - 46, R = 95;
  for (const b of bodies) {
    const dx = b.x - tor.x, dy = b.y - ty, d = Math.hypot(dx, dy);
    if (d === 0 || d >= R) continue;
    const fall = 1 - d / R;
    b.vx += (-dy / d) * 3.0 * fall * dt * 0.35;
    b.vy += (-2.8 * fall - (dx / d) * 0.3) * dt * 0.35;
  }
  const deaths = [];
  for (const c of creatures) {
    if (c.burrowed) continue;
    const d = Math.abs(c.x - tor.x);
    if (d >= 85) continue;
    const fall = 1 - d / 85;
    c.x += tor.dir * 1.6 * fall * dt + (Math.random() - 0.5) * 0.8 * dt;
    hurtCreature(c, 0.05 * dt, deaths);
  }
  for (const d of deaths) killCreature(d, "tornado");
  for (const tr of [...trees]) if (Math.abs(tr.x - tor.x) < 55) uprootTree(tr, "impact");
}
/* Run the active event one step. Each kind does its own work on
   the world; when its time runs out, the sky calms. */
function stepWeatherEvent(dt) {
  const ev = weather.event;
  if (!ev) return null;
  ev.t += dt;
  const kind = ev.kind;
  if (kind === "rain" || kind === "thunderstorm" || kind === "hurricane") {
    ev.precipT += dt;
    const every = kind === "rain" ? 22 : (kind === "thunderstorm" ? 14 : 8);
    if (ev.precipT >= every) { ev.precipT = 0; addRainWater(); }
    const wet = weather.clouds[0];
    if (wet) wet.moisture = Math.max(0.1, wet.moisture - dt * 0.0004);
    pushFx("rain", dt * (kind === "hurricane" ? 3 : 2));
  }
  if (kind === "thunderstorm" || kind === "lightningstorm" || kind === "hurricane") {
    ev.strikeT -= dt;
    const every = kind === "lightningstorm" ? 50 : (kind === "thunderstorm" ? 100 : 170);
    if (ev.strikeT <= 0) {
      ev.strikeT = every;
      const c = weather.clouds[0];
      lightningStrike(c ? c.x + (Math.random() - 0.5) * 220 : Math.random() * macroWorldW());
    }
    if (kind === "lightningstorm") pushFx("rain", dt * 0.4);
  }
  if (kind === "hail") {
    ev.hailT += dt;
    if (ev.hailT >= 14) { ev.hailT = 0; spawnHail(); }
  }
  if (kind === "snow" || kind === "blizzard") {
    weather.snowCover = Math.min(1, weather.snowCover + dt * 0.0009);
    pushFx("snow", dt * (kind === "blizzard" ? 3 : 1.6));
    if (kind === "snow") {
      // Snow gathers wind as it falls; given a violent wind, a
      // snow event turns blizzard while it runs. The wind term
      // is the blizzard's PRIMARY driver now (v16): no wind, no
      // blizzard, however cold the snow.
      const ws = ensureWindState(weather);
      ws.speed = Math.min(1.6, ws.speed + 0.002 * dt); weather.wind = ws.speed;
      if (ws.speed >= WIND_RULES.blizzardWind && Math.random() < 0.01 * dt) {
        weather.event = null;
        return startWeatherEvent("blizzard", { force: true });
      }
    }
  }
  if (kind === "blizzard") {
    weather.wind = Math.min(1, weather.wind + 0.004 * dt);
    const deaths = [];
    for (const c of creatures) {
      if (c.burrowed || creatureSheltered(c)) continue;
      hurtCreature(c, 0.055 * dt, deaths);
    }
    for (const d of deaths) killCreature(d, "blizzard");
  }
  if (kind === "hurricane" || kind === "blizzard") {
    // Violent wind shoves everything light enough to move.
    for (const b of bodies) if (b.mass <= 1 && b.form !== "dune") b.vx += ev.windDir * 0.03 * dt;
  }
  if (kind === "windstorm") {
    // Force only (v16): the windstorm breaks nothing. It strips
    // leaves, scatters loose grains downwind, and shoves light
    // bodies; settled and heavy things simply endure it.
    const dir = windDirXOf(weather), spd = windSpeedOf(weather);
    for (const b of bodies) {
      if (b.settled) continue;
      if (b.mass <= 1.2 && b.form !== "dune") b.vx += dir * 0.05 * dt * bodyMobility(b);
      else if ((b.mat === "sand" || b.mat === "snow") && b.form === null) b.vx += dir * 0.03 * dt;
    }
    ev.hailT += dt;
    if (ev.hailT >= 30) {
      ev.hailT = 0;
      for (const tr of trees) {
        if (tr.leaves > 0.05) {
          tr.leaves = Math.max(0, tr.leaves - 0.15);
          spawnBody("leaf", tr.x + (Math.random() - 0.5) * 16, tr.y - 20, dir * spd * 1.5, 0.3);
          break;
        }
      }
    }
    pushFx("snow", dt * 0.4);   // dust and grit, drawn as pale motes
  }
  if (kind === "tornado") stepTornado(dt);
  if (ev.t >= ev.dur) {
    weather.event = null;
    if (kind === "tornado") weather.tornado = null;
    if (typeof updateStoryCard === "function") updateStoryCard();
    return null;
  }
  return kind;
}
/* Rain and snow visuals: short-lived streaks and motes, spawned
   while events run and stepped here so the drawing stays dumb. */
function pushFx(kindFx, n) {
  const whole = Math.floor(n), frac = n - whole;
  const count = whole + (Math.random() < frac ? 1 : 0);
  for (let i = 0; i < count; i++) {
    if (weather.fx.length > 320) return;
    // Precipitation slants with the wind (v16): the vx below is
    // the slant, and the landing shift is precipOffsetX of the
    // same wind, so the eye and the ground agree.
    weather.fx.push({ kind: kindFx, x: Math.random() * macroWorldW(), y: -6 - Math.random() * 30,
                      vy: kindFx === "rain" ? 9 + Math.random() * 4 : 1.1 + Math.random() * 0.9,
                      vx: kindFx === "rain" ? -1.2 + precipOffsetX(weather) * 0.12 : (Math.random() - 0.5) * 0.8 + precipOffsetX(weather) * 0.06 });
  }
}
function stepFx(dt) {
  const keep = [];
  for (const f of weather.fx) {
    f.y += f.vy * dt * 1.6; f.x += f.vx * dt;
    if (f.y < groundY(f.x) - 1) keep.push(f);
  }
  weather.fx = keep;
}

/* ----- The star pushed too far: flare and deep freeze ----- */
/* Pure: the sustained-extreme state of the sol, read off the
   weather timers. A flare needs the fierce band held; a deep
   freeze is the cold band held. Neither is an instant switch. */
function solExtremeState() {
  return { flareReady: weather.solHighT >= WEATHER_RULES.flareSustain,
           deepFreeze: weather.deepFreeze,
           highT: weather.solHighT, lowT: weather.solLowT };
}
/* A solar flare: the star lashes out. Water boils off every pool
   at once, and creatures caught in the open, neither burrowed nor
   sheltered, burn. Counted among the weather events. */
function solarFlare() {
  life.weatherEvents++;
  for (const b of [...bodies]) {
    if (b.mat !== "water" || macroBodyVolume(b) < 2) continue;
    spawnVapor(b.x, b.y - b.r, 4);
    b.volume = macroBodyVolume(b) - 1;
    life.evaporations++;
    if (b.volume < 2) { b.form = null; b.r = waterRadius(1); b.mass = MATERIALS.water.mass; }
    else { b.r = waterRadius(b.volume); b.mass = MATERIALS.water.mass * b.volume; }
  }
  const deaths = [];
  for (const c of creatures) if (!c.burrowed && !creatureSheltered(c)) hurtCreature(c, 15, deaths);
  for (const d of deaths) killCreature(d, "flare");
  flashes.push({ x: macroWorldW() / 2, y: 36, r: 30, life: 1 });
  showToast("Solar flare. The star lashes the world: water boils off and the exposed burn.");
  if (typeof updateStoryCard === "function") updateStoryCard();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
function stepSolExtremes(dt, sol) {
  if (sol >= WEATHER_RULES.flareSol) { weather.solHighT += dt; weather.solLowT = 0; }
  else if (sol <= WEATHER_RULES.freezeSol) { weather.solLowT += dt; weather.solHighT = 0; }
  else { weather.solHighT = Math.max(0, weather.solHighT - dt); weather.solLowT = Math.max(0, weather.solLowT - dt); }
  weather.flareCool = Math.max(0, (weather.flareCool || 0) - dt);
  if (weather.solHighT >= WEATHER_RULES.flareSustain && weather.flareCool <= 0) {
    solarFlare();
    weather.flareCool = 2400;
  }
  const wasFreeze = weather.deepFreeze;
  weather.deepFreeze = weather.solLowT >= WEATHER_RULES.freezeSustain;
  if (weather.deepFreeze && !wasFreeze) {
    life.weatherEvents++;
    showToast("Deep freeze. The star has gone cold: pools freeze, growth halts, snow gathers.");
    if (typeof updateStoryCard === "function") updateStoryCard();
    if (typeof syncProgress === "function") syncProgress();
  }
  if (weather.deepFreeze) {
    weather.snowCover = Math.min(1, weather.snowCover + dt * 0.0004);
    for (const b of [...bodies]) {
      if (b.mat !== "water") continue;
      b.freezeT = (b.freezeT || 0) + dt * 2;
      if (b.freezeT >= MACRO_RULES.freezeTime) freezeBody(b);
    }
  }
}

/* ----- The weather pass, at the end of every stepMacro ----- */
function stepWeather(dt) {
  const sol = solValue, temp = parseFloat(ui.temp.value);
  // The day turns (Pattern Weather, v10): dawn, day, dusk, night.
  weather.dayT = (weather.dayT || 0) + dt;
  if (weather.pattern === undefined) { weather.pattern = "fair"; weather.patternT = 0; }
  // The wind is the pattern's creature now (v16): stepWind
  // drives speed and direction, mirrors the scalar, and watches
  // for the windstorm's sustained gale.
  stepWind(dt);
  // Rain washes settles loose, slowly (addition 2).
  if (weather.event && (weather.event.kind === "rain" || weather.event.kind === "thunderstorm" || weather.event.kind === "hurricane")) {
    for (const b of bodies) if (b.settled) {
      b.erodeT = (b.erodeT || 0) + dt * 0.5;
      if (b.erodeT >= SETTLE_RULES.rainErodeTime) breakSettle(b);
    }
  }
  stepEvaporation(dt, sol);
  stepVapor(dt);
  // The climates re-derive every few seconds of weather, and at
  // once after the land itself changes (climateT is set to -1 by
  // the terrain tools).
  terrain.climateT = (terrain.climateT === undefined ? -1 : terrain.climateT) + dt;
  if (terrain.climateT < 0 || terrain.climateT >= 240) { terrain.climateT = 0; refreshClimates(); }
  for (const c of weather.clouds) {
    // Clouds ride the wind and gather downwind (v16).
    c.x += (c.drift + windDirXOf(weather) * windSpeedOf(weather) * 0.35 * windAltitudeFactor(c.x)) * dt;
    if (c.x < -c.w) c.x = macroWorldW() + 10;
    if (c.x > macroWorldW() + c.w) c.x = -10;
  }
  const hadEvent = !!weather.event;
  if (weather.event) {
    stepWeatherEvent(dt);
    if (weather.event) weather.pattern = "precipitating";
  } else {
    // The pattern walks while the sky is unowned, and the extreme
    // layer rolls on its own slower clock above it.
    stepPattern(dt);
    weather.checkT += dt;
    if (weather.checkT >= WEATHER_RULES.eventCheckEvery) { weather.checkT = 0; maybeStartWeather(); }
  }
  if (hadEvent && !weather.event) setPattern("clearing");
  // A queued celebration fires the moment the sky is calm
  // (Achievement Weather, v10): one pending, never a chain.
  if (!weather.event && celebrationPending) {
    celebrationPending = false;
    fireCelebration();
  }
  stepFx(dt);
  // Snow melt: warmth or a strong sol takes the cover back, and
  // the meltwater finds the pools.
  if (weather.snowCover > 0 && (temp > 12 || sol > 60)) {
    const melt = Math.min(weather.snowCover, dt * 0.0006 * (1 + sol / 100));
    weather.snowCover -= melt;
    weather.meltAcc += melt * 40;
    if (weather.meltAcc >= 1) {
      weather.meltAcc -= 1;
      const pools = bodies.filter(b => b.mat === "water" && macroBodyVolume(b) < MACRO_RULES.waterMergeMaxVol);
      if (pools.length) {
        const p = pools[0];
        p.volume = macroBodyVolume(p) + 1;
        if (p.volume >= 2) p.form = "pool";
        p.r = waterRadius(p.volume); p.mass = MATERIALS.water.mass * p.volume;
      }
    }
  }
  stepSolExtremes(dt, sol);
  if (weather.flashT > 0) weather.flashT -= dt;
  return weather.event ? weather.event.kind : null;
}

/* ----- Achievement Weather (v10) -----
   When the player earns an achievement, the world marks it: a
   random Weather Phenomenon breaks over the macro world, whatever
   the conditions say. The pick is weighted (rain common, the
   hurricane a one-in-a-hundred sky) and ignores every threshold:
   the cosmos does it anyway. Snow only falls when some cold
   exists in the world; without cold its weight folds into rain.
   The celebration fires into the ACTIVE macro scene when Macro
   is on screen; from any other view it fires into the home
   planet's stored macro scene, so the weather is waiting when
   the player next walks that surface. One celebration per
   achievement: if the sky is already owned by an event, the
   celebration waits as the single pending one and fires when the
   sky calms; celebrations never chain (achievements earned BY a
   celebration's weather queue the same way, one deep at most). */
/* Windstorm joins at low weight in v16, paid for out of rain's
   share so the total stays 101 and every earlier pick boundary
   stands; it sits before the hurricane so the rarest sky keeps
   its exact threshold. */
const CELEBRATION_WEIGHTS = [["rain", 28], ["cloudbloom", 20], ["snow", 15], ["thunderstorm", 15],
                             ["hail", 10], ["lightningstorm", 5], ["blizzard", 3], ["tornado", 2], ["windstorm", 2], ["hurricane", 1]];
let celebrationPending = false, celebrationBusy = false;
/* Pure: can this celebration kind fall in this world right now?
   Only snow asks anything of the world: some cold, somewhere. */
function celebrationEligible(kind, temp) {
  if (kind !== "snow") return true;
  const t = typeof temp === "number" ? temp : parseFloat(ui.temp.value);
  return t <= 15 || weather.snowCover > 0 || (terrain.climates || []).indexOf("alpine") !== -1;
}
/* Pure: the weighted pick. Ineligible kinds drop out and the rest
   renormalize; snow's weight folds into rain when snow cannot
   fall, so the total never changes. */
function pickCelebrationKind(roll, temp) {
  const r = typeof roll === "number" ? roll : Math.random();
  const snowOk = celebrationEligible("snow", temp);
  let total = 0;
  const weights = [];
  for (const [k, w] of CELEBRATION_WEIGHTS) {
    if (k === "snow" && !snowOk) continue;
    const ww = k === "rain" && !snowOk ? w + 15 : w;
    weights.push([k, ww]); total += ww;
  }
  let acc = 0;
  const target = r * total;
  for (const [k, w] of weights) { acc += w; if (target < acc) return k; }
  return weights[weights.length - 1][0];
}
/* The home planet's macro scene, wherever it currently lives: the
   live stash, a sibling planet store, localStorage, or a fresh
   world created for the purpose. Celebrations from other views
   land here. */
function homeMacroScene() {
  if (scenes.macro && currentMacroPlanetId === "home") return scenes.macro;
  if (planetScenes.home) return planetScenes.home;
  const loaded = loadPersistedMacroScene("home");
  if (loaded) { planetScenes.home = loaded; return loaded; }
  const fresh = { bodies: [], flashes: [], trees: [], creatures: [], mutate: false, treeEaten: false,
                  weather: freshWeather(), terrain: freshTerrain() };
  planetScenes.home = fresh;
  return fresh;
}
/* Fire one celebration of the given (or a picked) kind. Returns
   the kind fired, or null when the sky could not take it. */
function fireCelebration(kind) {
  if (celebrationBusy) return null;
  kind = kind || pickCelebrationKind();
  const name = kind === "cloudbloom" ? "Cloud Bloom" : (PHENOMENON_BY_ID[kind] ? PHENOMENON_BY_ID[kind].name : kind);
  celebrationBusy = true;
  life.flag_celebration = 1;
  unlock("world-marks-it");
  celebrationBusy = false;
  if (view === "macro") {
    if (kind === "cloudbloom") {
      // A cloud bloom is an event the weather counter should hear
      // about; event kinds count themselves in startWeatherEvent.
      life.weatherEvents++;
      if (weather.clouds.length < WEATHER_RULES.cloudMax) { formCloud(macroWorldW() / 2 - 60); formCloud(macroWorldW() / 2 + 60); }
      else if (weather.clouds.length) weather.clouds[0].moisture = Math.min(1, weather.clouds[0].moisture + 0.3);
    } else {
      const ev = startWeatherEvent(kind, { force: true });
      if (ev) ev.celebration = true;
    }
    showToast("The world marks your achievement: " + name + "!");
    if (typeof syncProgress === "function") syncProgress();
    return kind;
  }
  // Any other view: the home surface takes the weather instead.
  const home = homeMacroScene();
  if (!home) return null;
  const w = home.weather || (home.weather = freshWeather());
  if (kind === "cloudbloom") {
    life.weatherEvents++;
    for (let i = 0; i < 2 && w.clouds.length < WEATHER_RULES.cloudMax; i++)
      w.clouds.push({ x: macroWorldW() / 2 + (i ? 60 : -60), y: H * 0.10, w: 110, moisture: 0.3, drift: 0.05 });
    w.witnessed.clouds = true;
  } else {
    life.weatherEvents++;
    w.event = { kind, t: 0, dur: WEATHER_EVENT_DUR[kind] || 600,
                strikeT: 40, precipT: 0, hailT: 0, windDir: Math.random() < 0.5 ? -1 : 1, celebration: true };
    if (kind === "tornado") {
      const fromLeft = Math.random() < 0.5;
      w.tornado = { x: fromLeft ? -40 : macroWorldW() + 40, dir: fromLeft ? 1 : -1,
                    speed: (W + 120) / (WEATHER_EVENT_DUR.tornado || 1500) };
    }
    w.witnessed[kind] = true;
  }
  persistMacroScene("home");
  showToast("The world marks your achievement: " + name + "!");
  return kind;
}
/* The unlock hook's other half: fire now, or wait as the one
   pending celebration while an event owns the active sky. */
function celebrate() {
  if (celebrationBusy) return false;
  if (view === "macro" && weather.event) { celebrationPending = true; return false; }
  return !!fireCelebration();
}

/* ----- Star manipulation (Planetary view) -----
   The local star sits at the CENTER of the Planetary system
   (Orbital Mechanics, v12): the planets orbit it. It is drawn at
   a size and glow set by the current sol. Clicking it selects
   it; the info line then reads the star, and cosmic tools
   painted on it move the SOL itself: Plasma feeds the star,
   Cosmic Dust dims it, an Ice Comet strikes it cold. Nebula Gas
   and Ocean Seed do nothing to a star, and neither does the
   Eraser: the info line says so. Sol clamps 0..100, and every
   macro surface in the system feels the change at once. In
   Story this is the ONLY way sol moves, and Story cannot reach
   Planetary at all before the Chain of Life unlock, so the gate
   is structural; the guard below is a second lock. */
let starSelected = false, starIgnoreT = 0;
/* Pure: where the star sits (the system center) and how big it burns. */
function starLayout(w, h, sol) {
  const s = typeof sol === "number" && isFinite(sol) ? Math.max(0, Math.min(100, sol)) : solValue;
  return { x: w / 2, y: h / 2, r: 18 + s * 0.22 };
}
/* Paint the star with a cosmic tool. Returns the new sol, null
   when Story has not unlocked the star, or "ignored" when the
   tool is one a star does not answer to. */
function applyStarTool(tool) {
  if (storyMode && !story.planetaryUnlocked) return null;
  if (tool === "plasma") setSol(solValue + WEATHER_RULES.starPlasma);
  else if (tool === "cosmicdust") setSol(solValue + WEATHER_RULES.starDust);
  else if (tool === "icecomet") setSol(solValue + WEATHER_RULES.starComet);
  else return "ignored";
  renderPlanetInfo();
  return solValue;
}
function drawStar() {
  const st = starLayout(W, H);
  // The sphere dims its star (v19): the more of it stands
  // built, the more of the star's light the system keeps.
  const dim = dysonDimFactor();
  const glowR = st.r * (2.1 + solValue / 55);
  const glow = ctx.createRadialGradient(st.x, st.y, st.r * 0.4, st.x, st.y, glowR);
  glow.addColorStop(0, "rgba(255,214,110," + (0.5 * dim).toFixed(3) + ")");
  glow.addColorStop(1, "rgba(255,150,50,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(st.x, st.y, glowR, 0, 6.29); ctx.fill();
  const g = ctx.createRadialGradient(st.x - st.r * 0.3, st.y - st.r * 0.3, st.r * 0.2, st.x, st.y, st.r);
  g.addColorStop(0, "#fff3b0");
  g.addColorStop(1, solValue >= 75 ? "#ff9a3c" : (solValue <= 20 ? "#d8b25e" : "#f4c95d"));
  ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.29); ctx.fillStyle = g; ctx.fill();
  if (starSelected) {
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r + 8, 0, 6.29);
    ctx.strokeStyle = "#d7b36a"; ctx.lineWidth = 2; ctx.stroke();
  }
  if (starSelected || ui.labels.checked) {
    ctx.fillStyle = starSelected ? "#f4f7fd" : "#9db0c6";
    ctx.font = (starSelected ? "bold 13px" : "11px") + " Inter,sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Local Star", st.x, st.y + st.r + 18);
    ctx.fillStyle = "#9db0c6"; ctx.font = "11px Inter,sans-serif";
    ctx.fillText("Sol " + Math.round(solValue), st.x, st.y + st.r + 34);
    // The sphere's progress rides under the star's name (v19).
    if (dyson.active) {
      ctx.fillStyle = dyson.contested ? "#ff9a6a" : "#9fd8c9"; ctx.font = "11px Inter,sans-serif";
      ctx.fillText("Dyson Accord " + Math.round(dyson.progress) + "%" + (dyson.contested ? " - contested" : ""), st.x, st.y + st.r + 50);
    }
    ctx.textAlign = "left";
  }
}

function resetEcoForTest() {
  trees = []; creatures = [];
  ecoHadCreatures = false; reseedT = 0; shelterT = 0; lifeShelter = null;
  nicheHold = {}; chainFullLatch = false;
  mutateActive = false; ecoTreeEaten = false;
  sentience = freshSentience();
  plantHoldReset();
  weather = freshWeather();
  terrain = freshTerrain();
  celebrationPending = false;
}


/* ---------- Spawning + physics + drawing: Quantum view ---------- */
function spawnQ(type, x, y, vx, vy) {
  if (qparts.length >= MAXQ) qparts.splice(0, qparts.length - MAXQ + 1);
  const t = QCOMPONENTS[type];
  const e = { kind: "comp", type, x, y, vx: vx || 0, vy: vy || 0, r: t.r, mass: t.mass, color: t.color, id: "q" + (qSeq++) + "-" + Math.random() };
  qparts.push(e);
  return e;
}
/* ---------- Sandbox Zoom Ladder + Planetary view (v5) ----------
   A slider pinned at the bottom of the Sandbox screen is a view
   zoom: band 0 Quantum, 1 Atomic, 2 Molecular, 3 Macro,
   4 Planetary. Sliding it reuses switchView, so scenes persist
   exactly as with the View dropdown, and the two stay in sync.
   Freeplay only: Story keeps its locked phase views and hides the
   bar. Planetary is a space scene of planet discs. The selected
   planet is the large one; cosmic bank tools paint its record
   (water, ice, atmosphere, heat, hue); every planet owns a macro
   scene, and zooming from Planetary down to Macro lands on the
   selected planet's surface. Planets persist on this device only
   (localStorage); server sync of planets is out of scope. */
const ZOOM_BANDS = ["quantum", "particle", "molecular", "cellular", "macro", "planetary"];
const ZOOM_LABELS = { quantum: "Quantum", particle: "Atomic", molecular: "Molecular", cellular: "Cellular", macro: "Macro", planetary: "Planetary" };
/* Pure: slider value to band index, clamped to the ladder. Band
   edges are inclusive: a value rounds to its nearest band. */
function zoomBandForValue(v) {
  const n = Math.round(Number(v) || 0);
  return Math.max(0, Math.min(ZOOM_BANDS.length - 1, n));
}
function zoomViewForValue(v) { return ZOOM_BANDS[zoomBandForValue(v)]; }
/* Pure: view name to slider value, or -1 for an unknown view. */
function zoomValueForView(v) { return ZOOM_BANDS.indexOf(v); }

const PLANETS_KEY = "hwgame_planets_v1";
const PLANET_MAX = 6;
const PLANET_PROPS = ["water", "ice", "atmosphere", "heat"];
const PLANET_DEFAULTS = { water: 0.25, ice: 0.1, atmosphere: 0.4, heat: 0.2 };
const PLANET_NAMES = ["Home", "Planet II", "Planet III", "Planet IV", "Planet V", "Planet VI"];
const PLANET_PALETTE = ["#7a6a53", "#8a5a44", "#5f7a52", "#7a5a8c", "#4f6f7a", "#8c7a3a"];
const COSMIC_STEP = 0.04;   // one stamp of a cosmic tool moves a property this much
const COSMIC_DUST_TINT = "#c2a06b";
function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function hexRgb(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbHex(rgb) {
  return "#" + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
/* Pure: blend two hex colors, t from 0 (a) to 1 (b). */
function hexLerp(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b), k = Math.max(0, Math.min(1, t));
  return rgbHex(ca.map((v, i) => v + (cb[i] - v) * k));
}
/* A planet record: identity plus the 0..1 surface properties the
   cosmic tools edit. baseHue is where the Eraser returns the hue. */
function makePlanetRecord(id, name, hue) {
  return { id, name, hue, baseHue: hue,
           water: PLANET_DEFAULTS.water, ice: PLANET_DEFAULTS.ice,
           atmosphere: PLANET_DEFAULTS.atmosphere, heat: PLANET_DEFAULTS.heat,
           terraformed: false,
           // Orbital Mechanics (v12): how many Planet Seeds this
           // world is made of (its macro width follows), and its
           // orbit around the star, assigned by ensureOrbit.
           seedCount: 3, orbit: null,
           // Sentience (v13): the permanent ecosphere lock-in. Set
           // once, never cleared; restored records migrate to false.
           ecosphereLocked: false,
           // The rogue lifecycle (v19): a world whose breakaway
           // went quiet keeps ruins. The planet remains, and can
           // be colonized again; landing clears the marker.
           ruined: false };
}
function planetPropSummary(p) {
  const pct = k => Math.round(clamp01(p[k]) * 100) + "%";
  return "Water " + pct("water") + " - Ice " + pct("ice") + " - Atmosphere " + pct("atmosphere") + " - Heat " + pct("heat");
}
/* Pure: the macro ground tint for a planet's surface. The ground
   leans toward the planet hue, turns water-blue when the planet is
   mostly ocean, and washes white when it is mostly ice. */
function planetGroundTint(p) {
  let g = hexLerp("#3a4658", (p && p.hue) || PLANET_PALETTE[0], 0.55);
  if (p && p.water > 0.5) g = hexLerp(g, "#2b6cb0", (p.water - 0.5) * 1.2);
  if (p && p.ice > 0.5) g = hexLerp(g, "#eaf6ff", (p.ice - 0.5) * 1.4);
  return { ground: g, wash: g };
}
function isTerraform(p) { return !!p && PLANET_PROPS.some(k => clamp01(p[k]) >= 0.9); }
/* Pure: derive a planet's look from a macro world, for the Story
   epilogue (Chain of Life v7). Water is the pools' volume share of
   everything on the surface; ice and heat come from the temperature
   setting's bands (cold worlds freeze, hot worlds burn); the hue
   leans toward soil brown by the soil share of the solids, then
   toward plant green by the trees; atmosphere starts at the
   baseline and rises a little with tree cover. */
function derivePlanetFromMacro(list, treeList, temp) {
  const bs = list || [], ts = treeList || [];
  let waterVol = 0, solids = 0, soil = 0;
  for (const b of bs) {
    if (b.mat === "water") waterVol += macroBodyVolume(b);
    else { solids++; if (b.mat === "soil") soil++; }
  }
  const t = typeof temp === "number" && isFinite(temp) ? temp : 25;
  return {
    hue: hexLerp(hexLerp(PLANET_PALETTE[0], "#6d4c2f", solids ? Math.min(0.7, soil / solids) : 0),
                 "#5f7a52", clamp01(ts.length * 0.08)),
    water: clamp01(waterVol / (waterVol + solids + 6)),
    ice: t < 25 ? clamp01((25 - t) / 25) * 0.9 : 0,
    atmosphere: clamp01(0.4 + Math.min(4, ts.length) * 0.05),
    heat: t > 60 ? clamp01((t - 60) / 40) : 0
  };
}
/* Pure: one stamp of a cosmic tool on a planet record. Properties
   move in COSMIC_STEP increments and clamp to 0..1. The Eraser walks
   every property (and the hue) back toward the planet's defaults.
   Returns the property that changed, or null for an unknown tool. */
function applyCosmicTool(p, tool) {
  if (!p) return null;
  switch (tool) {
    case "cosmicdust":
      p.hue = hexLerp(p.hue, COSMIC_DUST_TINT, 0.25);
      p.water = clamp01(p.water - COSMIC_STEP);
      return "hue";
    case "plasma": p.heat = clamp01(p.heat + COSMIC_STEP); return "heat";
    case "nebulagas": p.atmosphere = clamp01(p.atmosphere + COSMIC_STEP); return "atmosphere";
    case "icecomet":
      p.ice = clamp01(p.ice + COSMIC_STEP);
      p.water = clamp01(p.water + COSMIC_STEP / 2);
      return "ice";
    case "oceanseed": p.water = clamp01(p.water + COSMIC_STEP); return "water";
    case "eraser": case "cosmiceraser": {
      for (const k of PLANET_PROPS) {
        const d = PLANET_DEFAULTS[k] - p[k];
        p[k] = Math.abs(d) <= COSMIC_STEP ? PLANET_DEFAULTS[k] : p[k] + Math.sign(d) * COSMIC_STEP;
      }
      p.hue = hexLerp(p.hue, p.baseHue || p.hue, 0.35);
      return "reset";
    }
  }
  return null;
}
/* ---------- Orbital mechanics (v12) ----------
   The Planetary view is an orrery now: the star sits at the
   center and every planet rides an orbit around it. Planet
   orbits are PARAMETRIC: each record carries { a, angle, ecc,
   peri }, and the angle advances at the Kepler mean motion for
   its radius, quickened near perihelion, so a planet's orbit is
   stable forever by construction. Planet Seeds, below, are the
   true Newtonian bodies: they integrate the star's gravity
   (velocity Verlet) and live or die by it. The gravity constant
   is shared: the circular speed at radius r is sqrt(GM / r),
   and a mid-system orbit takes the better part of a minute. */
const ORBIT_RULES = {
  GM: 110,              // the star's gravitational parameter, units^3 / frame^2
  viewR: 470,           // system units mapped onto the stage's half-extent
  mergeRadius: 15,      // units: seed centers this close combine
  formSeeds: 3,         // a cluster of this many seeds collapses into a planet
  captureRadius: 44,    // units from a planet's center: the encounter zone
  captureSpeed: 1.15,   // relative speed (units/frame) below which an encounter captures
  maxMoons: 3,          // satellites a single planet can hold
  burnTime: 240,        // frames inside the inner band before a seed burns (about 4 s)
  freezeTime: 360,      // frames beyond the outer band before a seed freezes (about 6 s)
  ejectTime: 900,       // further frames frozen before it drifts out of the system
  planetMu: 55          // a planet's gravitational pull, per seed it is made of
};
/* Stage px per system unit at this stage size. */
function orbitScale(w, h) { return (Math.min(w, h) / 2) / ORBIT_RULES.viewR; }
/* Pure: the circular-orbit speed at radius r (system units). */
function orbitCircularSpeed(r) { return Math.sqrt(ORBIT_RULES.GM / Math.max(1, r)); }
/* Pure: the formation band around the star, in system units. A
   stronger sol pushes both edges out: the glare widens and the
   warmth reaches further. */
function formationBand(sol) {
  const s = typeof sol === "number" && isFinite(sol) ? Math.max(0, Math.min(100, sol)) : solValue;
  return { inner: 90 + s * 1.1, outer: 300 + s * 1.6 };
}
/* Give a planet record an orbit if it lacks one: radii spread
   outward by system order, angles scattered deterministically
   by id, so a migrated system never stacks its worlds. */
function ensureOrbit(p, idx) {
  const o = p.orbit;
  if (o && isFinite(o.a) && isFinite(o.angle)) return o;
  const i = typeof idx === "number" ? idx : 0;
  p.orbit = { a: 165 + i * 58,
              angle: i * 2.4 + hash01(p.id) * 1.3,
              ecc: 0.04 + hash01(p.id + ":e") * 0.14,
              peri: hash01(p.id + ":p") * 6.283 };
  return p.orbit;
}
/* How large a planet's disc is drawn: bigger worlds are bigger
   discs, and the selected world swells a little. */
function planetDisplayR(p, selected) {
  const base = 11 + (p.seedCount || 3) * 2.2;
  return selected ? base * 1.45 : base;
}
/* A planet's current place: screen position for drawing and hit
   tests, plus its position in system units for the seed sim. */
function planetOrbitPos(p, w, h, selected) {
  const o = ensureOrbit(p, 0);
  const sc = orbitScale(w, h);
  const rNow = o.a * (1 + o.ecc * Math.cos(o.angle - o.peri));
  const ux = Math.cos(o.angle) * rNow, uy = Math.sin(o.angle) * rNow;
  return { x: w / 2 + ux * sc, y: h / 2 + uy * sc, r: planetDisplayR(p, !!selected), orbitR: rNow, ux, uy };
}
/* A planet's velocity in system units, from its parametric
   orbit: tangential at the Kepler rate, plus the radial drift
   its eccentricity gives it. Seed encounters judge themselves
   against this. */
function planetVelocityUnits(p) {
  const o = ensureOrbit(p, 0);
  const rNow = o.a * (1 + o.ecc * Math.cos(o.angle - o.peri));
  const n = Math.sqrt(ORBIT_RULES.GM / Math.pow(o.a, 3)) * Math.pow(o.a / Math.max(1, rNow), 2);
  const tx = -Math.sin(o.angle), ty = Math.cos(o.angle);
  const dr = -o.a * o.ecc * Math.sin(o.angle - o.peri) * n;
  return { vx: tx * n * rNow + Math.cos(o.angle) * dr, vy: ty * n * rNow + Math.sin(o.angle) * dr };
}
/* Where each planet disc sits: its place on its orbit, right
   now. The selected planet is drawn larger, as before. */
function planetLayout(list, selId, w, h) {
  const out = {};
  (list || []).forEach((p, i) => { ensureOrbit(p, i); out[p.id] = planetOrbitPos(p, w, h, p.id === selId); });
  return out;
}
/* Deterministic 0..1 hash from a string, for stable star fields and
   per-planet surface detail that does not jump between frames. */
function hash01(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

/* Planets state: the array, the selection, and which planet the
   macro view is currently standing on. The home planet's macro
   scene is the existing scenes.macro store, untouched; other
   planets stash theirs in planetScenes (and in localStorage). */
let planets = [makePlanetRecord("home", "Home", PLANET_PALETTE[0])];
let selectedPlanetId = "home";
let currentMacroPlanetId = "home";
let planetSeq = 1;
let planetScenes = {};
/* Moons (v12): small worlds captured out of seeds, recorded like
   planets but with a moonOf parent. They orbit their planet in
   the system view and own a macro surface like any world. */
let moons = [];
let moonSeq = 0;
/* Any world the player can stand on: a planet, or one of its moons. */
function findWorld(id) {
  return planets.find(p => p.id === id) || moons.find(m => m.id === id) || null;
}
function moonsOf(planetId) { return moons.filter(m => m.moonOf === planetId); }
function currentPlanet() { return findWorld(selectedPlanetId) || planets[0]; }
function currentMacroPlanet() { return findWorld(currentMacroPlanetId) || planets[0]; }
function macroSceneKey(planetId) { return "hwgame_scene_macro_" + planetId; }

/* ---------- Planet Seeds: the Newtonian bodies (v12) ----------
   A Planet Seed dropped into the system takes the circular
   velocity for its distance and then lives under real gravity:
   the star's pull, bent by any planet it strays near. Seeds that
   meet combine; a cluster of three or more collapses into a
   planet whose macro world is as wide as its seed count. The
   star is not kind to the careless: inside the formation band a
   seed burns, beyond it a seed freezes and drifts away, and a
   seed that meets a planet slowly becomes its moon, or, coming
   in hot, crashes in and makes the planet grow. */
let seeds = [];
let seedSeq = 0;
const ORBITS_KEY = "hwgame_orbits_v1";
/* The acceleration on a body at (x, y) in system units: the
   star's gravity, plus the pull of any planet it is close to. */
function orbitAccel(x, y, withPlanets) {
  const d2 = x * x + y * y, d = Math.sqrt(d2) || 0.001;
  let ax = -ORBIT_RULES.GM * x / (d2 * d), ay = -ORBIT_RULES.GM * y / (d2 * d);
  if (withPlanets) {
    for (const p of planets) {
      const o = ensureOrbit(p, 0);
      const rNow = o.a * (1 + o.ecc * Math.cos(o.angle - o.peri));
      const dx = Math.cos(o.angle) * rNow - x, dy = Math.sin(o.angle) * rNow - y;
      const dd2 = dx * dx + dy * dy, dd = Math.sqrt(dd2) || 0.001;
      if (dd < 140) {
        const mu = ORBIT_RULES.planetMu * (p.seedCount || 3);
        ax += mu * dx / (dd2 * dd); ay += mu * dy / (dd2 * dd);
      }
    }
  }
  return { ax, ay };
}
/* Velocity Verlet under the star (and, when asked, the planets):
   the integrator the seeds fly on, stable over long hauls. */
function orbitStepBody(b, dt, withPlanets) {
  const n = Math.max(1, Math.ceil(dt / 0.5)), h = dt / n;
  for (let i = 0; i < n; i++) {
    let a = orbitAccel(b.x, b.y, withPlanets);
    b.vx += a.ax * h / 2; b.vy += a.ay * h / 2;
    b.x += b.vx * h; b.y += b.vy * h;
    a = orbitAccel(b.x, b.y, withPlanets);
    b.vx += a.ax * h / 2; b.vy += a.ay * h / 2;
  }
  return b;
}
/* Convert a stage point to system units (star at the origin). */
function stageToUnits(sx, sy) {
  const sc = orbitScale(W, H) || 1;
  return { x: (sx - W / 2) / sc, y: (sy - H / 2) / sc };
}
function unitsToStage(ux, uy) {
  const sc = orbitScale(W, H) || 1;
  return { x: W / 2 + ux * sc, y: H / 2 + uy * sc };
}
/* Drop a Planet Seed at a stage point. It takes the circular
   velocity for its distance, in the system's direction; a flick
   (the player's drag, in stage px) bends that velocity, and a
   test may hand it an exact velocity in units instead. */
function dropSeed(sx, sy, opts) {
  opts = opts || {};
  const u = stageToUnits(sx, sy);
  const r = Math.hypot(u.x, u.y) || 0.001;
  let vx, vy;
  if (typeof opts.vx === "number" && typeof opts.vy === "number") { vx = opts.vx; vy = opts.vy; }
  else {
    const sp = orbitCircularSpeed(r);
    vx = -u.y / r * sp; vy = u.x / r * sp;
    if (opts.flick) { vx += opts.flick.dx * 0.004; vy += opts.flick.dy * 0.004; }
  }
  const s = { id: "seed" + (++seedSeq), x: u.x, y: u.y, vx, vy, count: 1,
              frozen: false, burnT: 0, freezeT: 0, ejectT: 0, capNoted: false };
  seeds.push(s);
  life.seedsPlanted++;
  unlock("seed-planter");
  persistOrbits();
  if (typeof syncProgress === "function") syncProgress();
  return s;
}
/* A seed cluster of three or more becomes a world. The planet
   inherits the cluster's orbit and its seed count, and the
   count is what its macro surface will be sized by. */
function formPlanetFromCluster(seed) {
  const idx = Math.min(planets.length, PLANET_NAMES.length - 1);
  const rec = makePlanetRecord("planet" + (++planetSeq), PLANET_NAMES[idx], PLANET_PALETTE[idx % PLANET_PALETTE.length]);
  rec.seedCount = seed.count;
  const r = Math.hypot(seed.x, seed.y) || 1;
  const vCirc = orbitCircularSpeed(r);
  const radial = (seed.vx * seed.x + seed.vy * seed.y) / r;
  rec.orbit = { a: Math.max(60, r), angle: Math.atan2(seed.y, seed.x),
                ecc: Math.max(0, Math.min(0.3, Math.abs(radial) / Math.max(0.01, vCirc))),
                peri: Math.atan2(seed.y, seed.x) };
  planets.push(rec);
  life.planetsCreated++;
  life.planetsFormed++;
  if (planets.length >= 2) unlock("world-builder");
  if (planets.length >= 5) { life.flag_system_five = 1; unlock("system-of-five"); }
  if (seed.count >= 5) { life.flag_world_forged = 1; unlock("world-forged"); }
  persistPlanets();
  selectPlanet(rec.id);
  showToast(rec.name + " formed from " + seed.count + " seeds, on an orbit of its own.");
  if (typeof syncProgress === "function") syncProgress();
  return rec;
}
/* A slow seed meeting a planet is captured: it becomes a moon,
   a small world of its own circling the planet. */
function captureMoon(seed, planet) {
  const n = moonsOf(planet.id).length;
  const rec = makePlanetRecord("moon" + (++moonSeq), planet.name + " Moon" + (n > 0 ? " " + (n + 1) : ""), hexLerp(planet.hue, "#c9d4e3", 0.45));
  rec.moonOf = planet.id;
  rec.seedCount = seed.count;
  rec.moonAngle = hash01(rec.id) * 6.283;
  moons.push(rec);
  life.moonsFormed++;
  life.flag_moon = 1;
  unlock("moon-maker");
  persistPlanets();
  showToast("A seed settled into orbit around " + planet.name + ": " + rec.name + ".");
  if (typeof syncProgress === "function") syncProgress();
  return rec;
}
/* A fast seed meeting a planet crashes in: the planet absorbs
   its seeds and its world grows. The surface is never reset:
   the scene keeps its bodies and its terrain, and the heightfield
   simply has further to run in the wider world. */
function absorbSeed(seed, planet) {
  planet.seedCount = (planet.seedCount || 3) + seed.count;
  const st = planetScenes[planet.id] || (planet.id === currentMacroPlanetId ? scenes.macro : null);
  if (st) st.worldMult = planetWorldMult(planet.seedCount);
  persistMacroScene(planet.id);
  persistPlanets();
  const sp = unitsToStage(seed.x, seed.y);
  flashes.push({ x: sp.x, y: sp.y, r: 10, life: 1 });
  showToast(planet.name + " absorbed " + (seed.count > 1 ? "a cluster of " + seed.count + " seeds" : "a seed") +
            " and grew. Its world is wider now.");
  if (typeof syncProgress === "function") syncProgress();
}
/* A moon's place on the stage: circling its planet's disc. */
function moonScreenPos(moon, layout) {
  const parent = layout && layout[moon.moonOf];
  if (!parent) return null;
  const sibs = moonsOf(moon.moonOf);
  const idx = Math.max(0, sibs.findIndex(m => m.id === moon.id));
  const dist = parent.r + 13 + idx * 9;
  return { x: parent.x + Math.cos(moon.moonAngle || 0) * dist,
           y: parent.y + Math.sin(moon.moonAngle || 0) * dist,
           r: 6 + (moon.seedCount || 1) * 1.6 };
}
/* One tick of the whole system: planets ride their parametric
   orbits, moons circle, and the seeds fly, meet, and are judged. */
function stepOrbits(dt) {
  const ts = parseFloat(ui.timescale.value) || 1;
  const step = dt * ts;
  planets.forEach((p, i) => {
    const o = ensureOrbit(p, i);
    const rNow = o.a * (1 + o.ecc * Math.cos(o.angle - o.peri));
    const n = Math.sqrt(ORBIT_RULES.GM / Math.pow(o.a, 3)) * Math.pow(o.a / Math.max(1, rNow), 2);
    o.angle += n * step;
    // Drake (v14): revolutions are the civilization clock. The
    // accumulated angle counts them; each wrap settles a year.
    o.total = (o.total || 0) + n * step;
    const revs = Math.floor(o.total / (Math.PI * 2));
    if (revs > (o.revs || 0)) { o.revs = revs; onPlanetRevolution(p); }
  });
  for (const m of moons) m.moonAngle = (m.moonAngle || 0) + step * 0.025;
  if (!seeds.length) return;
  const band = formationBand(solValue);
  const starR = (starLayout(W, H).r || 29) / (orbitScale(W, H) || 1);
  const dead = new Set();
  for (const s of seeds) orbitStepBody(s, step, true);
  // Encounters with planets: capture, crash, or a crowded pass.
  for (const s of seeds) {
    if (s.frozen || dead.has(s)) continue;
    for (const p of planets) {
      const pos = planetOrbitPos(p, W, H, false);
      const d = Math.hypot(s.x - pos.ux, s.y - pos.uy);
      if (d > ORBIT_RULES.captureRadius + (p.seedCount || 3) * 1.5) continue;
      const pv = planetVelocityUnits(p);
      const rel = Math.hypot(s.vx - pv.vx, s.vy - pv.vy);
      if (rel < ORBIT_RULES.captureSpeed) {
        if (moonsOf(p.id).length < ORBIT_RULES.maxMoons) { captureMoon(s, p); dead.add(s); }
        // A planet whose moons are full refuses the capture: the
        // seed sails on, neither moon nor meal.
      } else { absorbSeed(s, p); dead.add(s); }
      break;
    }
  }
  if (dead.size) { seeds = seeds.filter(s => !dead.has(s)); persistOrbits(); }
  // Seeds that meet, combine: counts sum, motion averages by mass.
  for (let i = 0; i < seeds.length; i++) {
    const a = seeds[i];
    if (a.frozen) continue;
    for (let j = seeds.length - 1; j > i; j--) {
      const b = seeds[j];
      if (b.frozen) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) > ORBIT_RULES.mergeRadius + 2 * Math.max(a.count, b.count)) continue;
      const m = a.count + b.count;
      a.x = (a.x * a.count + b.x * b.count) / m; a.y = (a.y * a.count + b.y * b.count) / m;
      a.vx = (a.vx * a.count + b.vx * b.count) / m; a.vy = (a.vy * a.count + b.vy * b.count) / m;
      a.count = m;
      seeds.splice(j, 1);
      const sp = unitsToStage(a.x, a.y);
      flashes.push({ x: sp.x, y: sp.y, r: 6, life: 0.8 });
    }
  }
  // Formation: a cluster of three or more collapses into a world,
  // unless the system already holds all the planets it can.
  for (let i = seeds.length - 1; i >= 0; i--) {
    const s = seeds[i];
    if (s.frozen || s.count < ORBIT_RULES.formSeeds) continue;
    if (planets.length >= PLANET_MAX) {
      if (!s.capNoted) {
        s.capNoted = true;
        showToast("Planet limit reached: " + PLANET_MAX + " planets is the most one system holds. The cluster drifts on, unformed.");
      }
      continue;
    }
    seeds.splice(i, 1);
    formPlanetFromCluster(s);
    persistOrbits();
  }
  // The band judges what is left: burn, freeze, thaw, eject.
  let changed = false;
  for (let i = seeds.length - 1; i >= 0; i--) {
    const s = seeds[i];
    const r = Math.hypot(s.x, s.y);
    const sp = unitsToStage(s.x, s.y);
    if (r < starR + 4) {
      seeds.splice(i, 1); changed = true;
      life.seedsBurned++; life.flag_seed_burned = 1; unlock("casualty-of-the-star");
      flashes.push({ x: sp.x, y: sp.y, r: 14, life: 1 });
      showToast("A seed fell into the star and burned.");
      continue;
    }
    if (s.frozen) {
      if (r <= band.outer) {
        s.frozen = false; s.freezeT = 0; s.ejectT = 0; changed = true;
        showToast("A frozen seed thawed in the star's warmth.");
      } else {
        s.ejectT += step;
        if (s.ejectT > ORBIT_RULES.ejectTime) {
          seeds.splice(i, 1); changed = true;
          showToast("A frozen seed drifted out of the system.");
        }
      }
      continue;
    }
    if (r < band.inner) {
      s.burnT += step;
      if (s.burnT > ORBIT_RULES.burnTime) {
        seeds.splice(i, 1); changed = true;
        life.seedsBurned++; life.flag_seed_burned = 1; unlock("casualty-of-the-star");
        flashes.push({ x: sp.x, y: sp.y, r: 12, life: 1 });
        showToast("A seed burned in the star's glare.");
      }
    } else s.burnT = Math.max(0, s.burnT - step);
    if (r > band.outer) {
      s.freezeT += step;
      if (s.freezeT > ORBIT_RULES.freezeTime) {
        s.frozen = true; s.ejectT = 0; changed = true;
        flashes.push({ x: sp.x, y: sp.y, r: 8, life: 0.8 });
        showToast("A seed froze in the dark beyond the band.");
      }
    } else s.freezeT = Math.max(0, s.freezeT - step);
  }
  if (changed) { persistOrbits(); if (typeof syncProgress === "function") syncProgress(); }
}
function persistPlanets() {
  try { localStorage.setItem(PLANETS_KEY, JSON.stringify({ planets, selectedId: selectedPlanetId, seq: planetSeq })); } catch (e) {}
  persistOrbits();
}
/* Seeds, clusters, and moons ride their own payload (v12): the
   planets key keeps its shape, the orbits key carries the rest
   of the system. */
function persistOrbits() {
  try { localStorage.setItem(ORBITS_KEY, JSON.stringify({ seeds, moons, seedSeq, moonSeq })); } catch (e) {}
}
function loadOrbits() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(ORBITS_KEY) || "null"); } catch (e) { data = null; }
  return data && Array.isArray(data.seeds) && Array.isArray(data.moons) ? data : null;
}
function restoreOrbits() {
  const data = loadOrbits();
  seeds = []; moons = [];
  if (!data) return;
  seeds = data.seeds.filter(s => s && isFinite(s.x) && isFinite(s.y) && isFinite(s.vx) && isFinite(s.vy))
    .map(s => Object.assign({ count: 1, frozen: false, burnT: 0, freezeT: 0, ejectT: 0, capNoted: false }, s));
  moons = data.moons.filter(m => m && m.id && m.moonOf && planets.some(p => p.id === m.moonOf))
    .map(m => Object.assign(makePlanetRecord(m.id, m.name || "Moon", m.hue || PLANET_PALETTE[0]), m));
  seedSeq = typeof data.seedSeq === "number" ? data.seedSeq : seeds.length;
  moonSeq = typeof data.moonSeq === "number" ? data.moonSeq : moons.length;
  if (selectedPlanetId && !findWorld(selectedPlanetId)) selectedPlanetId = "home";
}
function loadPlanets() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(PLANETS_KEY) || "null"); } catch (e) { data = null; }
  if (!data || !Array.isArray(data.planets) || !data.planets.length) return null;
  return data;
}
function restorePlanets() {
  const data = loadPlanets();
  if (!data) { persistPlanets(); return; }
  planets = data.planets.filter(p => p && p.id && p.name).map(p => Object.assign(makePlanetRecord(p.id, p.name, p.hue || PLANET_PALETTE[0]), p));
  if (!planets.length) planets = [makePlanetRecord("home", "Home", PLANET_PALETTE[0])];
  if (!planets.some(p => p.id === "home")) planets.unshift(makePlanetRecord("home", "Home", PLANET_PALETTE[0]));
  // Migration (v12): worlds from before orbits gain a seed count
  // (a standard world is three seeds) and an orbit of their own,
  // spread by their place in the system.
  planets.forEach((p, i) => {
    if (!(typeof p.seedCount === "number" && p.seedCount > 0)) p.seedCount = 3;
    ensureOrbit(p, i);
  });
  selectedPlanetId = planets.some(p => p.id === data.selectedId) ? data.selectedId : "home";
  planetSeq = typeof data.seq === "number" && data.seq >= 1 ? data.seq : planets.length;
  currentMacroPlanetId = "home";
  restoreOrbits();
}
/* Macro scene persistence: bodies are plain data except hp, which is
   Infinity for unbreakable materials; Infinity rides as null. */
function serializeMacroBodies(list) {
  return (list || []).map(b => Object.assign({}, b, { hp: b.hp === Infinity ? null : b.hp }));
}
function deserializeMacroBodies(list) {
  return (list || []).map(b => {
    const body = Object.assign({}, b, { hp: b.hp == null ? Infinity : b.hp });
    if (typeof body.id === "number" && body.id >= bodySeq) bodySeq = body.id + 1;
    return body;
  });
}
/* Ecosystem entities (trees, creatures) are plain JSON-safe data,
   so they ride the same per-planet persistence as the bodies. */
function serializeEco(list) { return JSON.parse(JSON.stringify(list || [])); }
function persistMacroScene(planetId) {
  // While Macro is on screen for this planet, the LIVE globals are
  // the scene (the stash still holds the pre-entry copy), so a
  // persist from inside the view (a terrain edit, a celebration)
  // writes the world as it stands.
  const s = planetId === currentMacroPlanetId && view === "macro"
    ? { bodies, trees, creatures, mutate: mutateActive, treeEaten: ecoTreeEaten, weather, terrain, worldMult, sentience, scrollX: macroScrollX }
    : (planetId === currentMacroPlanetId ? scenes.macro : planetScenes[planetId]);
  if (!s) return;
  try { localStorage.setItem(macroSceneKey(planetId), JSON.stringify({
    bodies: serializeMacroBodies(s.bodies), trees: serializeEco(s.trees), creatures: serializeEco(s.creatures),
    mutate: !!s.mutate, treeEaten: !!s.treeEaten,
    weather: s.weather ? JSON.parse(JSON.stringify(s.weather)) : null,
    terrain: s.terrain ? JSON.parse(JSON.stringify(s.terrain)) : null,
    worldMult: typeof s.worldMult === "number" ? s.worldMult : null,
    scrollX: typeof s.scrollX === "number" ? s.scrollX : null,
    sentience: s.sentience ? JSON.parse(JSON.stringify(s.sentience)) : null
  })); } catch (e) {}
}
function loadPersistedMacroScene(planetId) {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(macroSceneKey(planetId)) || "null"); } catch (e) { data = null; }
  if (!data || !Array.isArray(data.bodies)) return null;
  const ecoTrees = Array.isArray(data.trees) ? data.trees : [];
  const ecoCreatures = Array.isArray(data.creatures) ? data.creatures : [];
  for (const tr of ecoTrees) if (tr.id >= treeSeq) treeSeq = tr.id + 1;
  for (const c of ecoCreatures) if (c.id >= creatureSeq) creatureSeq = c.id + 1;
  return { bodies: deserializeMacroBodies(data.bodies), flashes: [], trees: ecoTrees, creatures: ecoCreatures,
           mutate: !!data.mutate, treeEaten: !!data.treeEaten,
           weather: data.weather ? Object.assign(freshWeather(), data.weather) : null,
           terrain: data.terrain ? normalizeTerrain(data.terrain) : null,
           worldMult: typeof data.worldMult === "number" && data.worldMult > 0 ? data.worldMult : null,
           scrollX: typeof data.scrollX === "number" ? data.scrollX : null,
           sentience: data.sentience ? Object.assign(freshSentience(), data.sentience) : null };
}
function selectPlanet(id) {
  if (!findWorld(id)) return false;
  selectedPlanetId = id;
  starSelected = false;   // choosing a world puts the star down
  lockConfirmId = null;   // a half-armed lock-in never follows the selection (v13)
  persistPlanets();
  renderPlanetInfo();
  return true;
}
function createPlanet() {
  if (planets.length >= PLANET_MAX) return null;
  const idx = Math.min(planets.length, PLANET_NAMES.length - 1);
  const rec = makePlanetRecord("planet" + (++planetSeq), PLANET_NAMES[idx], PLANET_PALETTE[idx % PLANET_PALETTE.length]);
  planets.push(rec);
  ensureOrbit(rec, planets.length - 1);
  life.planetsCreated++;
  if (planets.length >= 2) unlock("world-builder");
  if (planets.length >= 5) { life.flag_system_five = 1; unlock("system-of-five"); }
  persistPlanets();
  selectPlanet(rec.id);
  if (typeof syncProgress === "function") syncProgress();
  return rec;
}
function removePlanet(id) {
  if (id === "home") return false;   // the home planet can never be removed
  const mi = moons.findIndex(m => m.id === id);
  if (mi !== -1) {
    // A moon is removed on its own; its parent keeps its other moons.
    moons.splice(mi, 1);
    delete planetScenes[id];
    try { localStorage.removeItem(macroSceneKey(id)); } catch (e) {}
    if (currentMacroPlanetId === id) {
      currentMacroPlanetId = "home";
      scenes.macro = planetScenes.home || loadPersistedMacroScene("home");
      if (scenes.macro) planetScenes.home = scenes.macro;
      if (view === "macro") loadScene("macro");
    }
    if (selectedPlanetId === id) selectedPlanetId = "home";
    persistPlanets();
    renderPlanetInfo();
    return true;
  }
  const i = planets.findIndex(p => p.id === id);
  if (i === -1) return false;
  planets.splice(i, 1);
  // A planet's moons go with it: their worlds end with their parent.
  for (const m of moonsOf(id)) {
    delete planetScenes[m.id];
    try { localStorage.removeItem(macroSceneKey(m.id)); } catch (e) {}
    if (currentMacroPlanetId === m.id) currentMacroPlanetId = "home";
    if (selectedPlanetId === m.id) selectedPlanetId = "home";
  }
  moons = moons.filter(m => m.moonOf !== id);
  delete planetScenes[id];
  try { localStorage.removeItem(macroSceneKey(id)); } catch (e) {}
  if (currentMacroPlanetId === id) {
    currentMacroPlanetId = "home";
    scenes.macro = planetScenes.home || loadPersistedMacroScene("home");
    if (scenes.macro) planetScenes.home = scenes.macro;
    if (view === "macro") loadScene("macro");
  }
  if (selectedPlanetId === id) selectedPlanetId = "home";
  persistPlanets();
  renderPlanetInfo();
  return true;
}
/* Point the macro view at a planet's own scene store. The outgoing
   planet keeps its scene (in planetScenes and localStorage); the
   incoming planet's scene becomes scenes.macro, which is what
   loadScene("macro") reads. Home is the original store. */
function setMacroPlanet(id) {
  const rec = findWorld(id);
  if (!rec) return false;
  selectPlanet(id);
  if (id === currentMacroPlanetId) return true;
  saveScene();
  planetScenes[currentMacroPlanetId] = scenes.macro;
  persistMacroScene(currentMacroPlanetId);
  currentMacroPlanetId = id;
  scenes.macro = planetScenes[id] || loadPersistedMacroScene(id);
  if (scenes.macro) planetScenes[id] = scenes.macro;
  // The incoming world's width (v12): a scene with its own stamp
  // keeps it (loadScene applies it); a world never visited takes
  // the width its seed count gives it.
  worldMult = planetWorldMult(rec.seedCount);
  persistPlanets();
  if (view === "macro") { loadScene("macro"); updateZoomUI(); }
  return true;
}
/* Zoom-aware view entry: entering Macro from anywhere lands on the
   SELECTED planet's surface; every other view goes straight through
   switchView. Story never calls this (it locks its phase views). */
function goToView(v) {
  if (v === "macro" && view !== "macro") setMacroPlanet(selectedPlanetId);
  switchView(v);
  // Entering a locked world (v13) announces its rule once.
  if (v === "macro" && macroLockedNow()) showToast(LOCKED_REASON);
}
function stepZoom(dir) {
  const cur = zoomValueForView(view);
  const next = Math.max(0, Math.min(ZOOM_BANDS.length - 1, (cur < 0 ? 1 : cur) + dir));
  if (ZOOM_BANDS[next] === view) return;
  if (storyMode) {
    // In Story the ladder opens only for the Chain of Life
    // epilogue, and only between Macro and Planetary: the phase
    // views stay locked. switchView (not goToView) keeps the
    // story's own macro scene, never a planet's surface store.
    if (!story.planetaryUnlocked) return;
    const target = ZOOM_BANDS[next];
    if (target !== "planetary" && target !== "macro") return;
    switchView(target);
    return;
  }
  goToView(ZOOM_BANDS[next]);
}
/* One applied stamp: tool effect, terraform bookkeeping, saving, and
   the info line. The pointer handlers call this, nothing else. */
function applyCosmicStamp(planet, tool) {
  const changed = applyCosmicTool(planet, tool);
  if (!changed) return null;
  if (!planet.terraformed && isTerraform(planet)) {
    planet.terraformed = true;
    life.terraforms++;
    unlock("terraform");
  }
  persistPlanets();
  renderPlanetInfo();
  if (typeof syncProgress === "function") syncProgress();
  return changed;
}
/* ----- The Ecosphere Score and Card (v21) ----- */
/* The score beside the Lock-In button: how close this world
   is to carrying a dawn, and how habitable it is in general.
   Two parts, one number: (a) the seven sentience factors as
   a locked-in fraction, worth 60 of the 100; (b) general
   habitability, worth 40: niche breadth across vegetation
   and creature niches, climate diversity, water presence,
   and foliage cover, each an equal fifth of its part.
   CRITICAL WARNINGS name what is missing and what it blocks:
   no fresh pool, fewer than two climates, no mature trees,
   creature or plant niches below the sentience line, or no
   living creatures. They ride the card AND flag the score
   line itself, and they are computed before any lock-in
   confirm, so the player sees them before the second click. */
function ecosphereReport(planetId) {
  const scene = sceneForPlanet(planetId);
  const conds = sentienceConditions(scene);
  const byId = {};
  for (const c of conds) byId[c.id] = c;
  const met = conds.filter(c => c.ok).length;
  const frac = met / conds.length;
  const ws = nicheWorldState(scene.bodies, scene.trees, scene.creatures);
  const creatureFilled = NICHES.filter(n => scene.creatures.some(c => c.kind !== "sentient" && c.niche === n.id)).length;
  const plantFilled = PLANT_NICHES.filter(n => scene.trees.some(t => t.kind === n.id)).length;
  const climates = climateSetOf(scene);
  const water = ws.freshPools > 0 ? 1 : ws.stagnantPools > 0 ? 0.4 : 0;
  const foliage = Math.min(1, (scene.trees || []).length / 10);
  const habitability = (creatureFilled / NICHES.length + plantFilled / PLANT_NICHES.length +
    climates.size / Object.keys(CLIMATES).length + water + foliage) / 5;
  const score = Math.round(100 * (0.6 * frac + 0.4 * habitability));
  const warnings = [];
  if (!byId["fresh-pool"].ok) warnings.push({ id: "fresh-pool", text: "No fresh pool: creatures cannot drink and the dawn cannot come. Paint water and let it settle fresh." });
  if (climates.size < 2) warnings.push({ id: "climates", text: "Fewer than 2 climates: the world is one-note, and the dawn needs 3. Raise and lower land until altitude bands form." });
  if (!byId["trees"].ok && byId["trees"].have === 0) warnings.push({ id: "trees", text: "No mature trees: there is no shelter and no canopy, and the dawn needs 3 mature trees. Plant seeds and let them grow." });
  if (!byId["creature-niches"].ok) warnings.push({ id: "creature-niches", text: "Creature niches below the sentience line: " + byId["creature-niches"].have + " of " + SENTIENCE_RULES.creatureNiches + " needed filled. A dawn cannot come until the Chain of Life fills out." });
  if (!byId["plant-niches"].ok) warnings.push({ id: "plant-niches", text: "Plant niches below the sentience line: " + byId["plant-niches"].have + " of " + SENTIENCE_RULES.plantNiches + " needed filled. The Fruits of Life must take root before a dawn." });
  if (byId["creatures"].have === 0) warnings.push({ id: "creatures", text: "No living creatures: nothing can evolve here, and the dawn needs " + SENTIENCE_RULES.creatures + " living creatures. Life must dawn in the small before it dawns in the great." });
  const groups = {
    environments: [
      { label: "Fresh pools", count: ws.freshPools, filled: ws.freshPools > 0 },
      { label: "Stagnant pools", count: ws.stagnantPools, filled: ws.stagnantPools > 0 },
      { label: "Soil patches", count: ws.soilPatches, filled: ws.soilPatches > 0 },
      { label: "Remains", count: ws.remains, filled: ws.remains > 0 },
      { label: "Mature trees", count: ws.matureTrees, filled: ws.matureTrees > 0 },
      { label: "Living creatures", count: scene.creatures.length, filled: scene.creatures.length > 0 }
    ],
    climates: Object.keys(CLIMATES).map(id => ({ label: CLIMATES[id].name, count: climates.has(id) ? 1 : 0, filled: climates.has(id) })),
    plants: PLANT_NICHES.map(n => ({ label: n.name, count: scene.trees.filter(t => t.kind === n.id).length, filled: scene.trees.some(t => t.kind === n.id) })),
    creatures: NICHES.map(n => ({ label: n.name, count: scene.creatures.filter(c => c.kind !== "sentient" && c.niche === n.id).length, filled: scene.creatures.some(c => c.kind !== "sentient" && c.niche === n.id) }))
  };
  return { planetId, score, frac, met, total: conds.length, habitability, warnings, groups,
           creatureFilled, plantFilled, climates: climates.size };
}
function ecosphereCardHTML(planetId, precomputed) {
  const rep = precomputed || ecosphereReport(planetId);
  const row = e => "<div class='ms" + (e.filled ? " done" : "") + "'><b>" + (e.filled ? "Present" : "Missing") + "</b> " + e.label + " - " + e.count + "</div>";
  let h = "<h4>Environments</h4>" + rep.groups.environments.map(row).join("");
  h += "<h4>Climates</h4>" + rep.groups.climates.map(row).join("");
  h += "<h4>Vegetation niches (" + rep.plantFilled + " of " + PLANT_NICHES.length + " filled)</h4>" + rep.groups.plants.map(row).join("");
  h += "<h4>Creature niches (" + rep.creatureFilled + " of " + NICHES.length + " filled)</h4>" + rep.groups.creatures.map(row).join("");
  return h;
}
/* The card's ecosphere block: the score beside the Lock-In
   button, the critical flag on the score line itself, the
   warnings in full, and the grouped qualities card. Also
   keeps the card's ONE primary action: exactly one element
   carries the primary treatment at a time. */
function renderEcosphereCard(p) {
  const scoreEl = document.getElementById("ecoScoreLine");
  const flagEl = document.getElementById("ecoWarnFlag");
  const warnEl = document.getElementById("ecoWarnings");
  const cardEl = document.getElementById("ecoCard");
  const enterBtn = document.getElementById("enterSurfaceBtn");
  const lockBtn = document.getElementById("lockEcoBtn");
  if (!scoreEl) return;
  // The card is a report, not an interaction: the climate
  // derivation it reads samples the heightfield, whose lazy
  // point extension would otherwise restamp the live terrain
  // as a side effect of merely LOOKING at the card. Snapshot
  // the point count and put back any points the read grew.
  const pts = terrain && terrain.pts;
  const ptsLen = pts ? pts.length : 0;
  const rep = ecosphereReport(p.id);
  scoreEl.textContent = "Ecosphere score: " + rep.score + "/100 (" + rep.met + " of " + rep.total + " dawn factors locked in)";
  flagEl.textContent = rep.warnings.length ? "⚠ " + rep.warnings.length + " critical gap" + (rep.warnings.length > 1 ? "s" : "") : "";
  warnEl.innerHTML = rep.warnings.map(w => "<div class='eco-warn'>⚠ " + w.text + "</div>").join("");
  cardEl.innerHTML = ecosphereCardHTML(p.id, rep);
  if (pts && pts.length > ptsLen) pts.length = ptsLen;
  if (enterBtn) {
    enterBtn.style.display = p.ecosphereLocked ? "" : "none";
    if (p.ecosphereLocked) enterBtn.classList.add("primary-action"); else enterBtn.classList.remove("primary-action");
  }
  if (lockBtn) { if (!p.ecosphereLocked) lockBtn.classList.add("primary-action"); else lockBtn.classList.remove("primary-action"); }
}

function renderPlanetInfo() {
  const text = document.getElementById("planetInfoText");
  if (!text) return;
  const btn = document.getElementById("removePlanetBtn");
  const lockBtn = document.getElementById("lockEcoBtn");
  // The star, when selected, owns the info line: it reads the
  // star and its sol, or, just after a tool it does not answer
  // to, it says so. A star is never removed, so the button hides.
  if (starSelected) {
    text.textContent = starIgnoreT > 0 ? "The star ignores that." : "Local Star - Sol " + Math.round(solValue) + dysonStarLine();
    if (btn) btn.style.display = "none";
    if (lockBtn) lockBtn.style.display = "none";
    renderFeatureButtons(null);
    // A star has no ecosphere: the card's eco block hides.
    for (const id of ["ecoScoreLine", "ecoWarnFlag", "ecoWarnings", "ecoCard"]) {
      const el = document.getElementById(id);
      if (el) { el.textContent = ""; el.innerHTML = ""; }
    }
    const eb = document.getElementById("enterSurfaceBtn");
    if (eb) eb.style.display = "none";
    renderSentiencePanel();
    renderDrakePanel();
    return;
  }
  const p = currentPlanet();
  if (p.moonOf) {
    const parent = planets.find(x => x.id === p.moonOf);
    text.textContent = p.name + " - Moon of " + (parent ? parent.name : "a lost world") + " - " + planetPropSummary(p);
  } else {
    const n = moonsOf(p.id).length;
    text.textContent = p.name + " - " + planetPropSummary(p) + (n ? " - Moons: " + n : "");
  }
  // Ecosphere lock-in (v13): a locked world says so in its line,
  // and the lock button only ever shows for an unlocked world,
  // armed with its confirm wording after the first click.
  if (p.ecosphereLocked) text.textContent += " - Ecosphere locked";
  // Ruins and the sphere's cold (v19): a ruined world says so,
  // and an uncompensated world names the sol it actually gets.
  if (p.ruined) text.textContent += " - Ruins of a fallen breakaway";
  if (dyson.active && dyson.contested && !dysonCompensated(p.id))
    text.textContent += " - Uncompensated under the contested sphere: effective sol " + Math.round(effectiveSol(p.id));
  // Infrastructure on the planet's own line (v16).
  const pCiv = civForPlanet(p.id);
  if (pCiv && pCiv.infra && pCiv.infra[p.id]) {
    text.textContent += " - Infrastructure " + infraUsed(pCiv.infra[p.id]) + "/" + infraCapacity(p, pCiv.stage);
  }
  if (lockBtn) {
    lockBtn.style.display = p.ecosphereLocked ? "none" : "";
    lockBtn.textContent = lockConfirmId === p.id ? "Confirm lock-in: this cannot be undone" : "Lock In Ecosphere";
  }
  if (btn) btn.style.display = p.id === "home" ? "none" : "";
  renderEcosphereCard(p);
  renderFeatureButtons(p);
  renderSentiencePanel();
  renderDrakePanel();
}
/* Keep the zoom bar, the slider, the dropdown, the planet info line,
   and the macro surface label in agreement with the current state.
   The bar exists only in Freeplay Sandbox: Story hides it. */
function syncZoomBar() {
  const slider = document.getElementById("zoomSlider");
  if (slider) slider.value = String(Math.max(0, zoomValueForView(view)));
  const labels = document.getElementById("zoomLabels");
  if (labels && labels.children) {
    const band = zoomValueForView(view);
    for (let i = 0; i < labels.children.length; i++) {
      if (labels.children[i].classList) labels.children[i].classList.toggle("on", i === band);
    }
  }
}
function updateZoomUI() {
  const bar = document.getElementById("zoomBar");
  // The bar is a Freeplay fixture, with one Story exception: once
  // the Chain of Life is complete (planetaryUnlocked), the epilogue
  // opens the ladder inside Story too.
  if (bar) bar.style.display = (storyMode && !story.planetaryUnlocked) ? "none" : "";
  const info = document.getElementById("planetInfo");
  if (info) info.hidden = !(view === "planetary" && (!storyMode || story.planetaryUnlocked));
  const sl = document.getElementById("surfaceLabel");
  if (sl) {
    const show = view === "macro" && !storyMode;
    sl.style.display = show ? "" : "none";
    if (show) sl.textContent = "Surface: " + currentMacroPlanet().name;
  }
  syncZoomBar();
  if (typeof updateCamUI === "function") updateCamUI();
  if (view === "planetary") renderPlanetInfo();
}

/* Planetary bank: the Cosmic category. The Planet Seed is a brush:
   clicking open space with it lets a seed go into orbit (v12). */
BANK.planetary = [
  { id: "cosmicdust", name: "Cosmic Dust", cat: "Cosmic", glyph: "Du", color: "#c2a06b", kind: "tool", tool: "cosmicdust" },
  { id: "plasma",     name: "Plasma",      cat: "Cosmic", glyph: "Pl", color: "#ff8c42", kind: "tool", tool: "plasma" },
  { id: "nebulagas",  name: "Nebula Gas",  cat: "Cosmic", glyph: "Ng", color: "#b388ff", kind: "tool", tool: "nebulagas" },
  { id: "icecomet",   name: "Ice Comet",   cat: "Cosmic", glyph: "Co", color: "#bfe9ff", kind: "tool", tool: "icecomet" },
  { id: "oceanseed",  name: "Ocean Seed",  cat: "Cosmic", glyph: "Os", color: "#3fa7ff", kind: "tool", tool: "oceanseed" },
  { id: "planetseed", name: "Planet Seed", cat: "Cosmic", glyph: "Sd", color: "#a8e063", kind: "tool", tool: "planetseed" },
  { id: "eraser",     name: "Eraser",      cat: "Cosmic", glyph: "X",  color: "#ff5252", kind: "tool", tool: "cosmiceraser" }
];
BANK_CATS.planetary = ["All", "Cosmic"];
brush.planetary = "oceanseed";
scenes.planetary = null;
restorePlanets();
scenes.macro = loadPersistedMacroScene("home") || scenes.macro;
if (scenes.macro) planetScenes.home = scenes.macro;

/* ---------- Planetary view: drawing + painting ---------- */
let planetSpin = 0;
let planetStars = [], planetStarsKey = "";
function stepPlanetary(dt) {
  planetSpin += dt * 0.06;
  // The star's brush-off message fades; when it does, the info
  // line goes back to reading the star.
  if (starIgnoreT > 0) { starIgnoreT -= dt; if (starIgnoreT <= 0) renderPlanetInfo(); }
  // The system itself moves (v12): orbits advance, seeds fly.
  stepOrbits(dt);
  // A locked world can dawn from orbit (v13): its stored scene
  // rolls while the player watches the system.
  stepSentiencePlanetary(dt);
  // Drake (v14): civilizations fly, trade, fight, and endure,
  // and the sky over them needs tending.
  stepDrake(dt);
  // The Battle Spectacle (v21): a staged battle plays out
  // here, on Planetary time, and its debris outlives it.
  stepBattle(dt);
  stepSpaceDebris(dt);
}
function drawPlanetary() {
  // The starfield is a pre-rendered layer (v17): its density and
  // depth come from the background module's read of system life,
  // and the layer regenerates only when that read changes in
  // bucket, never per frame.
  const spec = paintBackground("planetary");
  const key = W + "x" + H + ":" + spec.starCount;
  if (planetStarsKey !== key) {
    planetStarsKey = key;
    planetStars = [];
    for (let i = 0; i < spec.starCount; i++) {
      planetStars.push({ x: hash01("sx" + i) * W, y: hash01("sy" + i) * H, r: 0.6 + hash01("sr" + i) * 1.4, tw: hash01("st" + i) * 6.28 });
    }
  }
  for (const s of planetStars) {
    ctx.globalAlpha = spec.starAlpha + 0.25 * Math.sin(planetSpin * 2 + s.tw);
    ctx.fillStyle = "#cfe4ff";
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The system itself sits under the camera (v15): the star stays
  // at the logical center of the world; the camera is only a
  // view transform over it, never a change to the world.
  beginCamera("planetary");
  // The formation band (v12): a faint green annulus around the
  // star, as wide as the sol makes it. Seeds live inside it or
  // suffer outside it.
  const band = formationBand(solValue), sc = orbitScale(W, H);
  ctx.beginPath(); ctx.arc(W / 2, H / 2, (band.inner + band.outer) / 2 * sc, 0, 6.29);
  ctx.strokeStyle = "rgba(90,220,140,0.08)"; ctx.lineWidth = Math.max(2, (band.outer - band.inner) * sc); ctx.stroke();
  drawStar();
  drawDysonSwarm();
  const layout = planetLayout(planets, selectedPlanetId, W, H);
  // Orbit rings, drawn faintly under the worlds that ride them.
  ctx.strokeStyle = "rgba(157,176,198,0.16)"; ctx.lineWidth = 1;
  for (const p of planets) {
    ctx.beginPath(); ctx.arc(W / 2, H / 2, ensureOrbit(p, 0).a * sc, 0, 6.29); ctx.stroke();
  }
  const ordered = planets.filter(p => p.id !== selectedPlanetId);
  if (planets.some(p => p.id === selectedPlanetId)) ordered.push(currentPlanet());
  for (const p of ordered) drawPlanetDisc(p, layout[p.id], p.id === selectedPlanetId);
  // Moons circle their planets, small discs of their own.
  for (const m of moons) {
    const pos = moonScreenPos(m, layout);
    if (pos) drawPlanetDisc(m, pos, m.id === selectedPlanetId);
  }
  // Seeds in flight: bright motes, bigger as they cluster, pale
  // when frozen, ember-flecked when the band is burning them.
  for (const s of seeds) {
    const sp = unitsToStage(s.x, s.y);
    const sr = 2.5 + s.count * 1.3;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, sr + 3.5, 0, 6.29);
    ctx.fillStyle = s.frozen ? "rgba(160,210,255,0.18)" : "rgba(168,224,99,0.16)"; ctx.fill();
    ctx.beginPath(); ctx.arc(sp.x, sp.y, sr, 0, 6.29);
    ctx.fillStyle = s.frozen ? "#bcd8f2" : (s.burnT > 0 ? "#ffb35e" : "#a8e063"); ctx.fill();
    if (s.count > 1) {
      ctx.fillStyle = "#0c1410"; ctx.font = "bold 8px Inter,sans-serif"; ctx.textAlign = "center";
      ctx.fillText(String(s.count), sp.x, sp.y + 2.8); ctx.textAlign = "left";
    }
  }
  // Drake (v14): trade threads, ships, anomalies, and comets
  // share the same sky as the worlds.
  drawDrakeSpace(layout);
  // The Battle Spectacle (v21): the staged fight and its
  // debris draw over the same sky.
  drawBattle(ctx);
  drawFlashes();
  endCamera();
}
function drawPlanetDisc(p, pos, selected) {
  if (!pos) return;
  const { x, y, r } = pos;
  // Atmosphere rim glow, scaled by the atmosphere property.
  if (p.atmosphere > 0.02) {
    ctx.beginPath(); ctx.arc(x, y, r + 3 + p.atmosphere * 7, 0, 6.29);
    ctx.strokeStyle = "rgba(127,200,255," + (0.10 + p.atmosphere * 0.38).toFixed(3) + ")";
    ctx.lineWidth = 2 + p.atmosphere * 6; ctx.stroke();
  }
  // Terrain body.
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
  g.addColorStop(0, hexLerp(p.hue, "#ffffff", 0.18));
  g.addColorStop(1, hexLerp(p.hue, "#000000", 0.28));
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fillStyle = g; ctx.fill();
  // Ocean patches, scaled by water coverage.
  if (p.water > 0.02) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.clip();
    ctx.fillStyle = "rgba(43,120,220,0.55)";
    const blobs = 2 + Math.round(p.water * 6);
    for (let i = 0; i < blobs; i++) {
      const bx = x + (hash01(p.id + "wx" + i) - 0.5) * r * 1.5;
      const by = y + (hash01(p.id + "wy" + i) - 0.5) * r * 1.5;
      ctx.beginPath(); ctx.arc(bx, by, r * (0.14 + p.water * 0.22) * (0.6 + hash01(p.id + "wr" + i) * 0.7), 0, 6.29); ctx.fill();
    }
    // Ice caps, scaled by ice coverage.
    if (p.ice > 0.02) {
      ctx.fillStyle = "rgba(240,250,255,0.9)";
      const cap = r * (0.25 + p.ice * 0.55);
      ctx.beginPath(); ctx.arc(x, y - r * 0.92, cap, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y + r * 0.95, cap * 0.8, 0, 6.29); ctx.fill();
    }
    // Volcanic speckles, scaled by heat.
    if (p.heat > 0.02) {
      const dots = Math.round(p.heat * 16);
      ctx.fillStyle = "rgba(255,120,40,0.85)";
      for (let i = 0; i < dots; i++) {
        ctx.beginPath();
        ctx.arc(x + (hash01(p.id + "hx" + i) - 0.5) * r * 1.6, y + (hash01(p.id + "hy" + i) - 0.5) * r * 1.6, 1.6 + hash01(p.id + "hr" + i) * 2.2, 0, 6.29);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  // Rotating highlight arc: a slow shimmer sweeping the limb.
  ctx.beginPath(); ctx.arc(x, y, r * 0.86, planetSpin + hash01(p.id) * 6.28, planetSpin + hash01(p.id) * 6.28 + 0.9);
  ctx.strokeStyle = "rgba(255,255,255,0.13)"; ctx.lineWidth = Math.max(2, r * 0.05); ctx.stroke();
  if (selected) {
    ctx.beginPath(); ctx.arc(x, y, r + 9, 0, 6.29);
    ctx.strokeStyle = "#d7b36a"; ctx.lineWidth = 2; ctx.stroke();
  }
  // Banner (v14): a colonized world carries its civilization's
  // flag. Fresh from a landing, the ceremony plays on the disc;
  // afterward the world keeps a small banner marker beside it,
  // so taken worlds read at a glance.
  const bm = bannerMarkerFor(p);
  if (bm) {
    const age = typeof p.flagRaiseT === "number" ? drakeNow - p.flagRaiseT : Infinity;
    if (age < 260) drawFlagRaise(x, y, r, bm, Math.max(0, age));
    else drawBannerGlyph(x + r + 9, y - r + 4, 5.5, bm.color, bm.glyph);
  }
  // Ruins (v19): a world whose breakaway went quiet keeps the
  // word over its disc until someone lands and clears it.
  if (p.ruined) {
    ctx.fillStyle = "#a8a29a"; ctx.font = "9px Inter,sans-serif"; ctx.textAlign = "center";
    ctx.fillText("ruins", x, y - r - 6);
  }
  ctx.fillStyle = selected ? "#f4f7fd" : "#9db0c6";
  ctx.font = (selected ? "bold 14px" : "11px") + " Inter,sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(p.name, x, y + r + 20);
  if (selected && ui.labels.checked) {
    ctx.fillStyle = "#9db0c6"; ctx.font = "11px Inter,sans-serif";
    ctx.fillText(planetPropSummary(p), x, y + r + 38);
  }
  ctx.textAlign = "left";
}
/* Hit test + one painting stamp at a canvas point. Clicking another
   planet selects it; clicking the selected planet paints it with the
   current cosmic tool. Returns what happened, for tests. */
function planetaryPointer(p, item) {
  // The star first: it hangs apart from the planets, and a click
  // on it selects it; a click on the already-selected star paints
  // it with the current cosmic tool, moving the system sol.
  const st = starLayout(W, H);
  if (Math.hypot(p.x - st.x, p.y - st.y) <= st.r + 6) {
    if (!starSelected) { starSelected = true; renderPlanetInfo(); return "star-selected"; }
    const tool = item && item.tool ? item.tool : null;
    if (!tool || tool === "planetseed") return "star-selected";
    const r = applyStarTool(tool);
    if (r === "ignored") { starIgnoreT = 150; renderPlanetInfo(); return "star-ignored"; }
    if (typeof r === "number") {
      flashes.push({ x: p.x, y: p.y, r: 7, life: 0.9 });
      renderPlanetInfo();
      return "star-painted";
    }
    return "star-selected";
  }
  const layout = planetLayout(planets, selectedPlanetId, W, H);
  // Moons ride close around their planets; they are hit first.
  for (const m of moons) {
    const pos = moonScreenPos(m, layout);
    if (pos && Math.hypot(p.x - pos.x, p.y - pos.y) <= pos.r + 3) {
      if (m.id !== selectedPlanetId) { selectPlanet(m.id); return "selected"; }
      const mtool = item && item.tool ? item.tool : "oceanseed";
      if (mtool === "planetseed") return "selected";
      if (applyCosmicStamp(m, mtool)) {
        flashes.push({ x: p.x, y: p.y, r: 6, life: 0.9 });
        return "painted";
      }
      return "selected";
    }
  }
  for (const pl of planets) {
    const pos = layout[pl.id];
    if (pos && Math.hypot(p.x - pos.x, p.y - pos.y) <= pos.r) {
      if (pl.id !== selectedPlanetId) { selectPlanet(pl.id); return "selected"; }
      const tool = item && item.tool ? item.tool : "oceanseed";
      if (tool === "planetseed") return "selected";
      if (applyCosmicStamp(pl, tool)) {
        flashes.push({ x: p.x, y: p.y, r: 6, life: 0.9 });
        return "painted";
      }
      return "selected";
    }
  }
  // Open space: with the Planet Seed in hand, a click lets one go.
  const tool = item && item.tool ? item.tool : null;
  if (tool === "planetseed") {
    dropSeed(p.x, p.y, null);
    return "seed-dropped";
  }
  return null;
}
function resetPlanetsForTest() {
  // Every outgoing world's persisted scene goes with it (v18):
  // planet ids recycle across resets, and a scene key left
  // behind would dawn the next world that takes the id.
  try {
    for (const p of planets) localStorage.removeItem(macroSceneKey(p.id));
    for (const m of moons) localStorage.removeItem(macroSceneKey(m.id));
    for (const id of Object.keys(planetScenes)) localStorage.removeItem(macroSceneKey(id));
  } catch (e) {}
  planets = [makePlanetRecord("home", "Home", PLANET_PALETTE[0])];
  ensureOrbit(planets[0], 0);
  selectedPlanetId = "home"; currentMacroPlanetId = "home"; planetSeq = 1;
  starSelected = false; starIgnoreT = 0;
  planetScenes = {};
  scenes.macro = null;
  moons = []; moonSeq = 0;
  seeds = []; seedSeq = 0;
  worldMult = 1;
  try { localStorage.removeItem(PLANETS_KEY); localStorage.removeItem(ORBITS_KEY); localStorage.removeItem(macroSceneKey("home")); } catch (e) {}
  resetDrakeForTest();
  persistPlanets();
}
function stepQuantum(dt) {
  const temp = parseFloat(ui.temp.value), ts = parseFloat(ui.timescale.value);
  const cell = 30, grid = new Map();
  const key = (x, y) => Math.floor(x / cell) + ":" + Math.floor(y / cell);
  qparts.forEach((e, i) => { const k = key(e.x, e.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  for (let i = 0; i < qparts.length; i++) {
    const a = qparts[i], cx = Math.floor(a.x / cell), cy = Math.floor(a.y / cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const bucket = grid.get(gx + ":" + gy); if (!bucket) continue;
      for (const j of bucket) {
        if (j <= i) continue;
        const b = qparts[j];
        if (Math.hypot(b.x - a.x, b.y - a.y) < a.r + b.r) bouncePair(a, b, 0.6);
      }
    }
  }
  const jit = temp * 0.005;
  for (const e of qparts) {
    if (e.type === "qphoton") {
      const sp = Math.hypot(e.vx, e.vy) || 1;
      e.vx = e.vx / sp * 3; e.vy = e.vy / sp * 3;
    } else {
      e.vx += (Math.random() - 0.5) * jit * 16 * dt;
      e.vy += (Math.random() - 0.5) * jit * 16 * dt;
      const damp = e.kind === "product" ? 0.998 : 0.996;
      e.vx *= damp; e.vy *= damp;
    }
    e.x += e.vx * dt * ts * 1.6; e.y += e.vy * dt * ts * 1.6;
    if (e.x < e.r) { e.x = e.r; e.vx = Math.abs(e.vx); } if (e.x > W - e.r) { e.x = W - e.r; e.vx = -Math.abs(e.vx); }
    if (e.y < e.r) { e.y = e.r; e.vy = Math.abs(e.vy); } if (e.y > H - e.r) { e.y = H - e.r; e.vy = -Math.abs(e.vy); }
  }
  let guard = 0, plan = null;
  while (guard++ < 4 && (plan = findCombine(qparts))) {
    qparts = applyCombine(qparts, plan);
    flashes.push({ x: plan.x, y: plan.y, r: 5, life: 1 });
    onQuantumProduct(plan.product, plan.gluon);
  }
}
function drawQuantum() {
  drawBackground("quantum");
  beginCamera("quantum");
  drawFlashes();
  for (const e of qparts) {
    const qw = densityWash(e, "quantum");
    if (qw.ghosted) {
      // Ghosted (Density lens, v19): washed toward the field's
      // own background, softened wide, faded toward the floor.
      // The particle itself is untouched; only its light goes.
      ctx.globalAlpha = qw.haloAlpha;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * qw.haloScale, 0, 6.29); ctx.fillStyle = qw.color; ctx.fill();
      ctx.globalAlpha = qw.alpha;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.4, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 2.3, 0, 6.29); ctx.fillStyle = e.color; ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.29); ctx.fillStyle = e.color; ctx.fill();
    if (e.kind === "product") {
      const t = QPRODUCTS[e.type];
      ctx.fillStyle = "rgba(4,10,20,0.85)"; ctx.font = "bold " + Math.max(8, e.r) + "px Inter,sans-serif";
      ctx.textAlign = "center"; ctx.fillText(t.glyph, e.x, e.y + e.r * 0.38); ctx.textAlign = "left";
      if (e.type === "hydrogen") {
        const a = performance.now() * 0.005 + e.x * 0.1;
        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * (e.r + 6), e.y + Math.sin(a) * (e.r + 6), 2.4, 0, 6.29);
        ctx.fillStyle = "#1fe2ff"; ctx.fill();
      }
      if (ui.labels.checked) { ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif"; ctx.fillText(t.name, e.x + e.r + 5, e.y - 5); }
    } else if (ui.labels.checked) {
      ctx.fillStyle = "#9db0c6"; ctx.font = "9px Inter,sans-serif"; ctx.fillText(QCOMPONENTS[e.type].glyph, e.x + e.r + 3, e.y + 3);
    }
  }
  endCamera();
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
/* The static sky is gone (v17): every view's background is
   painted by the dynamic background module in the badges
   section, which reads the scene's own state. */
function drawBackground(v) { return paintBackground(v || view); }
function drawParticle() {
  drawBackground("particle");
  beginCamera("particle");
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
    const pw = densityWash(p, "particle");
    if (pw.ghosted) {
      ctx.globalAlpha = pw.haloAlpha;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * pw.haloScale, 0, 6.29); ctx.fillStyle = pw.color; ctx.fill();
      ctx.globalAlpha = pw.alpha;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.3, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fillStyle = p.color; ctx.fill();
    if (p.charge > 0) { ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.font = "bold 8px Inter"; ctx.fillText("+", p.x - 2, p.y + 3); }
    if (p.charge < 0) { ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.font = "bold 8px Inter"; ctx.fillText("-", p.x - 2, p.y + 3); }
    if (ui.labels.checked && p.r >= 5) { ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif"; ctx.fillText(p.type, p.x + 7, p.y - 6); }
  }
  // Quantum Phenomena (v11): entanglement threads, superposition
  // ghosts, and the mouths of an open wormhole pair.
  ctx.lineWidth = 1;
  for (const l of qpLinks) {
    ctx.strokeStyle = "rgba(179,136,255,0.55)";
    ctx.beginPath(); ctx.moveTo(l.a.x, l.a.y); ctx.lineTo(l.b.x, l.b.y); ctx.stroke();
  }
  for (const g of qpGhosts) {
    const t = TYPES[g.type] || {};
    for (const gh of [g.a, g.b]) {
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.arc(gh.x, gh.y, t.r || 4, 0, 6.29); ctx.fillStyle = t.color || "#c9d4e3"; ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  if (qpWormhole) {
    for (const m of [{ x: qpWormhole.ax, y: qpWormhole.ay }, { x: qpWormhole.bx, y: qpWormhole.by }]) {
      ctx.strokeStyle = "#d7b36a"; ctx.beginPath(); ctx.arc(m.x, m.y, 13, 0, 6.29); ctx.stroke();
      ctx.strokeStyle = "rgba(31,226,255,0.7)"; ctx.beginPath(); ctx.arc(m.x, m.y, 8, 0, 6.29); ctx.stroke();
    }
  }
  endCamera();
}
function drawMolecular() {
  drawBackground("molecular");
  beginCamera("molecular");
  ctx.lineWidth = 3; ctx.strokeStyle = "rgba(201,212,227,0.75)";
  for (const b of bonds) {
    // A bond to a ghosted atom ghosts too (Density lens): it
    // fades to the dimmer of its two ends' wash alphas.
    const wa = densityWash(b.a, "molecular"), wb = densityWash(b.b, "molecular");
    ctx.globalAlpha = (wa.ghosted || wb.ghosted) ? Math.min(wa.alpha, wb.alpha) * 0.6 : 1;
    ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(b.b.x, b.b.y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  drawFlashes();
  for (const a of atoms) {
    const mw = densityWash(a, "molecular");
    if (mw.ghosted) {
      ctx.globalAlpha = mw.haloAlpha;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r * mw.haloScale, 0, 6.29); ctx.fillStyle = mw.color; ctx.fill();
      ctx.globalAlpha = mw.alpha;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r * 1.25, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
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
  endCamera();
}
function drawMacro() {
  drawBackground("macro");
  const floorY = H - 6;
  // The ground wears the current planet's colors (Zoom Ladder v5):
  // hue-tinted, water-blue on ocean worlds, white on ice worlds.
  // It is a HEIGHTFIELD now (Terrain, v10): a filled landmass
  // following groundY, not a flat line.
  const tint = planetGroundTint(currentMacroPlanet());
  ctx.fillStyle = tint.wash; ctx.globalAlpha = 0.10; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  // The Macro Plane (v15): the world is no longer squeezed to
  // fit. The camera shows a viewport of the plane at natural
  // scale, positioned by the scroll, and the plane LOOPS: the
  // world is drawn in wrapped copies (shifted by its own width)
  // so the seam is invisible and, zoomed out past the world's
  // width, the surface simply repeats around the cylinder.
  const ww = macroWorldW();
  clampMacroScroll();
  beginCamera("macro");
  const viewL = macroScrollX, viewR = macroScrollX + macroViewportW();
  for (let copy = -1; copy <= 1; copy++) {
    const shift = copy * ww;
    if (shift + ww <= viewL || shift >= viewR) continue;
    ctx.save();
    ctx.translate(shift, 0);
  ctx.beginPath();
  ctx.moveTo(0, groundY(0));
  for (let x = 8; x <= ww; x += 8) ctx.lineTo(x, groundY(x));
  ctx.lineTo(ww, H); ctx.lineTo(0, H); ctx.closePath();
  ctx.fillStyle = tint.ground; ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = tint.ground; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, groundY(0));
  for (let x = 8; x <= ww; x += 8) ctx.lineTo(x, groundY(x));
  ctx.stroke();
  // Climate tags at the top of each zone, with Labels on (v10).
  if (ui.labels.checked && terrain.climates && terrain.climates.length === CLIMATE_ZONES) {
    ctx.font = "10px Inter,sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "#9db0c6";
    for (let z = 0; z < CLIMATE_ZONES; z++)
      ctx.fillText(CLIMATES[terrain.climates[z]].name, (z + 0.5) * ww / CLIMATE_ZONES, 14);
    ctx.textAlign = "left";
  }
  // What the world's civilization built on it (v19), and the
  // ruins of one that fell: drawn on the ground, inside the
  // plane's own wrap, before the weather and the bodies.
  drawMacroIndustry(ww);
  if (currentMacroPlanet() && currentMacroPlanet().ruined) drawMacroRuins(ww);
  drawFlashes();
  // Connected clusters draw as ONE mass first (v16): thick
  // connecting fill along every link, so no gap of background
  // shows between linked particles, and a liquid cluster wears
  // an animated surface wave along its top members. The
  // per-particle discs and the world-space texture then land
  // on top of the fill.
  for (const c of poolClusters(bodies)) {
    ctx.strokeStyle = poolIsStagnant(c.representative) ? "#5f9e4e" : MATERIALS.water.color;
    ctx.globalAlpha = 0.55; ctx.lineCap = "round";
    for (let i = 0; i < c.members.length; i++) {
      for (let j = i + 1; j < c.members.length; j++) {
        const a = c.members[i], b2 = c.members[j];
        if (Math.hypot(wrappedBodyDx(a, b2), b2.y - a.y) > matterLinkDistance(a, b2, "water")) continue;
        ctx.lineWidth = Math.min(a.r, b2.r) * 1.55;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + wrappedBodyDx(a, b2), b2.y); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // The surface wave: a bright sine riding the cluster's top.
    const top = c.members.reduce((m, x) => (x.y < m.y ? x : m), c.members[0]);
    ctx.strokeStyle = "rgba(190,230,255,0.75)"; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let k = 0; k <= 10; k++) {
      const wx = top.x - top.r * 1.6 + (k / 10) * top.r * 3.2;
      const wy = top.y - top.r * 0.85 + Math.sin(frame * 0.25 + k * 1.1 + top.wobble) * 1.3;
      if (k === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
    // Beaded clusters (surface tension, addition 3) pull into
    // one round bead over their centroid.
    if (c.count < FLUID_RULES.beadMax) {
      ctx.globalAlpha = 0.5; ctx.fillStyle = MATERIALS.water.color;
      ctx.beginPath(); ctx.arc(c.x, c.y, MATERIALS.water.r * Math.sqrt(c.count) * 0.95, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for (const b of bodies) {
    ctx.save(); ctx.translate(b.x, b.y);
    if (b.plasma) {
      // Plasma (addition 3): a bright core in a violent halo.
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, b.r * 3.2);
      g.addColorStop(0, "rgba(255,255,240,0.95)"); g.addColorStop(0.35, "rgba(150,200,255,0.55)"); g.addColorStop(1, "rgba(120,80,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, b.r * 3.2, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.62, 0, 6.29); ctx.fill();
      ctx.restore();
      continue;
    }
    if (b.mat === "soil") {
      // Soil: a flat soft mound that sits on the ground, wider than
      // it is tall, with darker speckles worked through it.
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.ellipse(0, b.r * 0.32, b.r * 1.45, b.r * 0.72, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "rgba(30,18,8,0.5)";
      for (let k = 0; k < 4; k++) {
        const sx = Math.sin(b.id * 7 + k * 2.4) * b.r * 0.9, sy = b.r * 0.3 + Math.cos(b.id * 5 + k * 1.7) * b.r * 0.3;
        ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, 6.29); ctx.fill();
      }
    } else if (b.mat === "log") {
      // A log: a long rounded body (length r x LOG_LEN, shared with
      // the shelter detector) with a ring at the cut end.
      ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      const len = b.r * LOG_LEN, wid = b.r * 1.25;
      ctx.beginPath(); ctx.roundRect(-len / 2, -wid / 2, len, wid, wid / 2); ctx.fill();
      ctx.strokeStyle = "rgba(60,35,15,0.65)"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(len / 2 - wid / 2, 0, wid * 0.3, 0, 6.29); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-len / 2 + 4, -wid * 0.18); ctx.lineTo(len / 2 - wid - 2, -wid * 0.18); ctx.stroke();
    } else if (b.mat === "ice" || b.mat === "wood") {
      ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      const s = b.r * 1.55;
      ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, 3); ctx.fill();
      if (b.mat === "wood") { ctx.strokeStyle = "rgba(60,35,15,0.6)"; ctx.beginPath(); ctx.moveTo(-s / 2 + 3, 0); ctx.lineTo(s / 2 - 3, 0); ctx.stroke(); }
      else { ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.beginPath(); ctx.moveTo(-s / 4, -s / 4); ctx.lineTo(s / 5, s / 5); ctx.stroke(); }
    } else {
      if (b.mat === "leaf") ctx.scale(1, 0.55);
      else if (b.mat === "sinew") ctx.scale(1.35, 0.6);
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 6.29);
      // Stagnant water goes green: bacteria have moved in.
      ctx.fillStyle = b.mat === "water" && poolIsStagnant(b) ? "#5f9e4e" : b.color;
      ctx.globalAlpha = b.mat === "water" ? 0.82 : 1; ctx.fill(); ctx.globalAlpha = 1;
      if (b.mat === "meat") { ctx.fillStyle = "rgba(120,30,45,0.55)"; ctx.beginPath(); ctx.arc(-b.r * 0.25, -b.r * 0.15, b.r * 0.34, 0, 6.29); ctx.fill(); }
      if (b.mat === "fertilizer") {
        ctx.fillStyle = "rgba(20,12,4,0.6)";
        for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(Math.sin(b.id * 3 + k * 2.1) * b.r * 0.5, Math.cos(b.id * 4 + k * 1.9) * b.r * 0.5, 1.5, 0, 6.29); ctx.fill(); }
      }
      if (b.mat === "seed" && mutateActive) {
        // Fruits of Life (v8): once the mutate factor has latched,
        // seeds carry it visibly: a slow ring of pale sparks.
        ctx.fillStyle = "rgba(255,240,180,0.9)";
        for (let k = 0; k < 3; k++) {
          const a = frame * 0.08 + k * 2.1 + b.id;
          ctx.beginPath(); ctx.arc(Math.cos(a) * b.r * 1.2, Math.sin(a) * b.r * 1.2, 1.3, 0, 6.29); ctx.fill();
        }
      }
      if (b.mat === "fruit") {
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath(); ctx.arc(0, -b.r * 0.45, b.r * 0.3, 0, 6.29); ctx.fill();
      }
      if (b.form === "pool") {
        // Combined water: one sloshing blob with a wave line riding its
        // top edge; the wobble phase and amplitude live on the body.
        ctx.strokeStyle = "rgba(220,245,255,0.85)"; ctx.lineWidth = 1.6;
        ctx.beginPath();
        const amp = 1 + b.wobbleAmp * 2.2;
        for (let px = -b.r; px <= b.r; px += 3) {
          const py = -Math.sqrt(Math.max(0, b.r * b.r - px * px)) * 0.82 + Math.sin(px * 0.32 + b.wobble) * amp;
          if (px === -b.r) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        if (poolIsStagnant(b)) {
          // Bacteria motes drifting in the green.
          ctx.fillStyle = "rgba(24,48,16,0.75)";
          for (let k = 0; k < 5; k++) {
            const ma = hash01(b.id + ":mote" + k) * 6.28, mr = hash01(b.id + ":mr" + k) * b.r * 0.55;
            ctx.beginPath(); ctx.arc(Math.cos(ma) * mr, Math.sin(ma) * mr * 0.7, 1.7, 0, 6.29); ctx.fill();
          }
        }
      }
      if (b.form === "fused") {
        // Fused rock: a dark jagged seam across the welded join.
        ctx.strokeStyle = "rgba(10,14,20,0.55)"; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-b.r * 0.8, -b.r * 0.25);
        ctx.lineTo(-b.r * 0.3, b.r * 0.15); ctx.lineTo(b.r * 0.25, -b.r * 0.1); ctx.lineTo(b.r * 0.8, b.r * 0.3); ctx.stroke();
      }
      else if (b.mat === "boulder") { ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.2, b.r * 0.28, 0, 6.29); ctx.fill(); ctx.beginPath(); ctx.arc(b.r * 0.35, b.r * 0.3, b.r * 0.2, 0, 6.29); ctx.fill(); }
      else if (b.mat !== "sand") { ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.beginPath(); ctx.arc(-b.r * 0.32, -b.r * 0.32, b.r * 0.2, 0, 6.29); ctx.fill(); }
    }
    // Connected texture (addition 2): grain sampled in WORLD
    // space with the cluster's phase, so the pattern runs
    // continuous across linked particles: the speckle that
    // leaves this disc's edge is the same field its neighbor
    // samples. Sand and soil speckle, rock shows strata bands,
    // wood shows fiber lines, all from the one sampler.
    if (["sand", "soil", "snow", "rock", "boulder", "wood", "ice"].includes(b.mat)) {
      const phase = patternPhaseFor(b);
      ctx.fillStyle = b.mat === "snow" || b.mat === "ice" ? "rgba(120,170,220,0.35)" : "rgba(24,16,8,0.4)";
      for (let ox = -b.r + 3; ox < b.r; ox += 6) {
        for (let oy = -b.r + 3; oy < b.r; oy += 6) {
          if (ox * ox + oy * oy > b.r * b.r * 0.8) continue;
          const v = patternValueAt(b.x + ox, b.y + oy, phase);
          if (b.mat === "rock" || b.mat === "boulder") { if (Math.abs(((b.y + oy) % 9)) > 2.2) continue; }
          else if (v < 0.45) continue;
          ctx.beginPath(); ctx.arc(ox, oy, b.mat === "wood" ? 1.1 : 1.4, 0, 6.29); ctx.fill();
        }
      }
    }
    // Settled reads denser and darker (addition 2); compacted
    // soil darker still.
    if (b.settled || b.compacted) {
      ctx.globalAlpha = b.compacted ? 0.30 : 0.18;
      ctx.fillStyle = "#060a12";
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (ui.labels.checked) {
      const label = poolIsStagnant(b) ? "Stagnant" : (b.form && FORM_LABELS[b.form] ? FORM_LABELS[b.form] : MATERIALS[b.mat].name);
      ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif"; ctx.fillText(label, b.x + b.r + 4, b.y - 4);
    }
  }
  for (const tr of trees) drawTree(tr);
  for (const c of creatures) { if (c.kind === "sentient") drawSentient(c); else drawCreature(c, floorY); }
  drawWeather(floorY);
    ctx.restore();
  }
  endCamera();
  // A locked ecosphere (v13) says so, plainly, across the top of
  // its surface: the world runs itself here.
  if (macroLockedNow()) {
    ctx.fillStyle = "rgba(8,14,24,0.82)";
    const bw = Math.min(W - 24, 560);
    ctx.fillRect((W - bw) / 2, 10, bw, 26);
    ctx.strokeStyle = "rgba(127,227,255,0.5)"; ctx.lineWidth = 1;
    ctx.strokeRect((W - bw) / 2, 10, bw, 26);
    ctx.fillStyle = "#cfe9ff"; ctx.font = "12px Inter,sans-serif"; ctx.textAlign = "center";
    ctx.fillText(LOCKED_REASON, W / 2, 27);
    ctx.textAlign = "left";
  }
}
/* Sol + Weather drawing (v9): vapor motes climbing off the water,
   clouds riding the sky band and darkening as they load, rain and
   snow streaks, the snow cover lying on the ground, a tornado's
   funnel, and the white flash and whiteout of the violent kinds.
   All state lives in the weather object; this only reads it. */
function drawWeather(floorY) {
  // Snow cover lies ON the heightfield (Terrain, v10), deeper and
  // brighter as it builds.
  if (weather.snowCover > 0.01) {
    const depth = weather.snowCover * 11;
    ctx.fillStyle = "rgba(240,248,255," + (0.18 + weather.snowCover * 0.5).toFixed(3) + ")";
    ctx.beginPath();
    ctx.moveTo(0, groundY(0) - depth);
    for (let x = 8; x <= macroWorldW(); x += 8) ctx.lineTo(x, groundY(x) - depth);
    ctx.lineTo(macroWorldW(), H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  }
  // Vapor motes: pale breath rising off the water.
  ctx.fillStyle = "rgba(210,235,255,0.5)";
  for (const m of weather.vapor) { ctx.beginPath(); ctx.arc(m.x, m.y, 2.1, 0, 6.29); ctx.fill(); }
  // Rain and snow streaks.
  for (const f of weather.fx) {
    if (f.kind === "rain") {
      ctx.strokeStyle = "rgba(160,205,255,0.55)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - 2, f.y + 11); ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath(); ctx.arc(f.x, f.y, 1.7, 0, 6.29); ctx.fill();
    }
  }
  // Clouds: soft banks in the sky, darkening with their load.
  for (const c of weather.clouds) {
    const shade = Math.round(232 - c.moisture * 105);
    ctx.fillStyle = "rgba(" + shade + "," + shade + "," + Math.min(255, shade + 12) + ",0.92)";
    for (const [ox, oy, orr] of [[0, 0, 1], [-0.55, 0.16, 0.72], [0.55, 0.14, 0.78], [0.1, -0.3, 0.66]]) {
      ctx.beginPath(); ctx.ellipse(c.x + ox * c.w * 0.5, c.y + oy * 12, c.w * 0.34 * orr, 11 * orr + 3, 0, 0, 6.29); ctx.fill();
    }
    if (ui.labels.checked) {
      ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif"; ctx.textAlign = "center";
      ctx.fillText("Cloud - moisture " + Math.round(c.moisture * 100) + "%", c.x, c.y - 18);
      ctx.textAlign = "left";
    }
  }
  // The tornado: a swaying funnel from cloud height to the ground.
  if (weather.event && weather.event.kind === "tornado" && weather.tornado) {
    const tx = weather.tornado.x, sway = Math.sin(frame * 0.11) * 9, baseY = groundY(tx);
    ctx.fillStyle = "rgba(150,160,175,0.5)";
    ctx.beginPath();
    ctx.moveTo(tx - 52 + sway, 30); ctx.lineTo(tx + 52 + sway, 30);
    ctx.lineTo(tx + 7, baseY); ctx.lineTo(tx - 7, baseY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(120,128,142,0.4)";
    ctx.beginPath(); ctx.ellipse(tx, baseY - 2, 30 + Math.sin(frame * 0.3) * 5, 6, 0, 0, 6.29); ctx.fill();
  }
  // Blizzard whiteout and the lightning flash wash the whole sky.
  // The wash spans the plane's wrapped copies (v15), not just one
  // stage width, so it covers the viewport at any scroll or zoom.
  if (weather.event && weather.event.kind === "blizzard") {
    ctx.fillStyle = "rgba(245,250,255,0.30)"; ctx.fillRect(-macroWorldW(), 0, macroWorldW() * 3, H);
  }
  if (weather.flashT > 0) {
    ctx.fillStyle = "rgba(255,255,240," + Math.min(0.5, weather.flashT * 0.07).toFixed(3) + ")";
    ctx.fillRect(-macroWorldW(), 0, macroWorldW() * 3, H);
  }
}
/* A tree: a tapered trunk and a leaf canopy, by growth stage
   (sprout, sapling, mature), swaying gently. The canopy shrinks as
   creatures eat it (tree.leaves). */
/* Fruits of Life (v8): a mutant plant draws as its own kind of
   life, not as a tree. Each form is readable at a glance: the squat
   berried bush, the capped decomposers, the tall reeds, the cactus
   with its flower, the creeping vine, and the golden bloom. */
function drawPlant(tr) {
  const g = tr.growth, swayX = Math.sin(frame * 0.03 + tr.sway) * 1.2;
  const label = ui.labels.checked ? (PLANT_NICHE_BY_ID[tr.kind] ? PLANT_NICHE_BY_ID[tr.kind].name : tr.kind) : null;
  ctx.font = "10px Inter,sans-serif";
  if (tr.kind === "berry-bush") {
    const w = 14 + g * 16, h = 8 + g * 10;
    ctx.fillStyle = "hsl(115,45%,34%)";
    for (const [ox, oy, orr] of [[0, 0, 1], [-0.7, 0.2, 0.7], [0.7, 0.2, 0.7]]) {
      ctx.beginPath(); ctx.ellipse(tr.x + ox * w * 0.6 + swayX * 0.3, tr.y - h * 0.4 + oy * h * 0.3, w * 0.55 * orr, h * 0.6 * orr, 0, 0, 6.29); ctx.fill();
    }
    if (tr.stage >= 2) {
      ctx.fillStyle = "#d6455b";
      for (let k = 0; k < 6; k++) {
        const bx = tr.x + Math.sin(tr.id * 9 + k * 2.4) * w * 0.55, by = tr.y - h * 0.25 - Math.abs(Math.cos(tr.id * 7 + k * 1.9)) * h * 0.55;
        ctx.beginPath(); ctx.arc(bx, by, 2.4, 0, 6.29); ctx.fill();
      }
    }
  } else if (tr.kind === "sporecap") {
    const n = 2 + tr.stage;
    for (let k = 0; k < n; k++) {
      const ox = (k - (n - 1) / 2) * 9, h = (6 + g * 8) * (0.7 + (k % 3) * 0.25);
      ctx.strokeStyle = "#d8cfc0"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(tr.x + ox, tr.y + 2); ctx.lineTo(tr.x + ox, tr.y - h); ctx.stroke();
      ctx.fillStyle = k % 2 ? "#a34a3a" : "#c25e4e";
      ctx.beginPath(); ctx.ellipse(tr.x + ox, tr.y - h, 5.5 + g * 3, 3 + g * 1.6, 0, Math.PI, 6.29); ctx.fill();
    }
  } else if (tr.kind === "water-reed") {
    const n = 4 + tr.stage, h = 18 + g * 34;
    ctx.strokeStyle = "#4e9e5f"; ctx.lineWidth = 2;
    for (let k = 0; k < n; k++) {
      const ox = (k - (n - 1) / 2) * 5, tip = tr.x + ox + swayX * (0.6 + k * 0.2);
      ctx.beginPath(); ctx.moveTo(tr.x + ox, tr.y + 2); ctx.quadraticCurveTo(tr.x + ox + swayX * 0.4, tr.y - h * 0.6, tip, tr.y - h * (0.85 + (k % 2) * 0.15)); ctx.stroke();
      ctx.fillStyle = "#8a6b3a";
      ctx.beginPath(); ctx.arc(tip, tr.y - h * (0.85 + (k % 2) * 0.15), 2, 0, 6.29); ctx.fill();
    }
  } else if (tr.kind === "cactus") {
    const h = 12 + g * 26, w = 6 + g * 4;
    ctx.fillStyle = "#3f8f57";
    ctx.beginPath(); ctx.roundRect(tr.x - w / 2, tr.y - h, w, h + 2, w / 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(tr.x + w / 2 - 1, tr.y - h * 0.72, w * 0.55, h * 0.4, w * 0.27); ctx.fill();
    ctx.beginPath(); ctx.roundRect(tr.x - w / 2 - w * 0.55 + 1, tr.y - h * 0.58, w * 0.55, h * 0.3, w * 0.27); ctx.fill();
    ctx.strokeStyle = "rgba(230,255,235,0.5)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tr.x, tr.y - h + 3); ctx.lineTo(tr.x, tr.y - 3); ctx.stroke();
    if (tr.stage >= 2) {
      ctx.fillStyle = "#ff7fa5";
      for (let k = 0; k < 5; k++) { const a = k * 1.256; ctx.beginPath(); ctx.arc(tr.x + Math.cos(a) * 3, tr.y - h - 2 + Math.sin(a) * 3, 2.2, 0, 6.29); ctx.fill(); }
      ctx.fillStyle = "#ffd94d"; ctx.beginPath(); ctx.arc(tr.x, tr.y - h - 2, 1.8, 0, 6.29); ctx.fill();
    }
  } else if (tr.kind === "vine") {
    ctx.strokeStyle = "#3e7d3a"; ctx.lineWidth = 2.4;
    ctx.beginPath();
    const span = 20 + g * 30;
    for (let px = -span; px <= span; px += 4) {
      const py = tr.y - 2 - Math.abs(Math.sin((px + tr.id * 13) * 0.22)) * (4 + g * 9);
      if (px === -span) ctx.moveTo(tr.x + px, py); else ctx.lineTo(tr.x + px, py);
    }
    ctx.stroke();
    ctx.fillStyle = "hsl(110,50%,42%)";
    for (let k = 0; k < 5; k++) {
      const lx = tr.x + Math.sin(tr.id * 5 + k * 2.7) * span * 0.8, ly = tr.y - 5 - Math.abs(Math.cos(tr.id * 3 + k * 2.2)) * (5 + g * 8);
      ctx.beginPath(); ctx.ellipse(lx, ly, 3.4, 2, 0.5, 0, 6.29); ctx.fill();
    }
  } else if (tr.kind === "glowbloom") {
    const h = 12 + g * 24;
    ctx.strokeStyle = "#7fae4c"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(tr.x, tr.y + 2); ctx.quadraticCurveTo(tr.x + swayX * 0.5, tr.y - h * 0.55, tr.x + swayX, tr.y - h); ctx.stroke();
    const bx = tr.x + swayX, by = tr.y - h, br = 4 + g * 6;
    const pulse = 0.75 + Math.sin(frame * 0.09 + tr.sway) * 0.25;
    ctx.fillStyle = "rgba(255,217,77," + (0.22 * pulse) + ")";
    ctx.beginPath(); ctx.arc(bx, by, br * 2.1, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffd94d";
    for (let k = 0; k < 6; k++) { const a = k * 1.047 + frame * 0.01; ctx.beginPath(); ctx.ellipse(bx + Math.cos(a) * br * 0.62, by + Math.sin(a) * br * 0.62, br * 0.42, br * 0.26, a, 0, 6.29); ctx.fill(); }
    ctx.fillStyle = "#fff3b0";
    ctx.beginPath(); ctx.arc(bx, by, br * 0.36, 0, 6.29); ctx.fill();
  }
  if (label) { ctx.fillStyle = "#e8d9a0"; ctx.fillText(label, tr.x + 9, tr.y - 10 - g * 14); }
}
function drawTree(tr) {
  if (tr.kind && tr.kind !== "tree") { drawPlant(tr); return; }
  const hgt = (12 + tr.growth * 42) * (tr.hScale || 1);
  // Trees sway in the wind (v16): the idle sway plus a lean
  // downwind that grows with the gale.
  const swayX = Math.sin(frame * 0.03 + tr.sway) * (1 + tr.stage * 0.8) +
    windDirXOf(weather) * windSpeedOf(weather) * 3.2;
  const topX = tr.x + swayX, topY = tr.y - hgt;
  ctx.strokeStyle = "#7a4e26"; ctx.lineWidth = 2.5 + tr.stage * 1.6;
  ctx.beginPath(); ctx.moveTo(tr.x, tr.y + 2); ctx.quadraticCurveTo(tr.x + swayX * 0.4, tr.y - hgt * 0.55, topX, topY); ctx.stroke();
  const cr = (4 + tr.stage * 6.5) * (0.3 + 0.7 * Math.max(0, tr.leaves)) * (tr.canopyScale || 1);
  // A generated species grows its L-system form (v22): branch
  // segments for the wood, canopy anchors for the leaves, both
  // scaled to this individual's height and revealed by growth.
  if (tr.genForm && tr.genForm.segs.length) {
    const fs = hgt / 64, sway = swayX * 0.4;
    ctx.strokeStyle = "#7a4e26"; ctx.lineWidth = Math.max(1, 1.4 + tr.stage);
    ctx.beginPath();
    for (const sg of tr.genForm.segs) {
      ctx.moveTo(tr.x + sg[0] * fs + sway * (-sg[1] / 64), tr.y + 2 + sg[1] * fs * (0.25 + 0.75 * tr.growth));
      ctx.lineTo(tr.x + sg[2] * fs + sway * (-sg[3] / 64), tr.y + 2 + sg[3] * fs * (0.25 + 0.75 * tr.growth));
    }
    ctx.stroke();
    if (cr > 1.2) {
      ctx.fillStyle = "hsl(" + tr.hue + ",52%,42%)";
      for (const cn of tr.genForm.canopy) {
        ctx.beginPath(); ctx.arc(tr.x + cn.x * fs + sway, tr.y + 2 + cn.y * fs * (0.25 + 0.75 * tr.growth), Math.max(1.2, cn.r * fs * (tr.canopyScale || 1)), 0, 6.29); ctx.fill();
      }
      if (tr.traits && tr.traits.glow > 0.4) {
        ctx.fillStyle = "hsla(52,95%,72%,0.85)";
        for (const cn of tr.genForm.canopy.slice(0, 4)) { ctx.beginPath(); ctx.arc(tr.x + cn.x * fs + sway, tr.y + 2 + cn.y * fs, 1.8, 0, 6.29); ctx.fill(); }
      }
    }
  } else if (cr > 1.2) {
    ctx.fillStyle = "hsl(" + tr.hue + ",52%,42%)";
    for (const [ox, oy, orr] of [[0, 0, 1], [-0.8, 0.25, 0.72], [0.8, 0.22, 0.72], [0.1, -0.55, 0.66]]) {
      ctx.beginPath(); ctx.arc(topX + ox * cr, topY + oy * cr, cr * orr, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = "hsla(" + (tr.hue + 18) + ",60%,55%,0.7)";
    ctx.beginPath(); ctx.arc(topX - cr * 0.3, topY - cr * 0.3, cr * 0.45, 0, 6.29); ctx.fill();
  }
  if (ui.labels.checked) { ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif"; ctx.fillText(tr.stage >= 2 ? "Tree" : (tr.stage === 1 ? "Sapling" : "Sprout"), tr.x + 8, tr.y - hgt * 0.6); }
}
/* A creature renders as ONE animal (its meat-particle parts stay
   internal): a patterned body from its genome hue, animated legs
   that swing as it walks, and eyes facing its direction. Children
   draw smaller until they are grown. Burrowed creatures are just a
   mound in the soil. */
function drawCreature(c) {
  const gy = groundY(c.x);
  if (c.burrowed) {
    ctx.fillStyle = "#5d4028";
    ctx.beginPath(); ctx.ellipse(c.x, gy - 2, c.r * 1.25, c.r * 0.5, 0, Math.PI, 6.29); ctx.fill();
    ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif";
    if (ui.labels.checked) ctx.fillText("burrowed", c.x + c.r + 4, gy - 8);
    return;
  }
  const g = c.genome;
  const scale = c.ageSec < LIFE_RULES.adultAge ? 0.55 + 0.45 * (c.ageSec / LIFE_RULES.adultAge) : 1;
  const r = c.r * scale, legLen = 9 * g.limbLen * scale;
  // Legs: two-segment chains swinging with the walk phase.
  ctx.strokeStyle = "hsl(" + g.hue + ",45%,32%)"; ctx.lineWidth = 2.2;
  for (let i = 0; i < g.limbs; i++) {
    const off = (i - (g.limbs - 1) / 2) * (r * 1.5 / Math.max(1, g.limbs - 1 || 1));
    const swing = Math.sin(c.walk + i * 2.1) * r * 0.42;
    const hipX = c.x + off, hipY = c.y + r * 0.35;
    const kneeX = hipX + swing * 0.5, kneeY = hipY + legLen * 0.55;
    const footX = hipX + swing, footY = Math.min(gy, hipY + legLen);
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kneeX, kneeY); ctx.lineTo(footX, footY); ctx.stroke();
  }
  // Body with a genome pattern: spots placed by a stable hash.
  // A generated genome (v22) wears its own skin and pattern:
  // stripes and bands draw as bands, rings as rings, and a
  // glowing species carries its light on its back.
  const g2 = g.gen;
  ctx.fillStyle = "hsl(" + g.hue + ",55%,55%)";
  ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.72, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = "hsl(" + g.hue + ",50%,38%)";
  if (g2 && (g2.pattern === "stripes" || g2.pattern === "bands")) {
    for (let k = -1; k <= 1; k++) ctx.fillRect(c.x + k * r * 0.5 - r * 0.09, c.y - r * 0.68, r * 0.18, r * 1.36);
  } else if (g2 && g2.pattern === "rings") {
    ctx.strokeStyle = "hsl(" + g.hue + ",50%,38%)"; ctx.lineWidth = 1.6;
    for (const rr of [0.45, 0.75]) { ctx.beginPath(); ctx.ellipse(c.x, c.y, r * rr, r * 0.72 * rr, 0, 0, 6.29); ctx.stroke(); }
  } else if (!g2 || g2.pattern === "spots" || g2.pattern === "mottled") {
    for (let k = 0; k < 3; k++) {
      const sx = (hash01(c.id + ":spot" + k) - 0.5) * r * 1.1, sy = (hash01(c.id + ":spy" + k) - 0.5) * r * 0.6;
      ctx.beginPath(); ctx.arc(c.x + sx, c.y + sy, r * (0.16 + hash01(c.id + ":spr" + k) * 0.12), 0, 6.29); ctx.fill();
    }
  }
  if (g2 && g2.glow) {
    ctx.fillStyle = "hsla(" + ((g.hue + 40) % 360) + ",90%,72%,0.85)";
    for (let k = 0; k < (g2.segments || 3); k++) { ctx.beginPath(); ctx.arc(c.x - r * 0.5 + k * r * 0.5, c.y - r * 0.55, r * 0.13, 0, 6.29); ctx.fill(); }
  }
  if (g2 && g2.shell) {
    ctx.strokeStyle = "hsl(" + g.hue + ",35%,30%)"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(c.x, c.y - r * 0.08, r * 0.92, r * 0.6, 0, Math.PI, 6.29); ctx.stroke();
  }
  ctx.fillStyle = "hsla(" + g.hue + ",60%,78%,0.8)";
  ctx.beginPath(); ctx.ellipse(c.x - c.dir * r * 0.1, c.y + r * 0.3, r * 0.55, r * 0.3, 0, 0, 6.29); ctx.fill();
  // Eyes toward the facing direction.
  for (const [ex, ey] of [[0.52, -0.28], [0.78, -0.08]]) {
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(c.x + c.dir * r * ex, c.y + r * ey, r * 0.17, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#10151d";
    ctx.beginPath(); ctx.arc(c.x + c.dir * r * ex + c.dir * r * 0.06, c.y + r * ey, r * 0.09, 0, 6.29); ctx.fill();
  }
  if (c.sickT > 0) {
    ctx.fillStyle = "rgba(110,200,90,0.9)";
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(c.x - r * 0.4 + k * r * 0.4, c.y - r - 5 - (k % 2) * 3, 2, 0, 6.29); ctx.fill(); }
  }
  if (ui.labels.checked) {
    ctx.fillStyle = "#9db0c6"; ctx.font = "10px Inter,sans-serif";
    // A niche holder wears its role in the Chain next to its name.
    const role = c.niche && NICHE_BY_ID[c.niche] ? NICHE_BY_ID[c.niche].name + " - " : "";
    ctx.fillText(role + "Species " + c.species + " - " + c.state, c.x + r + 5, c.y - 4);
  }
}
/* The sentient render path (v13): upright and bipeded, where a
   creature is horizontal. Legs walk in two segments, arms swing
   against them, the torso stands tall by the genome's stature,
   and the head carries eyes that face the way it walks. A child
   renders small, like a creature's young. */
function drawSentient(c) {
  const gy = groundY(c.x);
  const g = c.genome;
  const scale = c.ageSec < LIFE_RULES.adultAge ? 0.55 + 0.45 * (c.ageSec / LIFE_RULES.adultAge) : 1;
  const r = c.r * scale, stat = (g.stature || 1) * scale;
  const legLen = r * 1.05 * stat, torsoLen = r * 1.15 * stat, headR = r * 0.52;
  const hipY = gy - legLen, shoulderY = hipY - torsoLen, headY = shoulderY - headR * 0.95;
  const dark = "hsl(" + g.hue + ",45%,32%)", mid = "hsl(" + g.hue + ",55%,55%)";
  ctx.lineWidth = 2.4; ctx.lineCap = "round";
  // Legs: two-segment chains, opposite walk phases.
  ctx.strokeStyle = dark;
  for (let i = 0; i < 2; i++) {
    const ph = c.walk + i * Math.PI;
    const swing = Math.sin(ph) * r * 0.5;
    const lift = Math.max(0, Math.cos(ph)) * r * 0.22;
    const hipX = c.x + (i === 0 ? -r * 0.28 : r * 0.28);
    const kneeX = hipX + swing * 0.55, kneeY = hipY + legLen * 0.52;
    const footX = hipX + swing, footY = gy - lift;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kneeX, kneeY); ctx.lineTo(footX, footY); ctx.stroke();
  }
  // Arms: two segments each, swinging against the same-side leg.
  for (let i = 0; i < 2; i++) {
    const ph = c.walk + i * Math.PI;
    const swing = -Math.sin(ph) * r * 0.42;
    const shX = c.x + (i === 0 ? -r * 0.34 : r * 0.34);
    const elX = shX + swing * 0.4, elY = shoulderY + torsoLen * 0.42;
    const handX = shX + swing, handY = shoulderY + torsoLen * 0.8;
    ctx.beginPath(); ctx.moveTo(shX, shoulderY); ctx.lineTo(elX, elY); ctx.lineTo(handX, handY); ctx.stroke();
  }
  // Torso: an upright rounded trunk.
  ctx.fillStyle = mid;
  ctx.beginPath(); ctx.ellipse(c.x, (hipY + shoulderY) / 2, r * 0.46, torsoLen * 0.55, 0, 0, 6.29); ctx.fill();
  // What it carries rides in front of the torso.
  if (c.carrying === "seed") { ctx.fillStyle = "#8a6b3a"; ctx.beginPath(); ctx.arc(c.x + c.dir * r * 0.4, hipY - torsoLen * 0.3, r * 0.2, 0, 6.29); ctx.fill(); }
  if (c.carrying === "log") { ctx.fillStyle = "#6e4f2a"; ctx.fillRect(c.x - r * 0.7, shoulderY - r * 0.24, r * 1.4, r * 0.3); }
  // Head, with eyes toward the facing direction.
  ctx.fillStyle = mid;
  ctx.beginPath(); ctx.arc(c.x, headY, headR, 0, 6.29); ctx.fill();
  for (const [ex, ey] of [[0.34, -0.08], [0.72, -0.08]]) {
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(c.x + c.dir * headR * ex - headR * 0.2, headY + headR * ey, headR * 0.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#10151d";
    ctx.beginPath(); ctx.arc(c.x + c.dir * headR * ex - headR * 0.2 + c.dir * headR * 0.07, headY + headR * ey, headR * 0.1, 0, 6.29); ctx.fill();
  }
  if (c.sickT > 0) {
    ctx.fillStyle = "rgba(110,200,90,0.9)";
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(c.x - r * 0.4 + k * r * 0.4, headY - headR - 5 - (k % 2) * 3, 2, 0, 6.29); ctx.fill(); }
  }
  if (ui.labels.checked) {
    ctx.fillStyle = "#cfe9ff"; ctx.font = "10px Inter,sans-serif";
    ctx.fillText("Sentient - " + c.state, c.x + r + 5, headY);
  }
}
let lastToastT = 0;
function loop(t) {
  const rawDt = Math.min((t - lastT) / 16.7, 3); lastT = t;
  // The caption queue's clock (v15): real elapsed time, capped
  // per frame so a backgrounded tab does not flush the queue.
  if (lastToastT) toastAdvance(Math.min(250, t - lastToastT));
  lastToastT = t;
  fps = fps * 0.92 + (60 / Math.max(rawDt, 0.01)) * 0.08;
  if (!paused) {
    checkAmbient(Math.min(rawDt, 2));
    stepNavInertia(Math.min(rawDt, 2));
    possessionTick(Math.min(rawDt, 2));
    if (view === "particle") {
      stepParticle(Math.min(rawDt, 2));
      stepQuantumPhenomena(Math.min(rawDt, 2));
      if (storyMode && story.phase === 2 && (frame % 6) === 0) evalAtomStability(Math.min(rawDt, 2) * 6);
    }
    else if (view === "molecular") stepMolecular(Math.min(rawDt, 2));
    else if (view === "cellular") {
      stepCellular(Math.min(rawDt, 2));
      if (storyMode && story.phase === 4 && !(story.cellular && story.cellular.complete)) evalCellularGoal(Math.min(rawDt, 2));
    }
    else if (view === "macro") {
      stepMacro(Math.min(rawDt, 2));
      if (storyMode && story.phase === 4 && story.cellular && story.cellular.complete) evalWorldGoal(Math.min(rawDt, 2));
      if (storyMode && story.phase === 5) evalLifeGoal(Math.min(rawDt, 2));
      if (storyMode && story.phase === 6) evalChainGoal(Math.min(rawDt, 2));
      if (storyMode && story.phase === 7) evalGardenGoal(Math.min(rawDt, 2));
      if (storyMode && story.phase === 8) evalSentGoal(Math.min(rawDt, 2));
    }
    else if (view === "planetary") {
      stepPlanetary(Math.min(rawDt, 2));
      if (storyMode && story.phase === 9 && !(story.tech && story.tech.complete)) evalTechGoal(Math.min(rawDt, 2));
      if (storyMode && story.phase === 9) evalDrakeGoal(Math.min(rawDt, 2));
      if (storyMode && story.checkpoints >= 10) evalDysonGoal(Math.min(rawDt, 2));
    }
    else if (view === "accelerator") stepAccelerator(Math.min(rawDt, 2));
    else if (view === "workshop") stepWorkshop(Math.min(rawDt, 2));
    else stepQuantum(Math.min(rawDt, 2));
  }
  if (view === "particle") drawParticle();
  else if (view === "molecular") drawMolecular();
  else if (view === "cellular") drawCellular();
  else if (view === "macro") drawMacro();
  else if (view === "planetary") drawPlanetary();
  else if (view === "accelerator") drawAccelerator();
  else if (view === "workshop") drawWorkshop();
  else drawQuantum();
  if (view !== "accelerator" && view !== "workshop") drawBrushRing();   // the cursor's footprint rides on top of every view (v16)
  if ((frame++ & 7) === 0) {
    if (view === "particle") ui.hud.textContent = particles.length + " particles - " + Math.round(fps) + " fps - " +
      stats.collisions + " collisions - " + stats.annihilations + " annihilations";
    else if (view === "molecular") ui.hud.textContent = atoms.length + " atoms - " + bonds.length + " bonds - " +
      life.moleculesBuilt + " molecules built - " + Math.round(fps) + " fps";
    else if (view === "cellular") { const pc = playerCell(); ui.hud.textContent = cells.length + " cells - " + cellFood.length + " food - " +
      (pc ? "your cell: mass " + Math.round(pc.mass) + ", " + cellMeta.evo + " evolution pts - " : "") +
      Math.round(fps) + " fps"; }
    else if (view === "macro") ui.hud.textContent = bodies.length + " bodies - " + trees.length + " trees - " + creatures.length + " creatures - " +
      "wind " + (windSpeedOf(weather) < 0.08 ? "calm" : (windDirXOf(weather) >= 0 ? "→" : "←")) + " " + windStrengthWord(weather).toLowerCase() + " - " +
      life.bodiesBroken + " broken - " + Math.round(fps) + " fps";
    else if (view === "planetary") ui.hud.textContent = planets.length + (planets.length === 1 ? " planet" : " planets") +
      (moons.length ? " - " + moons.length + (moons.length === 1 ? " moon" : " moons") : "") +
      (seeds.length ? " - " + seeds.length + (seeds.length === 1 ? " seed" : " seeds") + " flying" : "") +
      " - " + currentPlanet().name + " selected - " + Math.round(fps) + " fps";
    else if (view === "accelerator") ui.hud.textContent = "Particle Accelerator - " +
      (accelSession && accelSession.cooldown > 0 ? "ring cycling " + Math.ceil(accelSession.cooldown / 60) + "s" : "ring ready") +
      " - " + hiddenUnlocked.size + " hidden revealed this sitting - " + Math.round(fps) + " fps";
    else if (view === "workshop") ui.hud.textContent = "Workshop - " +
      (wsSession ? wsSession.parts.length + " parts on the bench" : "no bench open") +
      " - " + Math.round(fps) + " fps";
    else ui.hud.textContent = qparts.length + " quantum pieces - " + life.quantumBuilt + " combined - " +
      Math.round(fps) + " fps";
    if (view === "macro") { updateTerrainReadout(); syncPlaneSlider(); }
  }
  requestAnimationFrame(loop);
}
/* The pointer's terrain readout (Terrain, v10): over the macro
   scene, the small line under the stage names the altitude and
   the local air temperature under the pointer, and the climate
   of the zone it is in. */
function updateTerrainReadout() {
  const elx = document.getElementById("terrainReadout");
  if (!elx) return;
  if (view !== "macro" || !pointerPos) { elx.textContent = ""; return; }
  const wx = wrapWorldX(screenToWorld(pointerPos, "macro").x);
  const alt = altitudeAt(wx);
  const lt = localTempAt(wx);
  elx.textContent = "Altitude " + alt.toFixed(0) + " m - local temp " + lt.toFixed(1) + " C - " +
    (CLIMATES[climateAt(wx)] || CLIMATES.temperate).name + " zone - Plane " +
    Math.round(wx).toLocaleString("en-US") + " m of " + macroWorldW().toLocaleString("en-US") + " m";
}

/* ---------- The brush ring: the footprint at the cursor (v16) ----------
   Every brush-like tool shows its CURRENT effective radius as a
   ring at the pointer, drawn on the canvas overlay pass each
   frame at the live pointer position. The radius is in world
   units from brushRadiusFor (the same numbers the tools
   themselves use) and is scaled through the view's camera, so
   the ring grows and shrinks with zoom and rides the Macro
   plane scroll exactly like the world under it. The slider is
   read fresh every frame, so a size change shows on the next
   frame. Style follows the tool family: placement brushes get
   a soft filled tint, removal tools (eraser, break bonds,
   uproot, the cosmic eraser) get a dashed ring, and the
   terrain brushes get a double ring; the color is the selected
   item's own bank color. The ring hides when the pointer
   leaves the canvas, when the game screen is not the active
   screen, and while any overlay (bank, menu, welcome, story
   cards) is open. It is pure canvas paint: it intercepts no
   input and the simulation never reads it. Tools without a
   size control still show their fixed radius: terrain brushes
   use TERRAIN_RULES.brushRadius, uproot its 32px reach, the
   black hole its own radius, and the cosmic stamps a fixed
   point-stamp footprint (which widens to an anomaly's scrub
   reach while the pointer is over one). */
const RING_OVERLAY_IDS = ["bankOverlay", "menuLayer", "welcomeOverlay", "checkpointOverlay", "completeOverlay", "anomalyOverlay", "cellOverlay"];
function brushRadiusFor(v, item, pWorld) {
  v = v || view;
  item = item || currentItem();
  if (!item) return 0;
  const b = parseFloat(ui.brush.value) || 14;
  if (v === "planetary" && pWorld) {
    // Scrubbing is the one radius-based hand in space: over an
    // anomaly, the ring is that anomaly's scrub reach.
    const sc = orbitScale(W, H) || 1;
    for (const an of anomalies) {
      if (an.integrity <= 0) continue;
      const sp = unitsToStage(an.ux, an.uy);
      if (Math.hypot(pWorld.x - sp.x, pWorld.y - sp.y) <= (an.r + 6) * sc) return (an.r + 6) * sc;
    }
  }
  // The Tool Bank (v20): when a tool other than the Brush is in
  // hand, the ring is THAT tool's footprint, whatever the bank
  // item says. Grab and Remove scale with the brush slider, like
  // the eraser they grew from.
  const tk = typeof activeTool === "function" ? activeTool(v) : "brush";
  if (tk === "navigate") return 0;
  if (tk === "grab") return grabRadius();
  if (tk === "gust") return gustRadius();
  if (tk === "remove") return eraseRadius();
  if (tk === "raiseland" || tk === "lowerland") return TERRAIN_RULES.brushRadius;
  if (tk === "uproot") return 32;
  if (item.kind === "tool") {
    switch (item.tool) {
      case "eraser": case "breakbonds": case "cosmiceraser": return eraseRadius();
      case "gust": return gustRadius();
      case "raiseland": case "lowerland": return TERRAIN_RULES.brushRadius;
      case "uproot": return 32;
      case "blackhole": return 13;
      default: return 14;   // cosmic stamps and the planet seed: a point footprint
    }
  }
  if (v === "particle") return Math.max(6, b / 2);       // the spray lands inside half the slider's span
  if (v === "quantum" || v === "molecular") return 8;    // one piece at the point, a small jitter halo
  if (v === "macro") { const mt = MATERIALS[item.type]; return mt ? mt.r : 10; }
  return 14;
}
function brushRingStyleFor(item) {
  if (item && item.kind === "tool") {
    if (item.tool === "raiseland" || item.tool === "lowerland") return "double";
    if (item.tool === "eraser" || item.tool === "breakbonds" ||
        item.tool === "cosmiceraser" || item.tool === "uproot") return "dash";
  }
  return "fill";
}
function brushRingState() {
  if (!pointerPos) return { visible: false };
  const gv = document.getElementById("gameView");
  if (gv && gv.style && gv.style.display && gv.style.display !== "flex") return { visible: false };
  for (const id of RING_OVERLAY_IDS) {
    const o = document.getElementById(id);
    if (o && o.classList && o.classList.contains("open")) return { visible: false };
  }
  // Navigate in hand (or a pan in flight) means no ring at
  // all: the hand is the cursor then, and the cursor says so.
  if (typeof activeTool === "function" && activeTool(view) === "navigate") return { visible: false };
  if (drag && drag.mode === "pan") return { visible: false };
  const item = currentItem();
  if (!item) return { visible: false };
  const pWorld = screenToWorld(pointerPos, view);
  const rWorld = brushRadiusFor(view, item, pWorld);
  if (!(rWorld > 0)) return { visible: false };
  // The ring wears the active tool's face (v20): Grab draws
  // inward ticks, Gust draws chevrons that lean with the drag,
  // Remove is the dashed red ring, the terrain tools keep their
  // double ring. With the Brush in hand, nothing changes: the
  // ring is the bank item's, as it has been since v16.
  const tk = typeof activeTool === "function" ? activeTool(view) : "brush";
  let style = brushRingStyleFor(item), color = item.color || "#cfe9ff", tool = item.tool || null;
  if (tk === "grab") { style = "grab"; color = "#1fe2ff"; tool = "grab"; }
  else if (tk === "gust") { style = "gust"; color = "#7bf1ff"; tool = "gust"; }
  else if (tk === "remove") { style = "dash"; color = "#ff5252"; tool = "remove"; }
  else if (tk === "raiseland" || tk === "lowerland") { style = "double"; tool = tk; }
  else if (tk === "uproot") { style = "dash"; tool = "uproot"; }
  return {
    visible: true, x: pointerPos.x, y: pointerPos.y,
    r: rWorld * camOf(view).scale, rWorld: rWorld,
    color, style,
    itemId: item.id, tool, activeTool: tk,
    dragging: !!drag, dragVx: drag ? drag.vx : 0, dragVy: drag ? drag.vy : 0
  };
}
function drawBrushRing() {
  const s = brushRingState();
  if (!s.visible) return;
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.beginPath();
  ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
  if (s.style === "fill") { ctx.globalAlpha = 0.10; ctx.fillStyle = s.color; ctx.fill(); }
  if (ctx.setLineDash) ctx.setLineDash(s.style === "dash" ? [7, 6] : []);
  ctx.globalAlpha = 0.85; ctx.strokeStyle = s.color; ctx.lineWidth = 1.6;
  ctx.stroke();
  if (s.style === "double" && s.r > 6) {
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r - 4.5, 0, Math.PI * 2); ctx.stroke();
  }
  if (s.style === "grab" && s.r > 8) {
    // Inward ticks: four short strokes reaching for the center.
    ctx.globalAlpha = 0.9;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(a) * s.r, s.y + Math.sin(a) * s.r);
      ctx.lineTo(s.x + Math.cos(a) * (s.r - 7), s.y + Math.sin(a) * (s.r - 7));
      ctx.stroke();
    }
  }
  if (s.style === "gust") {
    // Chevrons leaning with the drag: while a gust drag runs
    // they point along it; at rest they point gently right.
    const sp = Math.hypot(s.dragVx || 0, s.dragVy || 0);
    const a = s.dragging && sp > 0.2 ? Math.atan2(s.dragVy, s.dragVx) : 0;
    ctx.globalAlpha = s.dragging ? 0.95 : 0.5;
    for (let k = -1; k <= 1; k++) {
      const cxp = s.x + Math.cos(a) * k * 9, cyp = s.y + Math.sin(a) * k * 9;
      ctx.beginPath();
      ctx.moveTo(cxp + Math.cos(a + 2.5) * 6, cyp + Math.sin(a + 2.5) * 6);
      ctx.lineTo(cxp, cyp);
      ctx.lineTo(cxp + Math.cos(a - 2.5) * 6, cyp + Math.sin(a - 2.5) * 6);
      ctx.stroke();
    }
  }
  if (ctx.setLineDash) ctx.setLineDash([]);
  ctx.restore();
}

/* ---------- Tools ---------- */
/* The tools' effective radii live in exactly one place, so the
   brush ring at the cursor (below) can never drift from what a
   tool actually does. */
function eraseRadius() { return parseFloat(ui.brush.value) * 1.6 + 12; }
function gustRadius() { return parseFloat(ui.brush.value) * 4 + 30; }
function eraseAt(p) {
  if (view === "macro" && macroLockedNow()) return refuseLocked();
  const R = eraseRadius();
  if (view === "quantum") {
    qparts = qparts.filter(q => Math.hypot(q.x - p.x, q.y - p.y) > R);
  } else if (view === "particle") {
    particles = particles.filter(q => Math.hypot(q.x - p.x, q.y - p.y) > R);
  } else if (view === "molecular") {
    const gone = new Set(atoms.filter(a => Math.hypot(a.x - p.x, a.y - p.y) <= R));
    atoms = atoms.filter(a => !gone.has(a));
    bonds = bonds.filter(b => !gone.has(b.a) && !gone.has(b.b));
  } else {
    // An Eraser touch near dune grains frees them back to loose sand;
    // grains inside the erase radius itself are erased as usual.
    const freedIds = new Set();
    for (const b of bodies) {
      if (b.form === "dune" && Math.hypot(b.x - p.x, b.y - p.y) <= R + 18 && freeDuneGrain(b)) freedIds.add(b.id);
    }
    bodies = bodies.filter(b => Math.hypot(b.x - p.x, b.y - p.y) > R + b.r * 0.4);
    if (freedIds.size && bodies.some(b => freedIds.has(b.id))) { life.duneBreaks++; life.combinedBreaks++; checkCombinedBreaks(); }
  }
}
function breakBondsAt(p) {
  const R = eraseRadius();
  bonds = bonds.filter(b => Math.hypot((b.a.x + b.b.x) / 2 - p.x, (b.a.y + b.b.y) / 2 - p.y) > R);
}
function gustAt(p, dvx, dvy) {
  if (view === "macro" && macroLockedNow()) return refuseLocked();
  const R = gustRadius();
  let freed = false;
  for (const b of bodies) {
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < R) {
      const f = (1 - d / R) * 0.09 / Math.sqrt(b.mass); b.vx += dvx * f * 10; b.vy += dvy * f * 10;
      // A gust blows dune grains loose again; wet sand is too heavy and sticky to blow apart.
      if (b.form === "dune") freed = freeDuneGrain(b) || freed;
    }
  }
  if (freed) { life.duneBreaks++; life.combinedBreaks++; checkCombinedBreaks(); }
  // A hard enough gust tears a tree up by its roots.
  if (Math.hypot(dvx, dvy) > 7) {
    for (const tr of [...trees]) {
      if (Math.hypot(tr.x - p.x, tr.y - 24 - p.y) < R) uprootTree(tr, "gust");
    }
  }
}

/* ---------- Input: spawn, drag, fling, tools ---------- */
let drag = null;
function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function spawnDragAt(p, item, vx, vy, force) {
  if (view === "macro" && macroLockedNow()) return refuseLocked();
  const brushR = parseFloat(ui.brush.value);
  if (view === "quantum") {
    if (!force && drag && drag.lastSpawn && Math.hypot(p.x - drag.lastSpawn.x, p.y - drag.lastSpawn.y) < 13) return;
    spawnQ(item.type, p.x + (Math.random() - 0.5) * 6, p.y + (Math.random() - 0.5) * 6, vx * 0.2, vy * 0.2);
    if (drag) drag.lastSpawn = p;
  } else if (view === "particle") {
    const n = Math.max(1, Math.round(brushR / 3));
    for (let i = 0; i < n; i++) spawn(item.type, p.x + (Math.random() - 0.5) * brushR, p.y + (Math.random() - 0.5) * brushR, vx * 0.15, vy * 0.15);
  } else if (view === "molecular") {
    if (!force && drag && drag.lastSpawn && Math.hypot(p.x - drag.lastSpawn.x, p.y - drag.lastSpawn.y) < 15) return;
    spawnAtom(item.type, p.x + (Math.random() - 0.5) * 6, p.y + (Math.random() - 0.5) * 6, vx * 0.2, vy * 0.2);
    if (drag) drag.lastSpawn = p;
  } else if (view === "cellular") {
    // The living medium's bank (v20): food and toxins lay down
    // in a thin stream while dragging; a cell is an entity, one
    // per click, like the Macro creature.
    if (item.type === "cellspawn") {
      if (!force) return;
      spawnCell(p.x, p.y, {});
      if (drag) drag.lastSpawn = p;
    } else {
      if (!force && drag && drag.lastSpawn && Math.hypot(p.x - drag.lastSpawn.x, p.y - drag.lastSpawn.y) < 13) return;
      if (item.type === "celltoxin") spawnCellToxin(p.x + (cellRand() - 0.5) * 10, p.y + (cellRand() - 0.5) * 10);
      else spawnCellFood(item.type === "cellprotein" ? "protein" : "plant",
        p.x + (cellRand() - 0.5) * brushR, p.y + (cellRand() - 0.5) * brushR);
      if (drag) drag.lastSpawn = p;
    }
  } else if (item.type === "creature") {
    // A creature is an entity, not a material body: one per click,
    // never sprayed by dragging. Mostly species A; now and then the
    // other species wanders in instead.
    if (!force) return;
    spawnCreature(p.x, Math.random() < 0.3 ? "B" : "A");
    if (drag) drag.lastSpawn = p;
  } else {
    const t = MATERIALS[item.type];
    if (!force && drag && drag.lastSpawn && Math.hypot(p.x - drag.lastSpawn.x, p.y - drag.lastSpawn.y) < t.r * 1.7) return;
    spawnBody(item.type, p.x, p.y, vx * 0.25, vy * 0.25);
    if (drag) drag.lastSpawn = p;
  }
}
canvas.addEventListener("pointerdown", e => {
  // The accelerator view is a console, not a canvas sandbox:
  // the ring takes no brush.
  if (view === "accelerator") return;
  // The Workshop (v18) works its own bench: parts are placed,
  // dragged, and bound there, in raw stage coordinates.
  if (view === "workshop") {
    workshopPointerDown(pos(e));
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  const item = currentItem();
  // Every view reads world coordinates (v15): the camera turns
  // the stage point into a world point before anything uses it,
  // so tools land where the player points at any zoom. Macro's
  // plane loops, so its x wraps into the world.
  const p = screenToWorld(pos(e), view);
  if (view === "macro") p.x = wrapWorldX(p.x);
  // Possession selection (v22): with the Navigate tool, a press
  // that lands on an entity selects it for possession instead
  // of panning; a press on empty ground still pans.
  if (activeTool(view) === "navigate" && (view === "cellular" || view === "macro" || view === "planetary")) {
    const hit = pickEntityAt(p.x, p.y);
    if (hit) { selectEntity(hit.kind, hit.ref); canvas.setPointerCapture(e.pointerId); return; }
  }
  // Drag navigation (v20): the Navigate tool, a held Space, or
  // the middle button makes this press a pan and nothing else.
  // No tool fires, nothing is painted; the camera follows the
  // hand. It works even on a locked ecosphere: watching is
  // always allowed.
  if (isPanPointer(e)) {
    drag = { last: pos(e), vx: 0, vy: 0, t: performance.now(), mode: "pan", lastSpawn: null };
    canvas.setPointerCapture(e.pointerId);
    syncNavCursor();
    return;
  }
  // A locked ecosphere (v13) takes no touch at all on its surface:
  // no spawning, no tools, no terrain edits. Watching still works.
  if (view === "macro" && macroLockedNow()) { refuseLocked(); return; }
  if (view === "planetary") {
    // Civilization features (v17): an armed laser fires before
    // anything else in space is touched, and an armed array
    // speaks to the world it is pointed at.
    if (laserArm) {
      const lc = civForPlanet(laserArm);
      if (lc) {
        const shot = laserFireAt(lc, laserArm, p);
        if (shot) {
          drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode: "drake", lastSpawn: null };
          canvas.setPointerCapture(e.pointerId);
          return;
        }
      } else laserArm = null;
    }
    if (contactArm) {
      const cc = civs.find(c => c.id === contactArm);
      const hitW = planetAtPoint(p);
      if (cc && hitW && !civManages(cc, hitW.id)) {
        const r = attemptContact(cc, hitW.id);
        if (!r.ok) showToast(r.reason);
        contactArm = null;
        renderPlanetInfo();
        drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode: "drake", lastSpawn: null };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      if (!cc || !hitW) { contactArm = null; renderPlanetInfo(); }
    }
    // The Tool Bank in orbit (v20): Grab takes hold of a seed
    // or a comet before anything else can claim the press, and
    // Remove and Scrub are their own drags. The Brush keeps the
    // classic behavior below.
    const ptool = activeTool("planetary");
    if (ptool === "grab") {
      const g = planetaryGrabStart(p);
      if (g) {
        drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode: "grab-seed", grabKind: g.kind, grabId: g.id, lastSpawn: null };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (ptool === "remove") {
      removeToolAt(p);
      drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode: "remove", lastSpawn: null };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (ptool === "scrub") {
      drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode: "drake", lastSpawn: null };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // Drake (v14): a comet under the tap dies before anything
    // else in space is touched.
    if (drakePointerDown(p)) {
      drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode: "drake", lastSpawn: null };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // Space has no spawning: a click selects a planet, or paints the
    // selected one with the current cosmic tool. Dragging keeps
    // painting; the drag mode records which of the two happened.
    const hit = planetaryPointer(p, item);
    drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode: (hit === "painted" || hit === "star-painted") ? "cosmic" : (hit === "seed-dropped" ? "seed" : "planet"), lastSpawn: null };
    if (hit === "seed-dropped") {
      // A flick of the drag bends the new seed's velocity on release.
      drag.seedId = seeds.length ? seeds[seeds.length - 1].id : null;
      drag.seedStart = p;
    }
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  // The Tool Bank (v20): the hand in use decides what a press
  // means. With the Brush in hand, everything is exactly as it
  // was: the bank item drives. Any other tool overrides the
  // item for as long as it is held.
  const tool = activeTool();
  if (tool === "brush" && item.kind === "tool" && item.tool === "blackhole") {
    holes.push({ x: p.x, y: p.y, mass: 160, r: 13 }); life.holesCreated++;
    if (160 > life.maxHoleMass) life.maxHoleMass = 160;
    unlock("event-horizon"); showToast("Black hole placed. Pick another item in the bank when you are done.");
    return;
  }
  let mode;
  if (tool === "grab") mode = "grab";
  else if (tool === "gust") mode = "gust";
  else if (tool === "remove") mode = "remove";
  else if (tool === "raiseland" || tool === "lowerland" || tool === "uproot") mode = tool;
  else mode = item.kind === "tool" ? item.tool : "spawn";
  drag = { last: p, vx: 0, vy: 0, t: performance.now(), mode, lastSpawn: null, tool };
  canvas.setPointerCapture(e.pointerId);
  if (drag.mode === "eraser") eraseAt(p);
  else if (drag.mode === "remove") removeToolAt(p);
  else if (drag.mode === "grab") grabPull(p);
  else if (drag.mode === "breakbonds") breakBondsAt(p);
  else if (drag.mode === "uproot") uprootAt(p);
  else if (drag.mode === "raiseland") editTerrain(p.x, 1, 8);
  else if (drag.mode === "lowerland") editTerrain(p.x, -1, 8);
  else if (drag.mode === "spawn") spawnDragAt(p, item, 0, 0, true);
  // In the water, a held pointer is also a destination: your
  // cell swims for it while the press lasts (v20).
  if (view === "cellular") cellPointer = { x: p.x, y: p.y };
});
let pointerPos = null;
canvas.addEventListener("pointerleave", () => { pointerPos = null; });
canvas.addEventListener("pointermove", e => {
  pointerPos = pos(e);
  updateTerrainReadout();
  if (view === "workshop") { workshopPointerMove(pos(e)); return; }
  if (!drag) return;
  if (drag.mode === "pan") {
    // The pan runs on screen px, not world points: the hand
    // moves, the world follows, the fling is measured in the
    // hand's own units.
    const sp = pos(e), now2 = performance.now(), dtm2 = Math.max(now2 - drag.t, 1);
    drag.vx = (sp.x - drag.last.x) / dtm2 * 16; drag.vy = (sp.y - drag.last.y) / dtm2 * 16;
    panBy(view, sp.x - drag.last.x, sp.y - drag.last.y);
    drag.last = sp; drag.t = now2;
    return;
  }
  const p = screenToWorld(pos(e), view), now = performance.now(), dtm = Math.max(now - drag.t, 1);
  if (view === "macro") {
    p.x = wrapWorldX(p.x);
    // A drag that crosses the seam keeps its continuity: the
    // point unwraps next to the drag's last position instead of
    // teleporting the width of the world (which would read as a
    // violent fling). Spawns at an unwrapped x wrap in the step.
    const ww = macroWorldW();
    if (Math.abs(p.x - drag.last.x) > ww / 2) p.x += drag.last.x > p.x ? ww : -ww;
  }
  drag.vx = (p.x - drag.last.x) / dtm * 16; drag.vy = (p.y - drag.last.y) / dtm * 16;
  if (view === "cellular" && drag.mode !== "pan") cellPointer = { x: p.x, y: p.y };
  // Drake (v14): in Planetary view every press-drag also works
  // the sky: it scrubs the anomalies it crosses, and a fast pass
  // near a comet swats it off its course. A grabbed seed or a
  // Remove drag works its own errand instead (v20).
  if (view === "planetary") {
    if (drag.mode === "grab-seed") planetaryGrabMove(drag, p);
    else if (drag.mode === "remove") removeToolAt(p);
    else drakePointerDrag(p, Math.hypot(p.x - drag.last.x, p.y - drag.last.y));
  }
  if (drag.mode === "spawn") spawnDragAt(p, currentItem(), drag.vx, drag.vy, false);
  else if (drag.mode === "grab") grabPull(p);
  else if (drag.mode === "remove" && view !== "planetary") removeToolAt(p);
  else if (drag.mode === "eraser") eraseAt(p);
  else if (drag.mode === "breakbonds") breakBondsAt(p);
  else if (drag.mode === "uproot") uprootAt(p);
  else if (drag.mode === "raiseland") editTerrain(p.x, 1, 2.5);
  else if (drag.mode === "lowerland") editTerrain(p.x, -1, 2.5);
  else if (drag.mode === "gust") gustToolAt(p, drag.vx, drag.vy);
  else if (drag.mode === "cosmic" && Math.hypot(p.x - drag.last.x, p.y - drag.last.y) > 14) planetaryPointer(p, currentItem());
  drag.last = p; drag.t = now;
});
canvas.addEventListener("pointerup", e => {
  if (view === "workshop") { workshopPointerUp(); return; }
  if (!drag) return;
  // The Tool Bank's release (v20): a grabbed handful keeps the
  // drag's velocity, and a held seed is thrown onto its course.
  // A pan keeps a little of its speed too, and settles.
  if (drag.mode === "pan") { panFling(view, drag.vx, drag.vy); }
  if (drag.mode === "grab") grabFling(drag.last, drag.vx, drag.vy);
  if (drag.mode === "grab-seed") planetaryGrabRelease(drag);
  if (view === "cellular") cellPointer = null;
  if (drag.mode === "seed" && drag.seedId && drag.seedStart) {
    const dx = drag.last.x - drag.seedStart.x, dy = drag.last.y - drag.seedStart.y;
    if (Math.hypot(dx, dy) > 20) {
      const s = seeds.find(x => x.id === drag.seedId);
      if (s) { s.vx += dx * 0.004; s.vy += dy * 0.004; persistOrbits(); }
    }
  }
  if (drag.mode === "spawn" && view === "particle") {
    for (let i = 0; i < 6; i++) spawn(currentItem().type, drag.last.x, drag.last.y, drag.vx * (0.5 + Math.random() * 0.4), drag.vy * (0.5 + Math.random() * 0.4));
  }
  drag = null;
  syncNavCursor();
});
/* Camera gestures (v15): the wheel zooms toward the pointer in
   every view (shift+wheel scrolls the Macro plane instead), a
   two-finger pinch zooms on touch, and the on-screen + and -
   buttons zoom on the center. A double-click on empty space
   resets the camera to 100%. */
canvas.addEventListener("wheel", e => {
  e.preventDefault();
  if (view === "accelerator" || view === "workshop") return;
  if (e.shiftKey && view === "macro") {
    macroScrollX += (e.deltaY + e.deltaX) * 0.6;
    clampMacroScroll(); syncPlaneSlider();
    return;
  }
  const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
  setCamScale(view, camOf(view).scale * f, pos(e));
}, { passive: false });
const activePointers = new Map();
let pinchState = null;
canvas.addEventListener("pointerdown", e => {
  if (view === "accelerator" || view === "workshop") return;
  activePointers.set(e.pointerId, pos(e));
  if (activePointers.size === 2) {
    const [a, b] = [...activePointers.values()];
    pinchState = { d: Math.hypot(a.x - b.x, a.y - b.y), scale: camOf(view).scale };
    drag = null;   // the pinch takes the gesture over from any drag in flight
  }
});
canvas.addEventListener("pointermove", e => {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, pos(e));
  if (pinchState && activePointers.size === 2) {
    const [a, b] = [...activePointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchState.d > 0) setCamScale(view, pinchState.scale * d / pinchState.d, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
});
const endPinchPointer = e => { activePointers.delete(e.pointerId); if (activePointers.size < 2) pinchState = null; };
canvas.addEventListener("pointerup", endPinchPointer);
canvas.addEventListener("pointercancel", endPinchPointer);
/* Plane travel keys: arrows or A/D slide the Macro viewport. */
document.addEventListener("keydown", e => {
  if (view !== "macro") return;
  const tag = (e.target && e.target.tagName) || "";
  if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
  const gv = document.getElementById("gameView");
  if (!gv || gv.style.display !== "flex") return;
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { macroScrollX -= 70; clampMacroScroll(); syncPlaneSlider(); }
  else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { macroScrollX += 70; clampMacroScroll(); syncPlaneSlider(); }
});

/* Double-click a planet to land on its surface: its own macro scene,
   tinted by its record. Zooming back out returns to the system with
   that planet still selected. A double-click that lands on no
   planet resets the camera instead (v15). */
canvas.addEventListener("dblclick", e => {
  if (view !== "planetary") { resetCamera(view); return; }
  if (storyMode) return;
  const p = screenToWorld(pos(e), "planetary");
  const layout = planetLayout(planets, selectedPlanetId, W, H);
  for (const m of moons) {
    const spot = moonScreenPos(m, layout);
    if (spot && Math.hypot(p.x - spot.x, p.y - spot.y) <= spot.r + 3) {
      selectPlanet(m.id);
      goToView("macro");
      showToast("Surface: " + m.name + ". Zoom back out to Planetary when you are done.");
      return;
    }
  }
  for (const pl of planets) {
    const spot = layout[pl.id];
    if (spot && Math.hypot(p.x - spot.x, p.y - spot.y) <= spot.r) {
      selectPlanet(pl.id);
      goToView("macro");
      showToast("Surface: " + pl.name + ". Zoom back out to Planetary when you are done.");
      return;
    }
  }
  resetCamera("planetary");   // empty space: the camera comes home
});

/* ---------- Particle Bank popup ---------- */
function updateReadout() {
  const item = currentItem();
  ui.curGlyph.textContent = item.glyph; ui.curGlyph.style.color = item.color;
  ui.curName.textContent = item.name;
  updateToolReadout();
}
function buildBankCats() {
  const cur = ui.bankCat.value;
  // Views outside the ladder (the accelerator, v17) have no
  // bank of their own; the category list simply stays generic.
  let cats = BANK_CATS[view] || ["All"];
  if (storyMode) {
    cats = ["All"];
    storyBankItems(view).forEach(i => { if (!cats.includes(i.cat)) cats.push(i.cat); });
  }
  // The Hidden category appears while any hidden particle is
  // unlocked this sitting (v17). Copy before pushing: the
  // freeplay list is the shared BANK_CATS array.
  if ((view === "quantum" || view === "particle") && hiddenUnlocked.size && !cats.includes("Hidden")) {
    cats = cats.slice();
    cats.push("Hidden");
  }
  ui.bankCat.innerHTML = cats.map(c => "<option value='" + c + "'>" + c + "</option>").join("");
  ui.bankCat.value = cats.includes(cur) ? cur : "All";
}
function renderBank() {
  const cat = ui.bankCat.value || "All", q = (ui.bankSearch.value || "").trim().toLowerCase();
  const items = storyBankItems(view).filter(i => (cat === "All" || i.cat === cat) && (!q || i.name.toLowerCase().includes(q)));
  ui.bankGrid.innerHTML = items.map(i => {
    return "<button type='button' class='tile" + (brush[view] === i.id ? " sel" : "") + "' data-item='" + i.id + "'>" +
      "<span class='tg' style='color:" + i.color + "'>" + i.glyph + "</span><span class='tn'>" + i.name + "</span></button>";
  }).join("") ||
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
  // Zoom ladder keys: + and - step one band. Freeplay Sandbox, plus
  // the Story epilogue once the Chain of Life has unlocked it
  // (stepZoom itself refuses every other Story step).
  if ((e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") && (!storyMode || story.planetaryUnlocked) &&
      !/INPUT|TEXTAREA|SELECT/.test(tag) && document.getElementById("gameView").style.display === "flex") {
    const dir = (e.key === "+" || e.key === "=") ? 1 : -1;
    // Freeplay has no walls (v14, Hayden's standing rule): the
    // keys step one band, always. The v11 slide-past-a-locked-
    // Atomic rule went with the Freeplay gate; the discovery gate
    // binds Story only, and stepZoom guards Story's ladder itself.
    stepZoom(dir);
  }
});

/* ---------- View switching ---------- */
function switchView(v, silent) {
  if (!BANK[v]) return;
  // Leaving the accelerator always goes through its own door
  // (v17): the console closes and the view settles back first.
  if (view === "accelerator" && v !== "accelerator") exitAccelerator();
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
  syncDensityUI();
  if (typeof syncToolUI === "function") syncToolUI();
  if (typeof syncCellUI === "function") syncCellUI();
  buildBankCats(); updateReadout(); closeBank();
  if (!had) seedOpeningScene(v);
  if (v === "molecular") detectAndCount();
  if (typeof updateZoomUI === "function") updateZoomUI();
  if (!silent) showToast("View: " + (ZOOM_LABELS[v] || (v[0].toUpperCase() + v.slice(1))) + ". Your other scenes are saved and waiting.");
  // Story epilogue: the first entry into Planetary with the Chain
  // complete derives Home from the macro world the player built
  // and finishes the story.
  if (storyMode && v === "planetary" && story.planetaryUnlocked && !story.epilogueDone &&
      typeof completeEpilogue === "function") completeEpilogue();
  // The GUI pass (v21): every view change re-runs the strip
  // matrix, the mode tag, the tool readout, and the
  // screen-reader view summary, so the chrome always agrees
  // with the view on stage.
  applyStripMatrix();
  updateModeTag();
  updateToolReadout();
  updateSrSummary();
}

/* ----- The GUI structural pass (v21) -----
   The control strip is three groups: HAND (what you hold,
   every view), WORLD (the view's own physics, a few primary
   sliders per view), and LENS (how you look, every view).
   The per-view visibility matrix is DATA: which World
   sliders are primary in each view, and which ride behind
   the World settings disclosure. A slider a view never reads
   never renders there. The Accelerator and the Workshop are
   focused instruments: their strips are empty and the sheet
   on stage is the whole interface. */
const STRIP_MATRIX = {
  quantum:     { world: ["gravity", "temp", "timescale"], extra: ["sol", "brush"] },
  particle:    { world: ["electro", "temp", "timescale"], extra: ["gravity", "sol", "brush"] },
  molecular:   { world: ["temp", "timescale", "brush"], extra: ["gravity", "electro", "sol"] },
  cellular:    { world: ["sol", "timescale", "brush"], extra: ["gravity", "electro", "temp"] },
  macro:       { world: ["gravity", "temp", "timescale"], extra: ["electro", "sol", "brush"] },
  planetary:   { world: ["timescale", "brush"], extra: ["gravity", "electro", "temp", "sol"] },
  accelerator: { world: [], extra: [] },
  workshop:    { world: [], extra: [] }
};
const STRIP_SLIDERS = { gravity: "grpGravity", electro: "electroGrp", temp: "grpTemp", sol: "grpSol", timescale: "grpTimescale", brush: "grpBrush" };
const STRIP_CLEAR_VIEWS = ["quantum", "particle", "molecular", "cellular", "macro"];
let worldMoreOpen = false;
function applyStripMatrix() {
  const m = STRIP_MATRIX[view] || STRIP_MATRIX.macro;
  for (const key of Object.keys(STRIP_SLIDERS)) {
    const el = ui[STRIP_SLIDERS[key]];
    if (!el) continue;
    // Electromagnetism is Atomic's own slider: it renders
    // there and nowhere else, whatever the matrix says.
    if (key === "electro") { el.style.display = view === "particle" ? "" : "none"; continue; }
    // In Story the Sol slider does not render at all: the
    // star is the story's to move, and the goal card says so.
    if (key === "sol" && storyMode) { el.style.display = "none"; continue; }
    if (m.world.includes(key)) el.style.display = "";
    else if (m.extra.includes(key)) el.style.display = worldMoreOpen ? "" : "none";
    else el.style.display = "none";
  }
  if (ui.grpWorldMore) ui.grpWorldMore.style.display = m.extra.length ? "" : "none";
  if (ui.stripWorld) ui.stripWorld.style.display = (m.world.length || m.extra.length) ? "" : "none";
  // Clear lives in the Hand group, in exactly the views that
  // own a clearable scene. It never renders in Planetary,
  // where Clear used to fall through and clear Macro's world.
  if (ui.grpClear) ui.grpClear.style.display = STRIP_CLEAR_VIEWS.includes(view) ? "" : "none";
  if (ui.worldMoreBtn) ui.worldMoreBtn.textContent = worldMoreOpen ? "Fewer world settings" : "World settings";
}
/* The header's mode tag: the mode and, in Story, the phase
   you are in. Points never ride the header; they live in
   the Journey panel, where they are explained. */
function updateModeTag() {
  if (!ui.modeTag) return;
  if (!storyMode) { ui.modeTag.textContent = "SANDBOX"; return; }
  const phaseName = story.phase === 4 && !(story.cell && story.cell.emerged) ? "Cellular" : (PHASE_NAMES[story.phase] || "Story");
  ui.modeTag.textContent = "STORY: " + phaseName.toUpperCase();
}
/* The tool readout: one line under the strip saying what the
   tool in hand does HERE: its reach, its limit, its refusal.
   The ring shows the reach; the line names it. */
function updateToolReadout() {
  const el = ui.toolReadout;
  if (!el) return;
  const tool = activeTool(view);
  const r = Math.round(brushRadiusFor(view));
  let line = "";
  if (tool === "brush") {
    const item = currentItem();
    line = "Brush: " + (item ? item.name : "nothing selected") + ", radius " + r + ". Click or drag to paint; hold Shift for a straight line.";
  } else if (tool === "navigate") {
    line = "Navigate: drag to pan this view. Double-click empty space to reset the camera.";
  } else if (tool === "grab") {
    line = view === "macro"
      ? "Grab: reach " + r + ". Bodies over " + GRAB_BODY_MASS + " mass are too heavy to lift; living creatures and trees refuse the hand entirely."
      : "Grab: reach " + r + ". Click a body to lift it, drag to carry, release to set it down.";
  } else if (tool === "gust") {
    line = "Gust: reach " + r + ". Click to push the air; the wind takes light bodies and leaves heavy ones.";
  } else if (tool === "remove") {
    line = view === "planetary" ? "Remove: refuses civilization home worlds."
      : view === "cellular" ? "Remove: refuses your own cell."
      : view === "macro" ? "Remove: reach " + r + ". Refuses sentient beings."
      : "Remove: reach " + r + ". Click a body to take it out of the world.";
  } else if (tool === "raiseland") {
    line = "Raise Land: raises the terrain under the brush and dries what it lifts clear of the water.";
  } else if (tool === "lowerland") {
    line = "Lower Land: lowers the terrain under the brush; what sinks below the waterline floods.";
  } else if (tool === "uproot") {
    line = "Uproot: reach 32. Tears out trees and shrubs whole, so the seed chooses again.";
  } else if (tool === "scrub") {
    line = "Scrub: clears phenomena and loose energy where you point.";
  }
  el.textContent = line;
}
/* Accessibility (v21, GUI pass 4.17): the caption queue is
   mirrored into a polite live region, and every view change
   posts a one-line summary for screen readers. */
function updateSrSummary() {
  const el = ui.srViewSummary;
  if (!el) return;
  const name = ZOOM_LABELS[view] || (view[0].toUpperCase() + view.slice(1));
  let counts = "";
  if (view === "quantum") counts = qparts.length + " quantum particles";
  else if (view === "particle") counts = particles.length + " particles";
  else if (view === "molecular") counts = atoms.length + " atoms, " + bonds.length + " bonds";
  else if (view === "cellular") counts = cells.length + " cells in the medium";
  else if (view === "macro") counts = bodies.length + " bodies, " + creatures.length + " creatures";
  else if (view === "planetary") counts = planets.length + " worlds, " + civs.filter(c => !c.extinct).length + " living civilizations";
  el.textContent = name + " view. " + counts + ".";
}
/* The Field Manual's sections, one at a time (GUI pass 4.4). */
function showManualSection(key) {
  const secs = document.querySelectorAll(".manual-section");
  for (const sec of secs) sec.hidden = sec.getAttribute("data-manual") !== key;
  if (ui.manualSel && ui.manualSel.value !== key) ui.manualSel.value = key;
}
ui.viewSel.addEventListener("change", () => {
  // In Story the dropdown is the epilogue's second door (Macro and
  // Planetary only, per refreshViewOptions); it must go through
  // switchView so the story's own scenes are used, never goToView's
  // per-planet surface stores.
  if (storyMode) { if (story.planetaryUnlocked) switchView(ui.viewSel.value); return; }
  // Freeplay has no walls (v14): every view in the dropdown is
  // simply open, Atomic included. The v11 discovery gate binds
  // Story only, where the phases own the views (the branch above).
  if (typeof goToView === "function") goToView(ui.viewSel.value); else switchView(ui.viewSel.value);
});
/* Zoom bar wiring: the slider is the same ladder as the dropdown.
   Sliding to Macro from Planetary lands on the selected planet's
   surface (goToView handles the planet's scene swap). */
const zoomSliderEl = document.getElementById("zoomSlider");
if (zoomSliderEl) zoomSliderEl.addEventListener("input", () => {
  const v = zoomViewForValue(parseFloat(zoomSliderEl.value));
  if (!v) return;
  if (storyMode) {
    // Story: the slider is live only in the Chain of Life epilogue,
    // and only between Macro and Planetary. Anything else snaps
    // back to the current band.
    if (!story.planetaryUnlocked || (v !== "planetary" && v !== "macro")) { syncZoomBar(); return; }
    if (v !== view) switchView(v);
    return;
  }
  // Freeplay has no walls (v14): the bar settles on any band,
  // Atomic included. The discovery gate binds Story only (above).
  if (v !== view) goToView(v);
});
/* The Macro plane's bottom slider (v15): dragging it is the
   same as setting the scroll, nothing more. */
const planeSliderEl = document.getElementById("planeSlider");
if (planeSliderEl) planeSliderEl.addEventListener("input", () => {
  macroScrollX = parseFloat(planeSliderEl.value) || 0;
  clampMacroScroll();
  const posEl = document.getElementById("planePos");
  if (posEl) posEl.textContent = "Plane " + Math.round(macroScrollX).toLocaleString("en-US") + " m";
});
/* Camera buttons: zoom the current view on its center. */
const camInEl = document.getElementById("camIn"), camOutEl = document.getElementById("camOut");
if (camInEl) camInEl.addEventListener("click", () => setCamScale(view, camOf(view).scale * 1.25));
if (camOutEl) camOutEl.addEventListener("click", () => setCamScale(view, camOf(view).scale / 1.25));
const removePlanetBtnEl = document.getElementById("removePlanetBtn");
if (removePlanetBtnEl) removePlanetBtnEl.addEventListener("click", () => {
  const p = currentPlanet();
  if (removePlanet(p.id)) showToast(p.name + " removed. Its surface went with it.");
});
/* Ecosphere lock-in (v13): two clicks, the second confirming in
   the button's own words. Permanent by design. */
const lockEcoBtnEl = document.getElementById("lockEcoBtn");
if (lockEcoBtnEl) lockEcoBtnEl.addEventListener("click", () => {
  lockEcosphere(currentPlanet().id);
});

/* Civilization feature buttons (v17): the planet info's row of
   feature controls. Every handler refuses in the feature's own
   words when the feature is Dark. */
function wireFeatureButton(id, fn) {
  const e = document.getElementById(id);
  if (e) e.addEventListener("click", fn);
}
wireFeatureButton("accelBtn", () => {
  const p = currentPlanet();
  enterAccelerator(p.id);
});
wireFeatureButton("shipyardBtn", () => {
  const p = currentPlanet();
  const r = toggleShipyard(civForPlanet(p.id), p.id);
  if (!r.ok) showToast(r.reason);
  renderPlanetInfo();
});
wireFeatureButton("xenoBtn", () => {
  const p = currentPlanet();
  const r = toggleXeno(civForPlanet(p.id), p.id);
  if (!r.ok) showToast(r.reason);
  renderPlanetInfo();
});
wireFeatureButton("contactBtn", () => {
  const p = currentPlanet();
  const civ = civForPlanet(p.id);
  if (!civ) return;
  if (contactArm === civ.id) { contactArm = null; showToast("The array stops reaching out."); }
  else { contactArm = civ.id; showToast(civ.name + " tunes its array. Choose a dawned world to signal."); }
  renderPlanetInfo();
});
wireFeatureButton("laserBtn", () => {
  const p = currentPlanet();
  const civ = civForPlanet(p.id);
  const st = featureState(civ, p.id, "laser");
  if (!st.ok) { showToast(st.reason); return; }
  laserArm = laserArm === p.id ? null : p.id;
  showToast(laserArm ? "The laser over " + p.name + " is armed. Click an anomaly or a comet inside its reach." : "The laser stands down.");
  renderPlanetInfo();
});
/* The accelerator console (v17). */
wireFeatureButton("accelExit", () => exitAccelerator());
wireFeatureButton("accelFire", () => {
  const a = document.getElementById("accelA"), b = document.getElementById("accelB"), e = document.getElementById("accelEnergy");
  if (!a || !b || !e) return;
  const r = acceleratorFire(a.value, b.value, parseFloat(e.value));
  if (!r.ok) showToast(r.reason);
});
(function () {
  const e = document.getElementById("accelEnergy"), v = document.getElementById("accelEnergyVal");
  if (e && v) e.addEventListener("input", () => { v.textContent = e.value; });
})();

/* ---------- Controls ---------- */
function syncLabels() {
  ui.gVal.textContent = ui.gravity.value; ui.eVal.textContent = ui.electro.value;
  ui.tVal.textContent = ui.temp.value; ui.tsVal.textContent = ui.timescale.value + "x"; ui.bVal.textContent = ui.brush.value;
  if (typeof updateSolUI === "function") updateSolUI();
}
["gravity","electro","temp","timescale","brush"].forEach(id => ui[id].addEventListener("input", syncLabels));
ui.brush.addEventListener("input", () => updateToolReadout());
/* The Sol slider drives the star in Freeplay only. In Story it is
   disabled (updateSolUI), and this handler refuses regardless:
   the Story star moves only from Planetary view. */
if (ui.sol) ui.sol.addEventListener("input", () => {
  if (solLocked()) { updateSolUI(); return; }
  setSol(parseFloat(ui.sol.value));
});
ui.pauseBtn.addEventListener("click", () => { paused = !paused; ui.pauseBtn.textContent = paused ? "Resume" : "Pause"; });
ui.clearBtn.addEventListener("click", () => {
  // A locked ecosphere (v13) cannot be cleared from the surface.
  if (view === "macro" && macroLockedNow()) { refuseLocked(); return; }
  if (view === "quantum") { qparts = []; }
  else if (view === "particle") { particles = []; holes = []; resetQPTransient(); }
  else if (view === "molecular") { atoms = []; bonds = []; countedMol = new Set(); detectAndCount._found = []; ui.molHud.textContent = ""; }
  else if (view === "cellular") { cells = []; cellFood = []; cellToxins = []; cellMeta = freshCellMeta(); cellPointer = null; }
  else { bodies = []; trees = []; creatures = []; ecoHadCreatures = false; lifeShelter = null; weather = freshWeather(); terrain = freshTerrain(); }
  flashes = []; stats = freshStats(); showToast("Sandbox cleared");
});
/* The GUI pass wiring (v21): the World settings disclosure,
   the Quality setting (chosen here, rendered by the texture
   pass it belongs to), the Field Manual's section dropdown,
   the planet card's Open dropdown and Enter Surface button,
   and the battle panel's three controls. */
if (ui.worldMoreBtn) ui.worldMoreBtn.addEventListener("click", () => { worldMoreOpen = !worldMoreOpen; applyStripMatrix(); });
if (ui.qualitySel) {
  try { ui.qualitySel.value = localStorage.getItem("hwgame_quality") || "auto"; } catch (e) { /* storage off */ }
  ui.qualitySel.addEventListener("change", () => {
    try { localStorage.setItem("hwgame_quality", ui.qualitySel.value); } catch (e) { /* storage off */ }
  });
}
if (ui.manualSel) ui.manualSel.addEventListener("change", () => showManualSection(ui.manualSel.value));
if (ui.planetOpenSel) ui.planetOpenSel.addEventListener("change", () => {
  const id = ui.planetOpenSel.value;
  ui.planetOpenSel.value = "";
  if (!id) return;
  const b = document.getElementById(id);
  if (b && b.click) b.click();
});
const enterSurfaceBtnEl = document.getElementById("enterSurfaceBtn");
if (enterSurfaceBtnEl) enterSurfaceBtnEl.addEventListener("click", () => {
  const p = currentPlanet();
  if (!p) return;
  setMacroPlanet(p.id);
  goToView("macro");
});
if (ui.battleInfluence) ui.battleInfluence.addEventListener("change", () => setBattleInfluence(ui.battleInfluence.value));
if (ui.battlePressBtn) ui.battlePressBtn.addEventListener("click", () => battlePress());
if (ui.battleWithdrawBtn) ui.battleWithdrawBtn.addEventListener("click", () => battleWithdraw());
ui.journeyBtn.addEventListener("click", () => { renderJourney(); document.getElementById("journeyPanel").classList.toggle("open"); document.getElementById("profilePanel").classList.remove("open"); });
ui.profileBtn.addEventListener("click", () => { document.getElementById("profilePanel").classList.toggle("open"); document.getElementById("journeyPanel").classList.remove("open"); });
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => document.getElementById(b.dataset.close).classList.remove("open")));


/* ---------- Welcome animation, main menu, story UI ---------- */
const el = id => document.getElementById(id);

/* Pure welcome state machine (overhauled, v15). Points are
   normalized ({nx, ny}) text targets. The sequence is the whole
   game in miniature, in six stages: A QUANTUM (loose quantum
   specks combine into the first basic particles), B ATOMIC
   (particles settle into atoms, and the atoms bond into
   molecules), C MACRO (the molecules coarsen into macro grains:
   sand, water, rock, soil), D FORMATION (the grains fly to the
   text points and become the word), E HOLD (the word holds,
   longer than it used to, while interplanetary craft rolled
   from the Drake vehicle design generator zip around it; one
   colony ship lands on the letter L and raises a random
   civilization's banner there), F FALL (everything dissolves
   into the menu). The legacy phase names ride underneath the
   stages (gather, atoms, form, hold, fall, done) because the
   caption line and the older suites speak them; sim.stage is
   the new hook. Rendering lives in drawWelcome; tests drive
   step() directly. */
const WELCOME_STAGES = ["quantum", "atomic", "macro", "form", "hold", "fall", "done"];
const WELCOME_MACRO_COLORS = ["#d9b36a", "#3f8fd2", "#8b93a1", "#7a5a3a", "#c96f4a"];
/* Where the L lives in "Welcome": the third of seven letters.
   From the sampled points themselves: take the letter band
   (2/7 to 3/7 across the ink's span), and the anchor is the
   middle of its top edge. */
function welcomeLAnchor(points) {
  if (!points || !points.length) return { nx: 0.5, ny: 0.45 };
  let min = 1, max = 0;
  for (const p of points) { if (p.nx < min) min = p.nx; if (p.nx > max) max = p.nx; }
  const lo = min + (max - min) * (2 / 7), hi = min + (max - min) * (3 / 7);
  const inL = points.filter(p => p.nx >= lo && p.nx <= hi);
  if (!inL.length) return { nx: (lo + hi) / 2, ny: 0.45 };
  let top = 1;
  for (const p of inL) if (p.ny < top) top = p.ny;
  const tops = inL.filter(p => p.ny <= top + 0.03);
  const midX = tops.reduce((a, p) => a + p.nx, 0) / tops.length;
  return { nx: midX, ny: top };
}
function makeWelcome(points, w, h, opts) {
  const palette = ["#1fe2ff", "#d7b36a", "#ff6b5e", "#b388ff", "#3ddc84", "#ffe066"];
  const centers = [[0.30, 0.42], [0.42, 0.56], [0.50, 0.36], [0.58, 0.52], [0.67, 0.40], [0.38, 0.64], [0.62, 0.65]]
    .map(c => ({ x: c[0] * w, y: c[1] * h }));
  /* Molecules: three clusters the atom centers drift into during
     stage B's second half, each atom keeping its own offset. */
  const molCenters = [[0.40, 0.47], [0.55, 0.55], [0.62, 0.42]].map(c => ({ x: c[0] * w, y: c[1] * h }));
  const atomOff = centers.map((c, i) => ({ x: Math.cos(i * 2.399) * 30, y: Math.sin(i * 2.399) * 22 }));
  const pts = (points && points.length) ? points : [{ nx: 0.5, ny: 0.5 }];
  /* Density (1.2.2): every sampled text point gets its own speck, up to
     WELCOME_MAX, so the formed word is solid enough to read. If there
     are ever more points than the cap, specks stride evenly across the
     point list (never a random subset), so coverage keeps no holes.
     Specks past the first 280 are formOnly: during gather/atoms they
     ride as a dim background starfield instead of crowding the atom
     clusters, then converge for form/hold. The full count runs the
     whole sequence; these are simple canvas arcs, so the frame cost
     stays sane. */
  const N = Math.max(60, Math.min(WELCOME_MAX, pts.length));
  const specks = [];
  for (let i = 0; i < N; i++) {
    const tp = pts.length <= N ? pts[i % pts.length] : pts[Math.floor(i / N * pts.length)];
    const side = i % 4;
    specks.push({
      x: side === 0 ? -12 : side === 1 ? w + 12 : Math.random() * w,
      y: side === 2 ? -12 : side === 3 ? h + 12 : Math.random() * h,
      vx: 0, vy: 0, alpha: 1, r: 1 + Math.random() * 1.8,
      color: palette[i % palette.length], atom: i % centers.length, nucleus: i % 5 === 0,
      orbitR: 14 + (i % 4) * 9, orbitA: Math.random() * 6.28, orbitS: 1.4 + Math.random() * 1.4,
      tx: tp.nx * w, ty: tp.ny * h, fell: false,
      formOnly: i >= 280, sx: Math.random() * w, sy: Math.random() * h,
      macroColor: WELCOME_MACRO_COLORS[i % WELCOME_MACRO_COLORS.length],
      macroR: 1.9 + (i % 4) * 0.45
    });
  }
  /* The visiting fleet (stage E): designs rolled from the Drake
     vehicle generator (v14) off a throwaway civilization seed,
     so the craft over the word fly the same design language as
     the civilizations in the game. One of them is a colony ship;
     it lands on the L and raises the banner of a random
     civilization (a seeded color and glyph). */
  const seedStr = opts && opts.seed != null ? String(opts.seed) : "welcome:" + Math.floor(Math.random() * 1e9);
  const pseudo = { seed: seedStr, stage: 3, designs: null };
  generateDesigns(pseudo);
  rollClassDesign(pseudo, "hauler");
  const crng = drakeSeededRng("welcome-craft:" + seedStr);
  const lang = pseudo.designs.language;
  const craft = ["scout", "hauler", "colony", "scout"].map((cls, i) => ({
    cls, design: pseudo.designs.classes[cls],
    hullStyle: lang.hullStyle, hullLen: lang.hullLen, hullWid: lang.hullWid, finSweep: lang.finSweep,
    color: hslHex((crng() * 360 + i * 43) % 360, 58, 56),
    accent: hslHex((crng() * 360 + i * 43) % 360, 80, 74),
    off: crng() * 6.28, speed: 0.45 + crng() * 0.5, dir: i % 2 ? 1 : -1,
    rxF: 0.30 + crng() * 0.11, ryF: 0.20 + crng() * 0.09,
    x: w / 2, y: h / 2, heading: 0, alpha: 0, trail: [],
    isColony: cls === "colony"
  }));
  const la = welcomeLAnchor(pts);
  const sim = {
    t: 0, phase: "gather", stage: "quantum", particles: specks,
    centers, molCenters, atomOff, w, h, craft,
    designs: pseudo.designs,
    lAnchor: { x: la.nx * w, y: la.ny * h },
    flag: { color: hslHex(crng() * 360, 62, 55), glyph: bannerGlyph(pseudo), landed: false },
    dust: null,
    step(dt) {
      this.t += dt;
      const T = this.t;
      this.phase = T < 1.2 ? "gather" : T < 3.0 ? "atoms" : T < 3.9 ? "form" : T < 7.1 ? "hold" : T < 7.9 ? "fall" : "done";
      this.stage = T < 1.2 ? "quantum" : T < 2.2 ? "atomic" : T < 3.0 ? "macro" : T < 3.9 ? "form" : T < 7.1 ? "hold" : T < 7.9 ? "fall" : "done";
      const molU = Math.max(0, Math.min(1, (T - 2.2) / 0.8));
      const molS = molU * molU * (3 - 2 * molU);
      for (const sp of this.particles) {
        const c = centers[sp.atom];
        if (sp.formOnly && (this.phase === "gather" || this.phase === "atoms")) {
          sp.x += (sp.sx - sp.x) * Math.min(1, dt * 1.5);
          sp.y += (sp.sy - sp.y) * Math.min(1, dt * 1.5);
        } else if (this.phase === "gather") {
          // Stage A: quantum pieces, jittery with vacuum noise,
          // catching into the first basic particles.
          const a = sp.orbitA + T * 0.7;
          const jx = Math.sin(T * 29 + sp.orbitA * 7) * 1.7, jy = Math.cos(T * 34 + sp.orbitA * 5) * 1.7;
          sp.x += (c.x + Math.cos(a) * sp.orbitR * 1.7 + jx - sp.x) * Math.min(1, dt * 2.2);
          sp.y += (c.y + Math.sin(a) * sp.orbitR * 1.7 + jy - sp.y) * Math.min(1, dt * 2.2);
        } else if (this.phase === "atoms") {
          // Stage B into C: atoms first (nuclei with orbiting
          // electrons), then the atom centers drift together
          // into molecules, and the orbits tighten as the
          // pieces coarsen toward grains.
          const mc = molCenters[sp.atom % molCenters.length], off = atomOff[sp.atom];
          const ax = c.x + (mc.x + off.x - c.x) * molS, ay = c.y + (mc.y + off.y - c.y) * molS;
          let gx = ax, gy = ay;
          if (!sp.nucleus) {
            const a = sp.orbitA + T * sp.orbitS, rr = sp.orbitR * (1 - molS * 0.45);
            gx = ax + Math.cos(a) * rr; gy = ay + Math.sin(a) * rr;
          }
          sp.x += (gx - sp.x) * Math.min(1, dt * 3.2);
          sp.y += (gy - sp.y) * Math.min(1, dt * 3.2);
        } else if (this.phase === "form" || this.phase === "hold") {
          const k = this.phase === "form" ? 3.4 : 7;
          sp.x += (sp.tx - sp.x) * Math.min(1, dt * k);
          sp.y += (sp.ty - sp.y) * Math.min(1, dt * k);
        } else if (this.phase === "fall") {
          if (!sp.fell) { sp.vx = (Math.random() - 0.5) * 70; sp.fell = true; }
          sp.vy += 560 * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.alpha = Math.max(0, 1 - (T - 7.1) / 0.8);
        }
      }
      /* The fleet flies only while the word holds (and leaves
         with the fall). The colony ship peels off midway through
         the hold, descends onto the L, and lands; the landing
         raises the flag and kicks a little dust off the letter. */
      if (this.phase === "hold" || this.phase === "fall") {
        const cx = w / 2, cy = h / 2, ht = T - 3.9;
        for (const cf of this.craft) {
          cf.alpha = this.phase === "fall" ? Math.max(0, 1 - (T - 7.1) / 0.7) : Math.min(1, ht / 0.4);
          const orbitAt = tt => {
            const a = cf.off + tt * cf.speed * cf.dir;
            return { x: cx + Math.cos(a) * cf.rxF * w, y: cy + Math.sin(a) * cf.ryF * h };
          };
          let pos = orbitAt(T);
          if (cf.isColony && ht > 1.6) {
            const u = Math.max(0, Math.min(1, (ht - 1.6) / 1.0));
            const e = u * u * (3 - 2 * u);
            const land = { x: this.lAnchor.x, y: this.lAnchor.y - 9 };
            pos = { x: pos.x + (land.x - pos.x) * e, y: pos.y + (land.y - pos.y) * e };
            if (u >= 1 && !this.flag.landed) {
              this.flag.landed = true;
              this.dust = { x: land.x, y: this.lAnchor.y, t0: T };
            }
          }
          if (this.phase === "fall") {
            const out = Math.atan2(pos.y - cy, pos.x - cx), push = (T - 7.1) * (T - 7.1) * 320;
            pos = { x: pos.x + Math.cos(out) * push, y: pos.y + Math.sin(out) * push };
          }
          const ahead = orbitAt(T + 0.03);
          cf.heading = Math.atan2(ahead.y - pos.y, ahead.x - pos.x);
          if (cf.isColony && this.flag.landed) cf.heading = 0;
          cf.x = pos.x; cf.y = pos.y;
          cf.trail.push({ x: pos.x, y: pos.y });
          if (cf.trail.length > 16) cf.trail.shift();
        }
      }
      return this.phase;
    }
  };
  return sim;
}
/* Cap on welcome specks, shared by the sampler and makeWelcome. */
const WELCOME_MAX = 1600;
/* Pure grid sampler over an alpha buffer (exported for tests). */
function pointsFromAlpha(data, W, H, step) {
  const pts = [];
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    if (data[(y * W + x) * 4 + 3] > 120) pts.push({ nx: x / W, ny: y / H });
  }
  return pts;
}
/* Sample on a tight 2px grid first, then coarsen the step (never drop
   points at random) until the count fits WELCOME_MAX. Coverage stays a
   complete even grid at whatever step wins, so the word has no holes. */
function sampleFromAlpha(data, W, H) {
  let step = 2;
  let pts = pointsFromAlpha(data, W, H, step);
  while (pts.length > WELCOME_MAX && step < 10) { step += 1; pts = pointsFromAlpha(data, W, H, step); }
  return { pts, step };
}
/* Sample pixel points from rendering text to an offscreen canvas.
   Returns normalized points so any screen size can map them. */
function sampleTextPoints(text) {
  const c = document.createElement("canvas");
  c.width = 1000; c.height = 280;
  const g = c.getContext("2d");
  g.font = "700 190px Inter, Arial, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.fillText(text, 500, 148);
  let data;
  try { data = g.getImageData(0, 0, 1000, 280).data; } catch (e) { return [{ nx: 0.5, ny: 0.5 }]; }
  const pts = sampleFromAlpha(data, 1000, 280).pts;
  return pts.length ? pts : [{ nx: 0.5, ny: 0.5 }];
}
let welcomeAnim = null;
/* One visiting craft, drawn from its rolled design: the hull
   style shapes the silhouette, the language's length, width,
   and fin sweep size it, and the craft's own colors paint it. */
function drawWelcomeCraft(g, cf) {
  const L = cf.hullLen * 0.95, Wd = cf.hullWid * 0.95;
  g.save();
  g.translate(cf.x, cf.y);
  g.rotate(cf.heading);
  g.globalAlpha = cf.alpha == null ? 1 : cf.alpha;
  // Engine glow at the tail.
  g.fillStyle = cf.accent;
  g.beginPath(); g.arc(-L / 2 - 2.5, 0, 2.3, 0, 6.29); g.fill();
  // Fins, swept by the design language.
  g.fillStyle = cf.color;
  const fs = cf.finSweep * 0.10;
  for (const sgn of [1, -1]) {
    g.beginPath();
    g.moveTo(-L / 2 + 5, sgn * Wd * 0.18);
    g.lineTo(-L / 2 - 3 - Math.abs(fs), sgn * (Wd * 0.95));
    g.lineTo(-L / 2 + 2, sgn * Wd * 0.42);
    g.closePath(); g.fill();
  }
  // The hull itself, by style.
  g.beginPath();
  if (cf.hullStyle === "Needle") {
    g.moveTo(L / 2, 0); g.lineTo(-L / 2, Wd * 0.34); g.lineTo(-L * 0.28, 0); g.lineTo(-L / 2, -Wd * 0.34); g.closePath();
    g.fillStyle = cf.color; g.fill();
  } else if (cf.hullStyle === "Crescent") {
    const r = L / 2;
    g.arc(0, 0, r, -1.2, 1.2);
    g.arc(r * 0.45, 0, r * 0.78, 1.05, -1.05, true);
    g.closePath();
    g.fillStyle = cf.color; g.fill();
  } else if (cf.hullStyle === "Spindle") {
    g.ellipse(0, 0, L / 2, Wd / 2, 0, 0, 6.29);
    g.fillStyle = cf.color; g.fill();
  } else if (cf.hullStyle === "Lattice") {
    g.strokeStyle = cf.color; g.lineWidth = 1.6;
    g.strokeRect(-L / 2, -Wd / 2, L, Wd);
    g.beginPath();
    g.moveTo(-L / 2, -Wd / 2); g.lineTo(L / 2, Wd / 2);
    g.moveTo(-L / 2, Wd / 2); g.lineTo(L / 2, -Wd / 2);
    g.stroke();
  } else if (cf.hullStyle === "Ark") {
    g.beginPath(); g.roundRect(-L / 2, -Wd * 0.62, L, Wd * 1.24, Wd * 0.5);
    g.fillStyle = cf.color; g.fill();
  } else {   // Bulwark
    g.beginPath(); g.roundRect(-L / 2, -Wd / 2, L, Wd, Wd / 2);
    g.fillStyle = cf.color; g.fill();
  }
  // Canopy light.
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.beginPath(); g.arc(L * 0.16, 0, 1.6, 0, 6.29); g.fill();
  g.restore();
  g.globalAlpha = 1;
}
function drawWelcome(g, sim) {
  g.fillStyle = "#04070f"; g.fillRect(0, 0, window.innerWidth, window.innerHeight);
  const formed = sim.phase === "form" || sim.phase === "hold";
  const T = sim.t;
  /* Bonds: inside a forming particle during stage A, between
     atoms of a molecule during stage B. Drawn under the specks. */
  if (sim.stage === "quantum" || sim.stage === "atomic") {
    g.strokeStyle = "rgba(31,226,255,0.20)"; g.lineWidth = 1;
    const ps = sim.particles;
    for (let i = 0; i + 1 < ps.length; i++) {
      const a = ps[i], b = ps[i + 1];
      if (a.formOnly || b.formOnly || a.atom !== b.atom || i % 3 === 2) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 34) {
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
    }
    if (sim.stage === "atomic") {
      g.strokeStyle = "rgba(215,179,106,0.35)";
      for (let a = 0; a < sim.centers.length; a++) for (let b = a + 1; b < sim.centers.length; b++) {
        if (a % sim.molCenters.length !== b % sim.molCenters.length) continue;
        const pa = sim.particles.find(p => p.atom === a && p.nucleus) || { x: sim.centers[a].x, y: sim.centers[a].y };
        const pb = sim.particles.find(p => p.atom === b && p.nucleus) || { x: sim.centers[b].x, y: sim.centers[b].y };
        g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
      }
    }
  }
  const molU = Math.max(0, Math.min(1, (T - 2.2) / 0.8));
  for (const sp of sim.particles) {
    let a = Math.max(0, sp.alpha);
    if (sp.formOnly && (sim.phase === "gather" || sim.phase === "atoms")) a *= 0.35;
    if (formed) {
      /* The word is made of GRAINS now (stage D on): macro
         colors, grain sizes, a soft halo to seat them. */
      g.globalAlpha = a * 0.16;
      g.fillStyle = sp.macroColor;
      g.beginPath(); g.arc(sp.x, sp.y, sp.macroR * 2.1, 0, 6.29); g.fill();
      g.globalAlpha = a;
      g.beginPath(); g.arc(sp.x, sp.y, sp.macroR, 0, 6.29); g.fill();
      g.globalAlpha = a * 0.5;
      g.fillStyle = "rgba(20,14,8,0.8)";
      g.beginPath(); g.arc(sp.x + sp.macroR * 0.3, sp.y + sp.macroR * 0.25, sp.macroR * 0.32, 0, 6.29); g.fill();
    } else if (T > 2.2 && sim.phase === "atoms") {
      // Stage C: the pieces coarsen, color and size easing from
      // particle to grain.
      g.globalAlpha = a;
      g.fillStyle = hexLerp(sp.color, sp.macroColor, molU);
      g.beginPath();
      g.arc(sp.x, sp.y, sp.r + (sp.macroR - sp.r) * molU, 0, 6.29);
      g.fill();
    } else {
      g.globalAlpha = a;
      g.fillStyle = sp.color;
      g.beginPath();
      g.arc(sp.x, sp.y, sp.nucleus && sim.phase === "atoms" ? sp.r * 2 : sp.r, 0, 6.29);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  /* Stage E traffic: trails first, then the craft, then the
     little ceremony on the L. */
  if (sim.phase === "hold" || sim.phase === "fall") {
    for (const cf of sim.craft) {
      if (cf.trail.length > 1) {
        g.strokeStyle = cf.accent; g.lineWidth = 1.4;
        for (let i = 1; i < cf.trail.length; i++) {
          g.globalAlpha = (i / cf.trail.length) * 0.4 * (cf.alpha == null ? 1 : cf.alpha);
          g.beginPath(); g.moveTo(cf.trail[i - 1].x, cf.trail[i - 1].y); g.lineTo(cf.trail[i].x, cf.trail[i].y); g.stroke();
        }
        g.globalAlpha = 1;
      }
    }
    for (const cf of sim.craft) drawWelcomeCraft(g, cf);
    if (sim.dust) {
      const age = T - sim.dust.t0;
      if (age >= 0 && age < 0.9) {
        g.fillStyle = "#d9c9a8";
        for (let k = 0; k < 12; k++) {
          const ang = hash01("wdust" + k) * 6.28, rr = age * 34 * (0.4 + hash01("wdustr" + k) * 0.8);
          g.globalAlpha = Math.max(0, 0.8 * (1 - age / 0.9));
          g.beginPath();
          g.arc(sim.dust.x + Math.cos(ang) * rr, sim.dust.y - Math.abs(Math.sin(ang)) * rr * 0.4, 1.6, 0, 6.29);
          g.fill();
        }
        g.globalAlpha = 1;
      }
    }
    if (sim.flag.landed) {
      // The same hand that raises banners over colonized worlds
      // (v14), at letter scale.
      drawBannerGlyph(sim.lAnchor.x + 13, sim.lAnchor.y - 2 - 7 * 1.2, 7, sim.flag.color, sim.flag.glyph, g);
    }
  }
}
function startWelcome(onDone) {
  const ov = el("welcomeOverlay"), c = el("welcomeCanvas");
  if (!ov || !c) { if (onDone) onDone(); return; }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  c.width = w * dpr; c.height = h * dpr;
  c.style.width = w + "px"; c.style.height = h + "px";
  const g = c.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sim = makeWelcome(sampleTextPoints("Welcome"), w, h);
  const captions = { gather: "Before matter, there were only pieces.", atoms: "The pieces became atoms. The atoms became molecules. The molecules became worlds.", form: "", hold: "", fall: "" };
  ov.classList.add("open"); ov.classList.remove("fade");
  welcomeAnim = { sim, raf: 0, onDone };
  el("welcomeSkip").onclick = () => finishWelcome();
  let last = performance.now();
  const tick = now => {
    if (!welcomeAnim) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    sim.step(dt);
    drawWelcome(g, sim);
    el("welcomeCaption").textContent = captions[sim.phase] || "";
    if (sim.phase === "done") { finishWelcome(); return; }
    welcomeAnim.raf = requestAnimationFrame(tick);
  };
  welcomeAnim.raf = requestAnimationFrame(tick);
}
function finishWelcome() {
  if (!welcomeAnim) return;
  cancelAnimationFrame(welcomeAnim.raf);
  const cb = welcomeAnim.onDone;
  welcomeAnim = null;
  const ov = el("welcomeOverlay");
  ov.classList.add("fade");
  setTimeout(() => { ov.classList.remove("open"); ov.classList.remove("fade"); }, 480);
  if (cb) cb();
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && welcomeAnim) finishWelcome(); });
function startWelcomeThenMenu() { startWelcome(() => showMenu()); }

/* Menu screens: exactly one visible at a time inside the menu layer. */
const MENU_SCREENS = { menu: "screenMenu", gamemodes: "screenGamemodes", story: "screenStory", saves: "screenSaves", info: "screenInfo", tree: "screenTree" };
function showMenuPage(name) {
  for (const k of Object.keys(MENU_SCREENS)) {
    const s = el(MENU_SCREENS[k]);
    if (s) s.hidden = k !== name;
  }
  if (name === "saves") renderSaves();
  if (name === "story") renderStoryScreen();
  if (name === "tree") renderTree();
}
function showMenu() {
  const ml = el("menuLayer");
  ml.classList.add("open");
  showMenuPage("menu");
  requestAnimationFrame(() => requestAnimationFrame(() => ml.classList.add("risen")));
}
function showMenuInstant() {
  const ml = el("menuLayer");
  ml.classList.add("open"); ml.classList.add("risen");
  showMenuPage("menu");
}
function hideMenu() {
  const ml = el("menuLayer");
  ml.classList.remove("open"); ml.classList.remove("risen");
}

/* Saves page: freeplay autosave note plus story checkpoint saves only. */
function renderSaves() {
  const box = el("savesList");
  if (!box) return;
  let html = "<div class='save-row'><div><b>Freeplay</b><div class='sm'>Progress, journey, and scenes save automatically on this device as you play.</div></div></div>";
  if (!storySaves.length) {
    html += "<p style='color:var(--muted);font-size:14px'>No story saves yet. Story saves happen at milestone checkpoints, so nothing is saved mid-phase.</p>";
  }
  html += storySaves.map(sv => {
    const doneAll = sv.story && sv.story.checkpoints >= 9 && sv.complete;
    const sentWaits = sv.complete && sv.story && sv.story.checkpoints === 8;
    const fruitsWaits = sv.complete && sv.story && sv.story.checkpoints === 7 && sv.story.epilogueDone;
    const chainWaits = sv.complete && sv.story && sv.story.checkpoints === 6;
    const lifeWaits = sv.complete && sv.story && sv.story.checkpoints < 6;
    const epiWaits = sv.story && sv.story.checkpoints === 7 && !sv.story.epilogueDone && !doneAll;
    const reached = doneAll ? "Story complete"
      : sentWaits ? "The world learned to bloom. One last chapter waits: Sentience."
      : fruitsWaits ? "Your world is whole. One more chapter waits: Fruits of Life."
      : chainWaits ? "First Life is awake. The final chapter waits: Chain of Life."
      : epiWaits ? "The Chain is complete. The epilogue waits: zoom out and see your world whole."
      : lifeWaits ? "First World built. A new chapter waits: First Life."
      : ("Next: Phase " + sv.phase + " (" + (PHASE_NAMES[sv.phase] || "") + ")");
    const btnLabel = sentWaits ? "Continue: Sentience" : (fruitsWaits ? "Continue: Fruits of Life" : (chainWaits ? "Continue: Chain of Life" : (lifeWaits ? "Continue: First Life" : "Continue")));
    // A story that skipped Fruits can still take the Sentience
    // chapter straight from its whole world (v13).
    const sentBtn = fruitsWaits ? "<button type='button' data-sentience='" + sv.id + "'>Continue: Sentience</button>" : "";
    return "<div class='save-row'><div><b>" + sv.checkpoint + "</b><div class='sm'>" + reached + " - " + new Date(sv.at).toLocaleString() + "</div></div>" +
      "<div class='save-actions'><button type='button' data-continue='" + sv.id + "'>" + btnLabel + "</button>" + sentBtn + "<button type='button' data-delsave='" + sv.id + "'>Delete</button></div></div>";
  }).join("");
  box.innerHTML = html;
}

/* Progression tree page. */
let treeReturn = "menu";
function renderTree() {
  const box = el("treeList");
  if (!box) return;
  const states = treeStates(story);
  box.innerHTML = TREE_NODES.map(n => {
    const st = states[n.id] || "locked";
    const label = st === "built" ? "BUILT" : (st === "unlocked" ? "UNLOCKED" : "LOCKED");
    return "<div class='tnode " + st + "'><span class='tn-name'>" + n.name + "</span><span class='tstate'>" + label + "</span>" +
      (st === "locked" ? "<div class='thint'>" + n.hint + "</div>" : "") + "</div>";
  }).join("");
}
function openTree(from) {
  treeReturn = from;
  const ml = el("menuLayer");
  ml.classList.add("open"); ml.classList.add("risen");
  showMenuPage("tree");
}

/* Story bank: only unlocked items for the current phase. */
function storyBankItems(v) {
  let items;
  if (!storyMode) items = BANK[v];
  else if (v === "particle" && story.phase === 2) {
    items = BANK.particle.filter(i => ["proton", "neutron", "electron", "eraser"].indexOf(i.id) !== -1)
      .concat([{ id: "hydrogen", name: "Hydrogen", cat: "Matter", glyph: "H", color: "#d7b36a", kind: "spawn", type: "hydrogen" }]);
  }
  else if (v === "molecular" && story.phase === 3) {
    const atomsOk = ["H", "C", "O"].concat(story.built.water ? ["N"] : []);
    items = BANK.molecular.filter(i => atomsOk.indexOf(i.id) !== -1 || i.kind === "tool");
  }
  else items = BANK[v];
  // Hidden particles (v17): revealed by a civilization's
  // accelerator, they join the Quantum and Atomic banks for
  // this sitting only. Nothing about them is ever saved.
  if ((v === "quantum" || v === "particle") && hiddenUnlocked.size) items = (items || []).concat(hiddenBankItems());
  return items;
}
/* The Quantum view joins the dropdown in Story, and stays in freeplay
   once Checkpoint 1 has unlocked it. The Atomic option carries its
   lock note until the three discoveries land (Atomic gate, v11);
   in Story the dropdown is phase-locked anyway, and by Phase 2 the
   discoveries are what got the player there. */
function refreshViewOptions() {
  // Freeplay has no walls (v14): Quantum is always listed there
  // too, and Atomic never carries a lock note. In Story the lock
  // note is the discovery gate's face, exactly as built in v11.
  const showQ = storyMode || story.checkpoints >= 1 || story.complete;
  let opts = [["particle", (storyMode && !atomicUnlocked()) ? "Atomic - locked" : "Atomic"], ["molecular", "Molecular"], ["cellular", "Cellular"], ["macro", "Macro"]];
  if (showQ || !storyMode) opts.unshift(["quantum", "Quantum"]);
  // Planetary joins the dropdown in Freeplay. Story keeps its locked
  // phase views until the Chain of Life completes: then the dropdown
  // gains Planetary too, and narrows to the epilogue's two doors
  // (Macro and Planetary) so no phase view can be re-entered.
  if (!storyMode || story.planetaryUnlocked) opts.push(["planetary", "Planetary"]);
  if (storyMode && story.planetaryUnlocked) opts = [["macro", "Macro"], ["planetary", "Planetary"]];
  ui.viewSel.innerHTML = opts.map(([v, label]) => "<option value='" + v + "'>" + label + "</option>").join("");
  ui.viewSel.value = view;
  ui.viewSel.disabled = storyMode && !story.planetaryUnlocked;
}
function clearViewEntities(v) {
  if (v === "quantum") qparts = [];
  else if (v === "particle") { particles = []; holes = []; resetQPTransient(); }
  else if (v === "molecular") { atoms = []; bonds = []; countedMol = new Set(); if (detectAndCount) detectAndCount._found = []; }
  else if (v === "cellular") { cells = []; cellFood = []; cellToxins = []; cellMeta = freshCellMeta(); cellPointer = null; }
  else if (v === "macro") { bodies = []; trees = []; creatures = []; ecoHadCreatures = false; lifeShelter = null; mutateActive = false; ecoTreeEaten = false; weather = freshWeather(); terrain = freshTerrain(); }
  else if (v === "planetary") { /* planets are removed one by one from the info line, never cleared */ }
  flashes = [];
}
/* The view a story phase actually opens in. Phase 4 is two
   chapters wearing one number: until the Cellular chapter
   completes, Phase 4 opens in the water, not on the land. Once
   story.cellular.complete is set, Phase 4 is the Macro chapter
   it always was. Every other phase opens where PHASE_VIEWS
   says. */
function storyPhaseView() {
  if (story.phase === 4 && !(story.cellular && story.cellular.complete)) return "cellular";
  return PHASE_VIEWS[story.phase];
}
/* Story phase entry: stash the freeplay scene for the phase view, start
   the phase view clean, lock the view switcher to the phase. */
let storyStash = {};
function enterStoryPhase() {
  const v = storyPhaseView();
  if (!v) return;
  storyMode = true;
  refreshViewOptions();
  if (typeof updateSolUI === "function") updateSolUI();
  if (!(v in storyStash)) storyStash[v] = scenes[v];
  scenes[v] = null;
  switchView(v, true);
  clearViewEntities(v);
  const items = storyBankItems(v);
  if (items.length) brush[v] = items[0].id;
  buildBankCats(); updateReadout();
  // The view switcher stays locked to the phase, except in the
  // Chain of Life epilogue, where it offers Macro and Planetary.
  ui.viewSel.disabled = !story.planetaryUnlocked;
  if (typeof updateZoomUI === "function") updateZoomUI();
  el("storyBar").classList.add("on");
  el("storyCard").classList.add("on");
  storyAtomTimer = 0; storyWorldTimer = 0;
  updateStoryCard();
  showToast("Story - Phase " + story.phase + ": " + (v === "cellular" ? "Cellular" : PHASE_NAMES[story.phase]));
  // The Cellular chapter (v20): entering Phase 4 in the water
  // seeds the primordial pool, flavored by Home's own record.
  if (v === "cellular") seedStoryPool();
  // Continuing a Checkpoint 5 save lands here with the anomaly still
  // owed: the beat plays on entry, in the fresh scene.
  if (story.phase === 5 && story.checkpoints >= 5 && !story.life.anomaly) runAnomaly();
}
/* The anomaly beat: scripted story text first, then the first
   creature. It can only fire after Checkpoint 5 (First Shelter);
   runAnomaly itself refuses earlier states, so no other caller can
   jump the order. */
function runAnomaly() {
  if (story.checkpoints < 5 || story.life.anomaly) return null;
  story.life.anomaly = true;
  persistStory();
  unlock("anomaly");
  if (typeof updateStoryCard === "function") updateStoryCard();
  const ov = el("anomalyOverlay");
  if (ov) ov.classList.add("open");
  return true;
}
/* Dismissing the anomaly text spawns the first creature, of species
   A, near the shelter the player built. */
function spawnAnomalyCreature() {
  if (!story.life.anomaly || story.life.anomalySpawned) return null;
  story.life.anomalySpawned = true;
  persistStory();
  const c = spawnCreature(story.life.shelterX || W / 2, "A");
  if (c) showToast("It looks around. It is alive, and it is hungry.");
  return c;
}
function exitStory(toMenu) {
  saveScene();
  Object.keys(storyStash).forEach(k => { scenes[k] = storyStash[k]; });
  storyStash = {};
  storyMode = false;
  storyAtomTimer = 0; storyWorldTimer = 0;
  ui.viewSel.disabled = false;
  el("storyBar").classList.remove("on");
  el("storyCard").classList.remove("on");
  el("checkpointOverlay").classList.remove("open");
  el("completeOverlay").classList.remove("open");
  refreshViewOptions();
  loadScene(view);
  buildBankCats(); updateReadout();
  if (typeof updateZoomUI === "function") updateZoomUI();
  if (typeof updateSolUI === "function") updateSolUI();
  if (toMenu) showMenuInstant();
}
function startStory(snapshot, chapter) {
  if (snapshot) {
    story = Object.assign(freshStory(), JSON.parse(JSON.stringify(snapshot)),
      { built: Object.assign(freshStory().built, snapshot.built || {}),
        life: Object.assign(freshLife5(), snapshot.life || {}),
        sent: Object.assign(freshStory().sent, snapshot.sent || {}),
        drake: Object.assign(freshStory().drake, snapshot.drake || {}),
        tech: Object.assign(freshStory().tech, snapshot.tech || {}),
        cellular: Object.assign(freshStory().cellular, snapshot.cellular || {}) });
    persistStory();
  }
  if (chapter === "sentience" && story.complete && story.checkpoints === 7 && story.epilogueDone) {
    // The Sentience chapter (v13) can also be entered straight
    // from the epilogue, for a story that skipped Fruits of Life:
    // its world is whole and its star is open, which is all the
    // chapter asks. The Planetary unlock stays exactly as it was.
    story.complete = false;
    story.phase = 8;
    persistStory();
  } else if (story.complete && story.checkpoints === 9) {
    // Sentience is witnessed; the final chapter, Drake's
    // Equation (v14), continues from the same world and the
    // same species. The Planetary unlock stays as it was.
    story.complete = false;
    story.phase = 9;
    persistStory();
  } else if (story.complete && story.checkpoints >= 9) {
    story = freshStory();   // the whole arc, Drake's Equation included, is done: a true replay
  } else if (story.complete && story.checkpoints === 8) {
    // A story that finished Fruits of Life continues into the
    // post-completion chapter, Sentience. The Planetary unlock
    // from Checkpoint 7 stays exactly as it was.
    story.complete = false;
    story.phase = 8;
    persistStory();
  } else if (story.complete && story.checkpoints === 7 && story.epilogueDone) {
    // A story that saw its world whole does not restart either:
    // it continues into the final chapter, Fruits of Life. The
    // Planetary unlock from Checkpoint 7 stays exactly as it was.
    story.complete = false;
    story.phase = 7;
    persistStory();
  } else if (story.complete && story.checkpoints === 6) {
    // A story finished under the First Life arc does not restart:
    // it continues into the Chain of Life chapter.
    story.complete = false;
    story.phase = 6;
    persistStory();
  } else if (story.complete && story.checkpoints === 4) {
    // A story finished under the old four-checkpoint arc does not
    // restart: it continues into the First Life chapter.
    story.complete = false;
    story.phase = 5;
    persistStory();
  }
  if (!story.started) {
    story.started = true;
    persistStory();
    unlock("awakening");
  }
  hideMenu();
  enterStoryPhase();
  renderJourney();
}
function renderStoryScreen() {
  const st = el("storyStatus"), btn = el("storyStartBtn");
  if (!st || !btn) return;
  if (!story.started) { st.textContent = "Not started yet. Nine phases: Quantum, Atomic, Molecular, then the Cellular chapter inside the fourth phase, Macro, First Life, Chain of Life, Fruits of Life, Sentience, Drake's Equation."; btn.textContent = "Start Story"; }
  else if (story.complete && story.checkpoints >= 10) { st.textContent = "Story complete. You built a universe from nothing, filled its Chain of Life, saw it whole, taught it to bloom, watched someone look back, and balanced the equation itself. For now. Replay any time."; btn.textContent = "Replay Story"; }
  else if (story.complete && story.checkpoints === 9 && !(story.tech && story.tech.complete)) { st.textContent = "Someone looked back. Before the stars, the workbench: a species must grow curious, bank a wheel, an engine, and power itself, before any civilization can be founded in its name."; btn.textContent = "Continue: The Workshop"; }
  else if (story.complete && story.checkpoints === 9) { st.textContent = "Someone looked back. One last chapter waits among the stars: Drake's Equation. Keep them alive long enough, and the equation balances."; btn.textContent = "Continue: Drake's Equation"; }
  else if (story.complete && story.checkpoints >= 9) { st.textContent = "Story complete. You built a universe from nothing, filled its Chain of Life, saw it whole, taught it to bloom, and one day, someone looked back. Replay any time."; btn.textContent = "Replay Story"; }
  else if (story.complete && story.checkpoints >= 8) { st.textContent = "The world learned to bloom. One last chapter waits beyond the garden: Sentience."; btn.textContent = "Continue: Sentience"; }
  else if (story.complete && story.checkpoints >= 7 && story.epilogueDone) { st.textContent = "Your world is a planet now. One more chapter waits in the garden: Fruits of Life."; btn.textContent = "Continue: Fruits of Life"; }
  else if (story.complete && story.checkpoints >= 6) { st.textContent = "First Life is awake and sustaining itself. The final chapter waits: Chain of Life."; btn.textContent = "Continue: Chain of Life"; }
  else if (story.complete) { st.textContent = "You built a first world. A new chapter waits: First Life."; btn.textContent = "Continue: First Life"; }
  else { st.textContent = "In progress: Phase " + story.phase + " (" + (PHASE_NAMES[story.phase] || "") + "), " + story.checkpoints + " of 10 checkpoints reached."; btn.textContent = "Continue Story"; }
}
function updateStoryCard() {
  const card = el("storyCard");
  if (!card) return;
  const label = el("storyPhaseLabel");
  if (label) label.textContent = "Story - Phase " + story.phase + ": " +
    (story.phase === 4 && !(story.cellular && story.cellular.complete) ? "Cellular" : (PHASE_NAMES[story.phase] || ""));
  const g = el("storyGoalText");
  if (!g) return;
  const b = story.built, f = x => x ? "1" : "0";
  if (story.phase === 1) g.innerHTML = "Build: Proton (" + f(b.proton) + "/1), Neutron (" + f(b.neutron) + "/1), Hydrogen (" + f(b.hydrogen) + "/1).<br>Drag quarks together slowly, with a gluon close enough to bind them: only a gluon-bound triple counts as a discovery, and discoveries are the only way into the Atomic view.";
  else if (story.phase === 2) g.innerHTML = "Build a stable atom: a nucleus of protons and neutrons, with 2 or more electrons in orbit range.<br>Stability: " + Math.min(storyAtomTimer, 3).toFixed(1) + "s / 3s" + (story.atomName ? "<br>First atom held: " + story.atomName : "");
  else if (story.phase === 3) g.innerHTML = "Build: H2O (" + f(b.water) + "/1), then CO2 (" + f(b.co2) + "/1)." + (b.water ? "<br>Nitrogen is unlocked in the bank." : "");
  else if (story.phase === 4 && !(story.cellular && story.cellular.complete)) {
    const pc = typeof playerCell === "function" ? playerCell() : null;
    const evolved = pc ? cellOrgTotal(pc) - 1 : 0;
    g.innerHTML = "Cellular: before the world, the cell. Wake, eat, grow, become many.<br>" +
      "Mass: " + (pc ? Math.round(pc.mass) : 0) + " - Organelles evolved: " + Math.min(Math.max(0, evolved), 2) + "/2 - Daughters bound: " +
      (pc ? (pc.colony || 0) : 0) + "/" + CELL_RULES.colonyNeed +
      ".<br>Press and hold on the water to swim. Eat plant matter and protein to grow; every stretch of growth banks evolution points, and the Cell Editor (in the controls) spends them. Divide at mass " + CELL_RULES.divideMass +
      " and your daughters stay bound: at " + CELL_RULES.colonyNeed + " bound, the colony specializes, and the organism emerges onto the land.";
  }
  else if (story.phase === 4) g.innerHTML = "Shape a world: bodies " + Math.min(storyWorldInfo.bodies, 25) + "/25, tallest standing stack " + Math.min(storyWorldInfo.stack, 4) + "/4, held " + Math.min(storyWorldTimer, 3).toFixed(1) + "s / 3s.";
  else if (story.phase === 5) {
    const L = story.life;
    if (story.checkpoints < 5) {
      g.innerHTML = "First Life, part one: shape a home.<br>Soil patches: " + Math.min(L.soil, 6) + "/6 - Seeds planted: " + Math.min(L.seeds, 4) + "/4 - Trees grown: " + Math.min(L.trees, 3) + "/3 - Tree uprooted: " + (L.uprooted ? 1 : 0) + "/1 - Shelter: " + (lifeShelter ? "standing" : "not yet") +
        ".<br>Seeds only sprout in soil. Fresh water and fertilizer grow trees faster. Rip a tree up with the Uproot tool (or a hard knock) for logs: two near-vertical logs with a log across their tops, plus one more log in the footprint, make a shelter.";
    } else {
      g.innerHTML = "First Life, part two: keep them alive.<br>Creatures alive now: " + creatures.length + " - A birth witnessed: " + (L.born ? "yes" : "no") + " - Fertilizer dropped: " + (L.fert ? "yes" : "no") + " - Three alive at once: " + (L.pop3 ? "yes" : "no") +
        ".<br>They eat leaves and remains, drink from pools, and burrow into soil to rest. Water left sitting turns stagnant, and stagnant water can make a drinker sick.";
    }
  }
  else if (story.phase === 6) {
    if (!story.planetaryUnlocked) {
      g.innerHTML = "Chain of Life: one creature per niche, every niche filled at the same time.<br>" + chainListHTML() +
        "<br>A niche opens only when its factor exists in the world. A creature claims an open niche by living it, or by lingering near its factor while the factor holds.";
    } else if (!story.epilogueDone) {
      g.innerHTML = "The Chain is complete, and the ladder is open.<br><b>Zoom out. See your world whole.</b><br>Slide the zoom bar at the bottom out to Planetary, or pick Planetary in the View dropdown.";
    } else {
      g.innerHTML = "Your world is a planet now.<br>Keep playing: zoom back in to edit the surface, or stay out and shape the planet from orbit.";
    }
  }
  else if (story.phase === 7) {
    g.innerHTML = "Fruits of Life: one plant per niche, every niche filled at the same time.<br>" +
      (mutateActive ? "The mutate factor is awake in this world: seeds can change." : "The seeds have not changed yet. The mutate factor wakes when a second creature lives in this world.") + "<br>" + fruitListHTML() +
      "<br>A plant niche opens only when its factors exist in the world. Plant seeds where the factors gather, and germination decides what rises.";
  }
  else if (story.phase === 8) {
    const S = story.sent || {};
    const condNow = sentienceReady(sceneForPlanet("home"));
    const mark = x => x ? "&#10003;" : "&#183;";
    g.innerHTML = "Sentience: the last chapter. Give the world back to itself, and wait.<br>" +
      mark(S.locked) + " Lock in Home's ecosphere (Planetary view: select Home, then Lock In Ecosphere)<br>" +
      mark(S.dawned || condNow) + " Meet every dawn condition in Home's world<br>" +
      mark(S.dawned) + " Witness the dawn<br>" +
      mark(S.settled) + " Raise the species to Settled: a first sentient child is born<br>" +
      sentiencePanelHTML("home") +
      "<br>From the surface, a locked world cannot be touched. From Planetary view it can still be painted, and its star still worked.";
  }
  else if (story.phase === 9 && !(story.tech && story.tech.complete)) {
    const T = story.tech || {};
    const mark = x => x ? "&#10003;" : "&#183;";
    const tech = techForPlanet("home");
    g.innerHTML = "The Tech Phase: tools before stars. A civilization is not founded on endurance alone; it is founded on power.<br>" +
      mark(T.curious) + " Reach Curious: the species ends a revolution alive (Tech Level 1)<br>" +
      mark(T.wheel) + " Bank the Wheel in the Cov'Tech Bank (Workshop, from Home's panel in Planetary view)<br>" +
      mark(T.engine) + " Bank the Engine: fire that turns a fan<br>" +
      mark(T.power) + " Bank Power: a generator and a battery<br>" +
      (tech ? "<br>Tech Level " + tech.level + ": " + TECH_LEVEL_NAMES[tech.level] + " - Tech Score " + techScoreOf(tech) + "<br>" : "") +
      "<br>The Workshop opens from Home's planet panel once the species is Curious. Stone wheels bank higher than wooden ones. Choose like it matters, because it does.";
  }
  else if (story.phase === 9) {
    const D = story.drake || {};
    const mark = x => x ? "&#10003;" : "&#183;";
    g.innerHTML = "Drake's Equation: the last question. Keep them alive among the stars.<br>" +
      mark(D.founded) + " Survive three revolutions after the dawn: a civilization is founded<br>" +
      mark(D.signals) + " First Signals: hold two stable revolutions<br>" +
      mark(D.colony) + " Raise a banner on another world: the first colony<br>" +
      mark(D.trade) + " Weave the Trade Web, and sustain a route a full revolution<br>" +
      mark(D.watch) + " The Long Watch: five revolutions, unbroken<br>" +
      drakePanelHTML("home") +
      "<br>Space itself turns hostile now: scrub anomalies out of the sky with a press and drag, and swat or tap comets down before they strike. As the civilization climbs the equation, it learns to defend itself.";
  }
  // The Dyson Accord epilogue (v19): past the last checkpoint,
  // the card names the one work that remains, or its closing.
  if (story.phase === 9 && story.checkpoints >= 10) {
    g.innerHTML += "<br><br>Epilogue: <b>The Dyson Accord</b>. " + (story.dyson && story.dyson.complete
      ? "The sphere is closed, and the story's last page is written in shared light."
      : "One last work remains, and it belongs to every civilization at once: climb the energy ladder, raise the sphere together, and hold the Accord until it closes.");
  }
  // The Fruits of Life runs live underneath the First Life and
  // Chain chapters too: the panel rides along so the player can
  // watch plant niches open and fill while the animals sort out
  // their own hierarchy.
  if (story.phase === 5 || story.phase === 6) {
    g.innerHTML += "<br><br>Fruits of Life: " + (mutateActive ? "the seeds have changed. Mutations are live in this world." : "the seeds are unchanged, for now.") + "<br>" + fruitListHTML();
  }
  // Weather Phenomena ride along in every macro phase: the sky
  // works over every chapter, and the panel shows what it has
  // done and what it is gathering toward. The Sol line names the
  // Story rule where it applies: the star is beyond reach here,
  // and its light still shapes the world.
  if (story.phase >= 4) {
    g.innerHTML += "<br><br>Weather Phenomena - Sol " + Math.round(getSol()) +
      (storyMode ? " (the star is beyond your reach; work it from Planetary view once the ladder opens)" : "") +
      "<br>" + weatherListHTML();
  }
}
function showCheckpoint(name, n) {
  const ov = el("checkpointOverlay");
  if (!ov) return;
  el("checkpointTitle").textContent = name;
  ov.classList.add("open");
}
function showStoryComplete() {
  const ov = el("completeOverlay");
  if (!ov) return;
  const title = el("completeTitle");
  if (title) title.textContent = "You built a universe from nothing.";
  const earned = MILESTONES.filter(m => ach[m[1]]).length;
  // Drake's Equation (v14) is the last chapter now: its
  // completion closes the story with the equation's own line.
  // Below it, Sentience (v13) closes with its line, and Fruits
  // of Life (v8) with the garden's, as before.
  el("completeMsg").textContent = story.checkpoints >= 10
    ? "The equation balances. For now. The story is complete, with " + earned + " of " + MILESTONES.length + " achievements earned. Replay stays available from the Story screen."
    : story.checkpoints >= 9
    ? "And then, one day, someone looked back. The story is complete, with " + earned + " of " + MILESTONES.length + " achievements earned. Replay stays available from the Story screen."
    : story.checkpoints >= 8
    ? "And the world learned to bloom. The story is complete, with " + earned + " of " + MILESTONES.length + " achievements earned. Replay stays available from the Story screen."
    : "The current story arc is complete, with " + earned + " of " + MILESTONES.length + " achievements earned. Replay stays available from the Story screen.";
  ov.classList.add("open");
}
/* The epilogue: the player's first entry into Planetary inside
   Story, with the Chain complete. Home is re-derived from the
   macro environment as it stands at this moment (its water, ice,
   heat, hue, and air all read off the world they built), and the
   story completes. Not a checkpoint: no story save is written
   here, by the checkpoint-only rule. */
function completeEpilogue() {
  if (!storyMode || !story.planetaryUnlocked || story.epilogueDone) return null;
  const derived = derivePlanetFromMacro(bodies, trees, parseFloat(ui.temp.value));
  const home = planets.find(p => p.id === "home") || planets[0];
  if (home) {
    home.hue = derived.hue; home.baseHue = derived.hue;
    home.water = derived.water; home.ice = derived.ice;
    home.atmosphere = derived.atmosphere; home.heat = derived.heat;
    persistPlanets();
    renderPlanetInfo();
  }
  story.epilogueDone = true;
  story.complete = true;
  persistStory();
  life.flag_world_whole = 1;
  unlock("world-whole");
  if (typeof syncProgress === "function") syncProgress();
  if (typeof updateStoryCard === "function") updateStoryCard();
  showEpilogueComplete();
  return derived;
}
function showEpilogueComplete() {
  const ov = el("completeOverlay");
  if (!ov) return;
  const title = el("completeTitle");
  if (title) title.textContent = "Your world is a planet now.";
  const earned = MILESTONES.filter(m => ach[m[1]]).length;
  el("completeMsg").textContent = "You built a universe from nothing, woke a mind in it, filled its Chain of Life, and then stepped back far enough to see the whole of it at once: one living planet, still yours to shape. The story is complete, with " + earned + " of " + MILESTONES.length + " achievements earned. Replay stays available from the Story screen.";
  ov.classList.add("open");
}

/* Menu + story bindings */
el("menuGamemodes").addEventListener("click", () => showMenuPage("gamemodes"));
el("menuSaves").addEventListener("click", () => showMenuPage("saves"));
el("menuInfo").addEventListener("click", () => { renderChainPanel(); renderFruitPanel(); renderWeatherPanel(); renderQPPanel(); renderSentiencePanel(); renderDrakePanel(); showMenuPage("info"); });
el("menuJourney").addEventListener("click", () => { hideMenu(); renderJourney(); el("journeyPanel").classList.add("open"); el("profilePanel").classList.remove("open"); });
el("menuProfile").addEventListener("click", () => { hideMenu(); el("profilePanel").classList.add("open"); el("journeyPanel").classList.remove("open"); });
el("menuProgression").addEventListener("click", () => { treeReturn = "menu"; showMenuPage("tree"); });
document.querySelectorAll("[data-menuback]").forEach(b => b.addEventListener("click", () => showMenuPage("menu")));
el("gmFreeplay").addEventListener("click", () => {
  hideMenu();
  if (storyMode) exitStory(false);
  // Freeplay has no walls (v14, Hayden's standing rule): entering
  // Sandbox never bounces the player anywhere. Every view is open
  // from the start; the Atomic discovery gate binds Story only,
  // and discoveries still record when they happen.
  showToast("Freeplay. Every view is open.");
});
el("gmStory").addEventListener("click", () => showMenuPage("story"));
el("storyStartBtn").addEventListener("click", () => startStory());
el("storyTreeBtn").addEventListener("click", () => { treeReturn = "story"; showMenuPage("tree"); });
el("treeBack").addEventListener("click", () => {
  if (treeReturn === "game") hideMenu();
  else if (treeReturn === "story") showMenuPage("story");
  else showMenuPage("menu");
});
el("journeyTreeBtn").addEventListener("click", () => openTree("game"));
el("storyTreeBtn2").addEventListener("click", () => openTree("game"));
el("storyExitBtn").addEventListener("click", () => exitStory(true));
el("replayWelcome").addEventListener("click", () => startWelcome(() => showMenuPage("info")));
el("checkpointBtn").addEventListener("click", () => {
  el("checkpointOverlay").classList.remove("open");
  if (story.complete) showStoryComplete();
  else if (story.checkpoints === 5 && story.phase === 5 && !story.life.anomaly) runAnomaly();
  else if (story.checkpoints === 6 && story.phase === 6) {
    // Into the Chain of Life chapter in the SAME living world: the
    // ecosystem the player just sustained is the chapter's board,
    // so there is no phase re-entry and no scene reset here.
    updateStoryCard();
    showToast("Story - Phase 6: Chain of Life");
  }
  else if (story.checkpoints === 7 && !story.epilogueDone) {
    // The Chain is filled and the ladder just opened: stay in the
    // world and point at the way out.
    updateStoryCard();
    if (typeof updateZoomUI === "function") updateZoomUI();
    showToast("The zoom ladder is open. Zoom out, and see your world whole.");
  }
  else enterStoryPhase();
});
el("anomalyBtn").addEventListener("click", () => {
  el("anomalyOverlay").classList.remove("open");
  spawnAnomalyCreature();
});
el("completePlayBtn").addEventListener("click", () => { el("completeOverlay").classList.remove("open"); exitStory(false); });
el("completeMenuBtn").addEventListener("click", () => exitStory(true));
el("savesList").addEventListener("click", e => {
  const cont = e.target.closest ? e.target.closest("[data-continue]") : null;
  const sent = e.target.closest ? e.target.closest("[data-sentience]") : null;
  const del = e.target.closest ? e.target.closest("[data-delsave]") : null;
  if (sent) {
    const sv = storySaves.find(x => String(x.id) === sent.dataset.sentience);
    if (sv) startStory(sv.story, "sentience");
  } else if (cont) {
    const sv = storySaves.find(x => String(x.id) === cont.dataset.continue);
    if (sv) startStory(sv.story);
  } else if (del) {
    storySaves = storySaves.filter(x => String(x.id) !== del.dataset.delsave);
    persistStorySaves();
    renderSaves();
  }
});
if (ui.menuBtn) ui.menuBtn.addEventListener("click", () => showMenuInstant());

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
    viewsVisited: life.viewsVisited,
    // Macro Combine v4 counters (additive keys, same whitelist pattern)
    waterMerges: life.waterMerges, splashes: life.splashes,
    dunesFormed: life.dunesFormed, wetSandMade: life.wetSandMade,
    rocksFused: life.rocksFused, combinedBreaks: life.combinedBreaks,
    flag_dune_builder: ach["dune-builder"] ? 1 : 0,
    // Zoom Ladder + Planetary v5 counters (additive keys, same whitelist pattern)
    planetsCreated: life.planetsCreated, terraforms: life.terraforms,
    flag_system_five: life.flag_system_five,
    // Story mode counters (additive keys, same whitelist pattern as v2)
    storyPhase: story.phase, storyCheckpoints: story.checkpoints,
    quantumBuilt: life.quantumBuilt, atomsBuilt: life.atomsBuilt,
    // First Life v6 counters (additive keys, same whitelist pattern)
    treesGrown: life.treesGrown, logsMade: life.logsMade,
    creaturesBorn: life.creaturesBorn, creaturesDied: life.creaturesDied,
    extinctions: life.extinctions, generations: life.generations,
    flag_first_shelter: ach["first-shelter"] ? 1 : 0,
    flag_anomaly: ach["anomaly"] ? 1 : 0,
    flag_extinction: ach["extinction-event"] ? 1 : 0,
    flag_circle_of_life: ach["circle-of-life"] ? 1 : 0,
    // Chain of Life v7 counters (additive keys, same whitelist pattern)
    nichesFilled: life.nichesFilled,
    flag_full_chain: life.flag_full_chain,
    flag_world_whole: life.flag_world_whole,
    // Fruits of Life v8 counters (additive keys, same whitelist pattern)
    plantsMutated: life.plantsMutated, fruitsEaten: life.fruitsEaten,
    flag_mutate: life.flag_mutate, flag_full_garden: life.flag_full_garden,
    flag_fruit_bearer: life.flag_fruit_bearer, flag_fruit_of_life: life.flag_fruit_of_life,
    // Sol + Weather Phenomena v9 counters (additive keys, same whitelist pattern)
    evaporations: life.evaporations, cloudsFormed: life.cloudsFormed,
    weatherEvents: life.weatherEvents,
    flag_first_cloud: life.flag_first_cloud, flag_first_rain: life.flag_first_rain,
    flag_storm_witness: life.flag_storm_witness, flag_blizzard: life.flag_blizzard,
    // Terrain, Climate, Pattern Weather + Achievement Weather v10 counters (additive keys, same whitelist pattern)
    terrainEdits: life.terrainEdits, altitudeReached: Math.round(life.altitudeReached || 0),
    flag_three_climates: life.flag_three_climates, flag_celebration: life.flag_celebration,
    // Quantum Phenomena v11 counters (additive keys, same whitelist pattern)
    quantumEvents: life.quantumEvents,
    flag_tunnel: life.flag_tunnel, flag_entangled: life.flag_entangled,
    flag_vacuum_witness: life.flag_vacuum_witness,
    // Orbital Mechanics + Planet Seeds v12 counters (additive keys, same whitelist pattern)
    seedsPlanted: life.seedsPlanted, seedsBurned: life.seedsBurned,
    moonsFormed: life.moonsFormed, planetsFormed: life.planetsFormed,
    flag_moon: life.flag_moon, flag_world_forged: life.flag_world_forged,
    flag_seed_burned: life.flag_seed_burned,
    // Sentience v13 counters (additive keys, same whitelist pattern)
    sentientsBorn: life.sentientsBorn, sentientsPlanted: life.sentientsPlanted,
    dawnCount: life.dawnCount,
    flag_dawn: life.flag_dawn, flag_second_dawn: life.flag_second_dawn,
    flag_flourishing: life.flag_flourishing,
    // Drake's Equation v14 counters (additive keys, same whitelist pattern)
    civsFounded: life.civsFounded, coloniesFounded: life.coloniesFounded,
    shipsLost: life.shipsLost, cometsStopped: life.cometsStopped,
    anomaliesScrubbed: life.anomaliesScrubbed, revolutionsSurvived: life.revolutionsSurvived,
    flag_first_signals: life.flag_first_signals, flag_first_colony: life.flag_first_colony,
    flag_trade_web: life.flag_trade_web, flag_rogue: life.flag_rogue,
    flag_first_contact: life.flag_first_contact, flag_long_watch: life.flag_long_watch
  };
}
let syncTimer = null, syncBusy = false;
function applyServerJourney(data) {
  if (!data || !Array.isArray(data.achievements)) return;
  serverJourneySeen = data;
  let changed = false;
  for (const a of data.achievements) if (a.earned && !ach[a.id]) { ach[a.id] = a.earnedAt ? Date.parse(a.earnedAt) : Date.now(); changed = true; }
  if (changed) {
    localStorage.setItem("hwgame_ach_v1", JSON.stringify(ach)); renderJourney();
    // Achievement Weather (v10): a milestone the server confirms as
    // newly earned is still an earning moment, so the world marks
    // it too. Re-applying the same journey changes nothing and
    // fires nothing.
    if (typeof celebrate === "function") celebrate();
  }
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
/* Entry routing (1.2.2, Hayden's ruling): the welcome animation is a
   signed-in-only greeting. Callers pass opts.welcome explicitly:
   sign-in (loadProfileAndEnter, including a restored session) passes
   welcome: true; the Play demo entry passes welcome: false and lands
   straight on the main menu. The Replay welcome link on Info follows
   the same rule: visible when signed in, hidden in demo. */
function enterGame(name, email, opts) {
  const signedIn = !!(session && session.access_token);
  const welcome = opts && typeof opts.welcome === "boolean" ? opts.welcome : signedIn;
  loginView.style.display = "none"; gameView.style.display = "flex";
  document.getElementById("profName").textContent = name || "Hayden";
  document.getElementById("profEmail").textContent = email || "";
  document.getElementById("profAvatar").textContent = (name || "H").trim().split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase();
  const inp = document.getElementById("profNameInput"); if (name && !name.includes("(demo)")) inp.value = name;
  const rw = document.getElementById("replayWelcome");
  if (rw) rw.style.display = signedIn ? "" : "none";
  resize(); seedOpeningScene("particle");
  if (welcome) startWelcomeThenMenu(); else showMenu();
  if (session && DEPLOY.live) {
    apiFetch("/api/journey").then(res => { if (res.ok) applyServerJourney(res.body); }).catch(() => {});
    syncProgress();
    clearInterval(syncTimer); syncTimer = setInterval(syncProgress, 20000);
  }
}
function loadProfileAndEnter(sess) {
  apiFetch("/api/profile").then(res => {
    if (res.ok) enterGame(res.body.displayName || (sess.user && sess.user.email) || "Hayden", res.body.email || (sess.user && sess.user.email) || "", { welcome: true });
    else if (res.status === 503) { enterGame((sess.user && sess.user.email) || "Hayden", sess.user && sess.user.email, { welcome: true }); showToast("Signed in. Server progress storage is still deploying, progress saves on this device for now."); }
    else enterGame((sess.user && sess.user.email) || "Hayden", sess.user && sess.user.email, { welcome: true });
  }).catch(() => enterGame((sess.user && sess.user.email) || "Hayden", sess.user && sess.user.email, { welcome: true }));
}
/* Demo entry: NO welcome, by Hayden's ruling (1.2.2). The welcome
   animation greets signed-in entries only. Demo enters through
   enterDemo, which passes welcome: false, so enterGame calls showMenu()
   directly: no welcome overlay, no Skip. The build-v3 smoke suite
   asserts enterDemo never references the welcome and carries
   welcome: false, while the sign-in chain carries welcome: true.
   Demo identity and offline behavior are unchanged. */
function enterDemo() { saveSession(null); enterGame("Hayden (demo)", "Demo mode - progress saves on this device only", { welcome: false }); }
document.getElementById("demoBtn").addEventListener("click", enterDemo);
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


/* ================= Tech Levels, the Workshop, and the Cov'Tech Bank (v18) =================
   A technological childhood between Sentience and Drake's
   Equation. A dawned species starts at Tech Level 0, "Sticks &
   Stones". Ending its first revolution alive makes it Curious
   (Tech Level 1), opens the Workshop, and starts the Mecha
   Discovery questline: the Wheel, the Engine, then Power, each
   build banked in the Cov'Tech Bank. Founding takes both
   clocks now: three revolutions endured AND power banked.
   After founding, the Pressure Hull and Life Support builds
   gate colonization, Tech Levels 5 to 7 arrive with Drake
   stages 3 to 5, and the bank's Tech Score (the sum of each
   step's best score) feeds ship design quality and production,
   measured as growth above the score the civ was founded with:
   the mandatory questline is priced into the base numbers, and
   only later gains compound. A re-dawn after extinction starts
   a fresh line at Level 0 with an empty bank. */

const TECH_LEVEL_NAMES = ["Sticks & Stones", "Curious", "Tinkerer", "Combustible Motion",
  "First Power", "Hullwright", "Webwright", "Starwright"];
const TECH_BADGES = {
  curious: { name: "Curious", desc: "Ended a first revolution alive, and started asking what things are for." },
  engineering: { name: "Engineering", desc: "Banked the Wheel: the first machine that keeps its shape while it moves." }
};
const TECH_STEPS = [
  { id: "wheel", name: "The Wheel", need: { level: 1 }, blurb: "A ring of one material around a hub that rolls and keeps its shape." },
  { id: "engine", name: "The Engine", need: { level: 2 }, blurb: "Fire, aimed: a burning fuel whose jet turns fans." },
  { id: "power", name: "Generator and Battery", need: { level: 3 }, blurb: "A magnet moving through a coil makes charge; a cell holds it after the motion stops." },
  { id: "hull", name: "Pressure Hull", need: { stage: 2 }, blurb: "A sealed ring of hull plates that holds its air under a shaking." },
  { id: "life-support", name: "Life Support", need: { stage: 3 }, blurb: "An enclosure with green life and water whose air stays kind." }
];
function techStepDef(stepId) { return TECH_STEPS.find(s => s.id === stepId) || null; }

/* The toolbox. tier: where the stock appears (a Tech Level, or a
   Drake stage once founded). dur: the durability the material
   lends a banked build. base: the Wheel evaluator's material
   base score. power: a fuel's jet strength. capacity: a cell's
   charge store. binder: links harder than plain contact. */
const WORKSHOP_ITEMS = {
  stick:       { name: "Stick",         tier: { level: 1 }, r: 9,  mass: 0.5, color: "#b08954", dur: 20, base: 34 },
  stone:       { name: "Stone",         tier: { level: 1 }, r: 10, mass: 2.2, color: "#9aa3ad", dur: 60, base: 75 },
  plank:       { name: "Wood Plank",    tier: { level: 1 }, r: 11, mass: 0.9, color: "#c99a5b", dur: 35, base: 40 },
  vine:        { name: "Vine",          tier: { level: 1 }, r: 7,  mass: 0.3, color: "#7fae5a", dur: 15, binder: true },
  clay:        { name: "Clay",          tier: { level: 1 }, r: 10, mass: 1.4, color: "#b06a4a", dur: 25, base: 30 },
  fuel:        { name: "Fuel",          tier: { level: 2 }, r: 10, mass: 0.8, color: "#e07b39", dur: 10, power: 30 },
  piston:      { name: "Piston",        tier: { level: 3 }, r: 10, mass: 1.6, color: "#c7ccd4", dur: 70 },
  strongmetal: { name: "Strong Metal",  tier: { level: 3 }, r: 10, mass: 2.6, color: "#d7dee8", dur: 95, base: 110 },
  strongfuel:  { name: "Strong Fuel",   tier: { level: 3 }, r: 10, mass: 0.9, color: "#e85454", dur: 12, power: 60 },
  coil:        { name: "Coil",          tier: { level: 3 }, r: 11, mass: 1.0, color: "#d8a03c", dur: 40 },
  magnet:      { name: "Magnet",        tier: { level: 3 }, r: 9,  mass: 1.8, color: "#7a86e8", dur: 55 },
  wire:        { name: "Wire",          tier: { level: 3 }, r: 6,  mass: 0.2, color: "#e8e2c8", dur: 20, binder: true },
  cell:        { name: "Battery Cell",  tier: { level: 3 }, r: 10, mass: 1.2, color: "#8fd14f", dur: 45, capacity: 40 },
  hull:        { name: "Hull Plate",    tier: { stage: 2 }, r: 11, mass: 2.0, color: "#aebfd4", dur: 85, base: 85 },
  sealant:     { name: "Sealant",       tier: { stage: 2 }, r: 8,  mass: 0.4, color: "#e8eef4", dur: 30, binder: true },
  plant:       { name: "Plant Cutting", tier: { stage: 2 }, r: 9,  mass: 0.4, color: "#5fbf6e", dur: 15 },
  tank:        { name: "Water Tank",    tier: { stage: 2 }, r: 10, mass: 1.6, color: "#5aa7d6", dur: 50 },
  composite:   { name: "Composite",     tier: { stage: 3 }, r: 10, mass: 1.4, color: "#c9b8e8", dur: 90, base: 95 },
  fuelcell:    { name: "Fuel Cell",     tier: { stage: 3 }, r: 10, mass: 1.1, color: "#e8c85a", dur: 50, power: 45 },
  circuit:     { name: "Circuit",       tier: { stage: 4 }, r: 9,  mass: 0.5, color: "#5ad6c2", dur: 35 },
  servo:       { name: "Servo",         tier: { stage: 4 }, r: 10, mass: 1.3, color: "#d68ab0", dur: 65 },
  starmetal:   { name: "Starmetal",     tier: { stage: 5 }, r: 10, mass: 2.4, color: "#f2e6b8", dur: 120, base: 130 },
  conduit:     { name: "Plasma Conduit", tier: { stage: 5 }, r: 9, mass: 0.9, color: "#b06ae8", dur: 60 }
};
const TECH_RULES = {
  linkReach: 16,           // parts bind when their edges come this close
  wheelMinParts: 5,
  wheelMinRoundness: 0.55,
  wheelRollDistance: 120,  // bench units a banking wheel must travel
  wheelMinRetention: 0.5,  // fraction of links that must survive the roll
  engineRange: 300,        // a jet's reach in bench units
  engineMaxSpin: 40,       // the assumed maximum fan speed in the score
  powerStoreThreshold: 25, // stored charge a banking battery must hold
  hullMinPlates: 8,
  hullMinClosure: 0.75,
  hullMinRetention: 0.88,  // plate links surviving the agitation test
  lifeMinPlates: 6,
  lifeMinClosure: 0.7,
  lifeMinReading: 0.72     // the creature-safe atmosphere line
};
const WS_FLOOR = 470, WS_W = 900;

function freshTech() {
  return { level: 0, badges: {}, bank: {}, autoManage: null, autoMark: -1 };
}
function techOf(state) {
  if (!state) return null;
  if (!state.tech) state.tech = freshTech();
  return state.tech;
}
/* The one door to a line's tech state: the civ record once a
   civilization lives on the planet, the sentience state before. */
function techForPlanet(planetId) {
  const civ = civForHome(planetId);
  if (civ) { normalizeCiv(civ); return civ.tech; }
  const scene = sceneForPlanet(planetId);
  return scene && scene.sentience ? techOf(scene.sentience) : null;
}
function techScoreOf(tech) {
  if (!tech || !tech.bank) return 0;
  let s = 0;
  for (const id of Object.keys(tech.bank)) s += tech.bank[id].score || 0;
  return Math.round(s);
}
function techStepBanked(tech, stepId) { return !!(tech && tech.bank && tech.bank[stepId]); }
function techStepOpen(tech, stepId, civ) {
  const def = techStepDef(stepId);
  if (!def || !tech) return false;
  if (def.need.level) return tech.level >= def.need.level;
  if (def.need.stage) return !!civ && civ.stage >= def.need.stage;
  return false;
}
/* Production reads the Tech Score above the founding baseline,
   capped at a quarter again (v18). */
function techProductionFactor(civ) {
  if (!civ || !civ.tech) return 1;
  const excess = Math.max(0, techScoreOf(civ.tech) - (civ.techBaseline || 0));
  return 1 + Math.min(0.25, excess / 2000);
}
function techAutoEnabled(civ) {
  if (!civ || !civ.tech) return false;
  if (civ.tech.autoManage === true) return true;
  if (civ.tech.autoManage === false) return false;
  return !storyMode;   // Freeplay on, Story off, until the player rules per civ
}
function persistTech(planetId) {
  if (civForHome(planetId)) persistCivs();
  else persistMacroScene(planetId);
}
function techEvent(planetId, msg) {
  const civ = civForHome(planetId);
  const rec = findWorld(planetId);
  const who = civ ? civ.name : ("The species of " + (rec ? rec.name : "a young world"));
  drakeEvent(who + ": " + msg, true);
}
function awardTechBadge(planetId, id) {
  const tech = techForPlanet(planetId);
  if (!tech || tech.badges[id]) return false;
  tech.badges[id] = currentRev(planetId);
  const b = TECH_BADGES[id];
  if (b) techEvent(planetId, "Tech Badge earned: " + b.name + ".");
  persistTech(planetId);
  return true;
}
function advanceTechLevel(planetId, n) {
  const tech = techForPlanet(planetId);
  if (!tech || tech.level >= n) return false;
  tech.level = n;
  if (n === 1) awardTechBadge(planetId, "curious");
  techEvent(planetId, "Tech Level " + n + " reached: " + TECH_LEVEL_NAMES[n] + ".");
  persistTech(planetId);
  renderDrakePanel(); renderSentiencePanel();
  return true;
}

/* ---------- The Cov'Tech Bank ---------- */
function bankedComposition(materials) {
  const parts = [];
  for (const id of Object.keys(materials || {})) {
    const it = WORKSHOP_ITEMS[id];
    parts.push((it ? it.name : id) + " x" + materials[id]);
  }
  return parts.join(", ") || "nothing";
}
/* Banking never lowers a best: a worse re-test is recorded in
   the lineage and the best stands. First banking carries the
   questline's level grants and badges. */
function bankIntoTech(tech, planetId, stepId, result, opts) {
  const def = techStepDef(stepId);
  if (!def || !tech || !result) return null;
  opts = opts || {};
  const prev = tech.bank[stepId] || null;
  const rev = Math.max(0, currentRev(planetId) || 0);
  const entry = { version: (prev ? prev.version : 0) + 1, score: Math.round(result.score),
    durability: Math.round(result.durability || 0), materials: result.materials || {},
    builtRev: rev, manual: !!opts.manual };
  const lineage = prev ? prev.lineage.concat([entry]) : [entry];
  const isBest = !prev || entry.score > prev.score;
  const art = { stepId, name: def.name,
    score: isBest ? entry.score : prev.score,
    durability: isBest ? entry.durability : prev.durability,
    materials: isBest ? entry.materials : prev.materials,
    assembly: isBest ? (result.assembly || null) : prev.assembly,
    version: entry.version, lineage,
    builtRev: isBest ? rev : prev.builtRev,
    manual: isBest ? !!opts.manual : prev.manual,
    lastManualSettle: opts.manual ? (opts.settle || 0) : (prev ? prev.lastManualSettle : -1) };
  tech.bank[stepId] = art;
  if (!prev) {
    if (stepId === "wheel") {
      if (!tech.badges.engineering) tech.badges.engineering = rev;
      if (tech.level < 2) tech.level = 2;
    } else if (stepId === "engine" && tech.level < 3) tech.level = 3;
    else if (stepId === "power" && tech.level < 4) tech.level = 4;
  }
  techEvent(planetId, def.name + " banked in the Cov'Tech Bank (score " + art.score + ", version " + art.version + ").");
  persistTech(planetId);
  renderDrakePanel(); renderSentiencePanel();
  if (storyMode) updateStoryCard();
  return art;
}
function bankTechResult(planetId, stepId, result, opts) {
  const tech = techForPlanet(planetId);
  if (!tech) return null;
  return bankIntoTech(tech, planetId, stepId, result, opts);
}
/* Colonization's gate (v18): the missing build's name, or null. */
function colonyLaunchBlock(civ) {
  if (!civ || !civ.tech) return "Pressure Hull";
  if (!techStepBanked(civ.tech, "hull")) return "Pressure Hull";
  if (!techStepBanked(civ.tech, "life-support")) return "Life Support";
  return null;
}

/* ---------- Bench geometry and physics ---------- */
function wsLinks(parts) {
  const links = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const A = WORKSHOP_ITEMS[parts[i].item], B = WORKSHOP_ITEMS[parts[j].item];
    if (!A || !B) continue;
    const d = Math.hypot(parts[i].x - parts[j].x, parts[i].y - parts[j].y);
    if (d <= A.r + B.r + TECH_RULES.linkReach) links.push({ a: i, b: j, binder: !!(A.binder || B.binder) });
  }
  return links;
}
function wsAdjacency(n, links) {
  const adj = [];
  for (let i = 0; i < n; i++) adj.push([]);
  for (const l of links) { adj[l.a].push(l.b); adj[l.b].push(l.a); }
  return adj;
}
function wsComponents(parts, links) {
  const adj = wsAdjacency(parts.length, links);
  const seen = new Set(), comps = [];
  for (let i = 0; i < parts.length; i++) {
    if (seen.has(i)) continue;
    const comp = [], stack = [i];
    seen.add(i);
    while (stack.length) {
      const k = stack.pop(); comp.push(k);
      for (const m of adj[k]) if (!seen.has(m)) { seen.add(m); stack.push(m); }
    }
    comps.push(comp);
  }
  return comps;
}
function wsCentroid(parts, idxs) {
  let x = 0, y = 0;
  for (const i of idxs) { x += parts[i].x; y += parts[i].y; }
  return { x: x / idxs.length, y: y / idxs.length };
}
function assemblyMaterials(parts) {
  const m = {};
  for (const p of parts) m[p.item] = (m[p.item] || 0) + 1;
  return m;
}
function assemblyDurability(parts) {
  let w = 0, s = 0;
  for (const p of parts) {
    const it = WORKSHOP_ITEMS[p.item];
    if (!it) continue;
    w += it.mass; s += it.dur * it.mass;
  }
  return w > 0 ? Math.round(s / w) : 0;
}
/* The bench's small physics: gravity, a floor, and spring links.
   The same stepper runs the live bench and the evaluators'
   cloned test rigs, so what the player watches is what is
   judged. Deterministic: no randomness anywhere in it. */
function wsStepParts(parts, links, dt) {
  for (const p of parts) {
    const it = WORKSHOP_ITEMS[p.item];
    if (!it) continue;
    p.vy = (p.vy || 0) + 520 * dt;
    p.x += (p.vx || 0) * dt;
    p.y += p.vy * dt;
    if (p.y + it.r > WS_FLOOR) {
      p.y = WS_FLOOR - it.r;
      p.vy = 0;
      p.vx = (p.vx || 0) * Math.pow(0.8, dt * 3);
      if (Math.abs(p.vx) < 2) p.vx = 0;
    }
    if (p.x < it.r) { p.x = it.r; p.vx = Math.abs(p.vx || 0) * 0.4; }
    if (p.x > WS_W - it.r) { p.x = WS_W - it.r; p.vx = -Math.abs(p.vx || 0) * 0.4; }
    if (p.y < it.r) { p.y = it.r; p.vy = Math.abs(p.vy) * 0.3; }
  }
  for (let k = 0; k < 3; k++) for (const l of links) {
    const A = parts[l.a], B = parts[l.b];
    if (!A || !B) continue;
    const rest = WORKSHOP_ITEMS[A.item].r + WORKSHOP_ITEMS[B.item].r + 2;
    const dx = B.x - A.x, dy = B.y - A.y;
    const d = Math.hypot(dx, dy) || 0.001;
    const pull = (d - rest) / d * (l.binder ? 0.42 : 0.3);
    A.x += dx * pull; A.y += dy * pull;
    B.x -= dx * pull; B.y -= dy * pull;
  }
}
function wsLinkRetention(parts, links, before) {
  if (!links.length) return 0;
  let kept = 0;
  for (const l of links) {
    const rest = WORKSHOP_ITEMS[parts[l.a].item].r + WORKSHOP_ITEMS[parts[l.b].item].r + 2;
    const d = Math.hypot(parts[l.a].x - parts[l.b].x, parts[l.a].y - parts[l.b].y);
    if (d <= rest * 1.9) kept++;
  }
  return kept / links.length;
}
/* An enclosure read: plates of the given kinds, their angular
   coverage around their own centroid (closure), and what sits
   inside the ring. Shared by the Hull and Life Support judges. */
function enclosureOf(parts, plateIds) {
  const plates = [];
  parts.forEach((p, i) => { if (plateIds.includes(p.item)) plates.push(i); });
  if (plates.length < 3) return null;
  const c = wsCentroid(parts, plates);
  const angs = plates.map(i => Math.atan2(parts[i].y - c.y, parts[i].x - c.x)).sort((a, b) => a - b);
  let maxGap = 0;
  for (let k = 0; k < angs.length; k++) {
    const gap = (k === angs.length - 1) ? (angs[0] + Math.PI * 2 - angs[k]) : (angs[k + 1] - angs[k]);
    if (gap > maxGap) maxGap = gap;
  }
  const closure = Math.max(0, 1 - maxGap / (Math.PI * 2));
  let meanR = 0;
  for (const i of plates) meanR += Math.hypot(parts[i].x - c.x, parts[i].y - c.y);
  meanR /= plates.length;
  const inside = [];
  parts.forEach((p, i) => {
    if (plates.includes(i)) return;
    if (Math.hypot(p.x - c.x, p.y - c.y) < meanR * 0.8) inside.push(i);
  });
  return { plates, closure, cx: c.x, cy: c.y, meanR, inside };
}

/* ---------- The evaluators ----------
   Each judge takes a freeform assembly ({ parts: [{item, x, y}] })
   and returns a verdict. No ghost outlines: function is checked,
   never shape-matching against a template. */

/* The Wheel: one material around a hub, round enough, bound
   enough, and proven by a cloned roll across the bench. */
function evalWheelAssembly(asm) {
  const parts = (asm && asm.parts) || [];
  const fail = (reason, extra) => Object.assign({ pass: false, stepId: "wheel", score: 0, reason }, extra || {});
  if (parts.length < TECH_RULES.wheelMinParts)
    return fail("Too few parts: a wheel wants at least " + TECH_RULES.wheelMinParts + " pieces bound as one.");
  const links = wsLinks(parts);
  const comps = wsComponents(parts, links).sort((a, b) => b.length - a.length);
  const ring = comps[0];
  if (!ring || ring.length < TECH_RULES.wheelMinParts)
    return fail("The pieces do not hold together as one piece. Build closer, or bind with vine.");
  const solids = [...new Set(ring.map(i => parts[i].item))].filter(id => !WORKSHOP_ITEMS[id].binder);
  if (solids.length !== 1)
    return fail("A wheel is one material bound as one piece: this build mixes " + solids.length + " solid materials.");
  const mat = WORKSHOP_ITEMS[solids[0]];
  if (!mat.base) return fail(mat.name + " cannot be a wheel. Stone, wood, clay, and the strong metals can.");
  const c = wsCentroid(parts, ring);
  let hub = ring[0], hd = Infinity;
  for (const i of ring) { const d = Math.hypot(parts[i].x - c.x, parts[i].y - c.y); if (d < hd) { hd = d; hub = i; } }
  const rim = ring.filter(i => i !== hub);
  if (rim.length < 4) return fail("A hub and at least four rim pieces make a wheel.");
  const radii = rim.map(i => Math.hypot(parts[i].x - c.x, parts[i].y - c.y));
  const mean = radii.reduce((s, v) => s + v, 0) / radii.length;
  if (mean < 18) return fail("Too small to roll anywhere worth going.");
  const sd = Math.sqrt(radii.reduce((s, v) => s + (v - mean) * (v - mean), 0) / radii.length);
  const roundness = Math.max(0, 1 - sd / mean);
  const linkSet = new Set(links.map(l => Math.min(l.a, l.b) + ":" + Math.max(l.a, l.b)));
  const has = (a, b) => linkSet.has(Math.min(a, b) + ":" + Math.max(a, b));
  const sorted = rim.slice().sort((a, b) => Math.atan2(parts[a].y - c.y, parts[a].x - c.x) - Math.atan2(parts[b].y - c.y, parts[b].x - c.x));
  let adj = 0;
  for (let k = 0; k < sorted.length; k++) if (has(sorted[k], sorted[(k + 1) % sorted.length])) adj++;
  const hubLinks = rim.filter(i => has(hub, i)).length;
  const cohesion = (adj / sorted.length) * 0.7 + (hubLinks / rim.length) * 0.3;
  if (roundness < TECH_RULES.wheelMinRoundness)
    return fail("It would wobble, not roll: roundness " + roundness.toFixed(2) + " against the " + TECH_RULES.wheelMinRoundness + " line.", { roundness, cohesion });
  // The roll test: a clone of the whole bench, the assembly set
  // down on the floor at the left and pushed.
  const sim = parts.map(p => ({ item: p.item, x: p.x, y: p.y, vx: 0, vy: 0 }));
  const simLinks = wsLinks(sim);
  let lowest = 0;
  for (const i of ring) lowest = Math.max(lowest, sim[i].y + WORKSHOP_ITEMS[sim[i].item].r);
  const dy = (WS_FLOOR - 1) - lowest;
  let minX = Infinity;
  for (const i of ring) minX = Math.min(minX, sim[i].x);
  const dx = 130 - minX;
  for (const i of ring) { sim[i].x += dx; sim[i].y += dy; sim[i].vx = 120; }
  const startC = wsCentroid(sim, ring);
  for (let s = 0; s < 120; s++) wsStepParts(sim, simLinks, 1 / 30);
  const endC = wsCentroid(sim, ring);
  const distance = Math.max(0, endC.x - startC.x);
  const ringLinks = simLinks.filter(l => ring.includes(l.a) && ring.includes(l.b));
  const retention = wsLinkRetention(sim, ringLinks);
  if (distance < TECH_RULES.wheelRollDistance || retention < TECH_RULES.wheelMinRetention)
    return fail("It starts to roll and comes apart " + Math.round(distance) + " units in. Bind it tighter.", { roundness, cohesion, distance, retention });
  const quality = Math.max(0.5, Math.min(1.3, (roundness * 0.6 + cohesion * 0.4) * (0.85 + retention * 0.3)));
  const score = Math.round(mat.base * quality);
  return { pass: true, stepId: "wheel", score, durability: assemblyDurability(ring.map(i => parts[i])),
    materials: assemblyMaterials(parts), roundness, cohesion, distance, retention,
    reason: "It rolls " + Math.round(distance) + " units and holds its shape. " + mat.name + " banks " + score + "." };
}

/* The Engine: fuel burns, the jet falls off with distance, and
   fans (three or more blades on a hub) inside the reach spin.
   The score reads the spinning fans against the assumed best
   the fuel could do: two fans at maximum speed. */
function evalEngineAssembly(asm) {
  const parts = (asm && asm.parts) || [];
  const fail = (reason, extra) => Object.assign({ pass: false, stepId: "engine", score: 0, reason }, extra || {});
  const links = wsLinks(parts);
  const adj = wsAdjacency(parts.length, links);
  const fuels = [];
  parts.forEach((p, i) => { if (WORKSHOP_ITEMS[p.item] && WORKSHOP_ITEMS[p.item].power) fuels.push(i); });
  if (!fuels.length) return fail("Nothing here burns. Add a fuel; the test lights it.");
  const fans = [];
  for (let i = 0; i < parts.length; i++) {
    if (WORKSHOP_ITEMS[parts[i].item].power) continue;
    const blades = (adj[i] || []).filter(j => parts[j].item === "plank" || parts[j].item === "stick");
    if (blades.length < 3) continue;
    // A fan's blades surround their hub: seen from the hub they
    // spread around the circle, with no empty half. (A blade
    // linked to its neighbours fails this: its fellow blades
    // all stand on one side of it.)
    const angs = blades.map(j => Math.atan2(parts[j].y - parts[i].y, parts[j].x - parts[i].x)).sort((a, b) => a - b);
    let maxGap = 0;
    for (let k = 0; k < angs.length; k++) {
      const gap = (k === angs.length - 1) ? (angs[0] + Math.PI * 2 - angs[k]) : (angs[k + 1] - angs[k]);
      if (gap > maxGap) maxGap = gap;
    }
    if (maxGap < Math.PI) fans.push({ hub: i, blades: blades.length });
  }
  if (!fans.length) return fail("No fan: three or more blades bound to one hub are what fire can turn.");
  const spins = fans.map(fan => {
    let force = 0;
    for (const f of fuels) {
      const d = Math.hypot(parts[fan.hub].x - parts[f].x, parts[fan.hub].y - parts[f].y);
      force += WORKSHOP_ITEMS[parts[f].item].power * Math.max(0, 1 - d / TECH_RULES.engineRange);
    }
    return force * (0.7 + fan.blades * 0.1);
  });
  let spinning = 0, total = 0;
  for (const s of spins) if (s > 1) { spinning++; total += s; }
  if (!spinning) return fail("The jet dies before it reaches a fan. Fire falls off with distance: build closer.", { spins });
  const mean = total / spinning;
  const pct = Math.min(1, (spinning * mean) / (TECH_RULES.engineMaxSpin * 2));
  const score = Math.round(40 + 110 * pct);
  return { pass: true, stepId: "engine", score, spins, durability: assemblyDurability(parts),
    materials: assemblyMaterials(parts),
    reason: spinning + (spinning === 1 ? " fan spins" : " fans spin") + " at a mean speed of " + mean.toFixed(1) + ". The Engine banks " + score + "." };
}

/* Power: one step, two artifacts. The generator (a magnet bound
   near a coil: the test rig swings it through the coil and
   charge accumulates from the flux change) and the battery
   (cells bound into the same assembly, storing most of the
   charge up to their capacity, judged after generation stops). */
function evalPowerAssembly(asm) {
  const parts = (asm && asm.parts) || [];
  const fail = (reason, extra) => Object.assign({ pass: false, stepId: "power", score: 0, reason }, extra || {});
  const links = wsLinks(parts);
  const comps = wsComponents(parts, links);
  const compOf = new Map();
  comps.forEach((comp, ci) => comp.forEach(i => compOf.set(i, ci)));
  const coils = [], magnets = [], cells = [];
  parts.forEach((p, i) => {
    if (p.item === "coil") coils.push(i);
    else if (p.item === "magnet") magnets.push(i);
    else if (p.item === "cell") cells.push(i);
  });
  if (!coils.length || !magnets.length)
    return fail("A generator is a coil and a magnet in relative motion, bound into one assembly. This bench holds no such pair.");
  if (!cells.length)
    return fail("Generation is not storage. Add Battery Cells, bound into the same assembly, to hold the charge.");
  let charge = 0;
  for (const ci of coils) for (const mi of magnets) {
    if (compOf.get(ci) !== compOf.get(mi)) continue;   // unbound: the rig cannot swing it
    const d0 = Math.hypot(parts[mi].x - parts[ci].x, parts[mi].y - parts[ci].y);
    if (d0 > 170) continue;                            // too far apart to couple
    let prev = 1 / (1 + d0), local = 0;
    for (let s = 1; s <= 20; s++) {
      const u = Math.abs(1 - s / 10);                  // the magnet passes through the coil and back
      const flux = 1 / (1 + u * d0);
      local += Math.abs(flux - prev) * 30;
      prev = flux;
    }
    charge += local;
  }
  if (charge <= 0)
    return fail("The magnet never couples with the coil. Bind them together, close, and try again.");
  let capacity = 0;
  for (const ci of cells) if (coils.some(k => compOf.get(k) === compOf.get(ci))) capacity += WORKSHOP_ITEMS.cell.capacity;
  const stored = Math.min(charge * 0.85, capacity);
  if (stored < TECH_RULES.powerStoreThreshold)
    return fail("The charge fades to " + stored.toFixed(1) + " once the motion stops, under the " + TECH_RULES.powerStoreThreshold + " line. More cells, wired in, hold more.", { charge, stored });
  const score = Math.round(50 + stored * 1.2 + (coils.length + magnets.length) * 4);
  return { pass: true, stepId: "power", score, charge, stored, durability: assemblyDurability(parts),
    materials: assemblyMaterials(parts),
    reason: "The magnet sings in the coil: " + charge.toFixed(1) + " charge made, " + stored.toFixed(1) + " still held after the motion stops. Power banks " + score + "." };
}

/* The Pressure Hull: a sealed ring of plates, shaken on the
   test rig with a seeded hand (deterministic: the same build
   always earns the same verdict). */
function evalHullAssembly(asm) {
  const parts = (asm && asm.parts) || [];
  const fail = (reason, extra) => Object.assign({ pass: false, stepId: "hull", score: 0, reason }, extra || {});
  const enc = enclosureOf(parts, ["hull", "composite"]);
  if (!enc || enc.plates.length < TECH_RULES.hullMinPlates)
    return fail("A pressure hull is a ring of at least " + TECH_RULES.hullMinPlates + " hull plates. This bench holds no such ring.");
  if (enc.closure < TECH_RULES.hullMinClosure)
    return fail("The ring gapes: closure " + enc.closure.toFixed(2) + " against the " + TECH_RULES.hullMinClosure + " line. Close the gap, or seal it.", { closure: enc.closure });
  const sim = parts.map(p => ({ item: p.item, x: p.x, y: p.y, vx: 0, vy: 0 }));
  const simLinks = wsLinks(sim);
  const rng = drakeSeededRng("hull:" + parts.length + ":" + Math.round(enc.cx) + ":" + Math.round(enc.cy));
  for (let s = 0; s < 75; s++) {
    if (s % 15 === 0) for (const i of enc.plates) { sim[i].vx += (rng() - 0.5) * 160; sim[i].vy += (rng() - 0.5) * 120; }
    wsStepParts(sim, simLinks, 1 / 30);
  }
  const plateLinks = simLinks.filter(l => enc.plates.includes(l.a) && enc.plates.includes(l.b));
  const retention = wsLinkRetention(sim, plateLinks);
  if (retention < TECH_RULES.hullMinRetention)
    return fail("Under the shaking, the seams give: " + Math.round(retention * 100) + " percent of the ring holds, under the " + Math.round(TECH_RULES.hullMinRetention * 100) + " line. Sealant earns its keep here.", { closure: enc.closure, retention });
  const score = Math.round(50 + enc.closure * 40 + retention * 30);
  return { pass: true, stepId: "hull", score, closure: enc.closure, retention, durability: assemblyDurability(enc.plates.map(i => parts[i])),
    materials: assemblyMaterials(parts),
    reason: "Sealed and shaken, the ring holds: closure " + enc.closure.toFixed(2) + ", " + Math.round(retention * 100) + " percent of seams intact. The Pressure Hull banks " + score + "." };
}

/* Life Support ships as a scored checklist simulation (the
   honest simplification, stated in the panel copy): enclosure
   closure, green life inside, water inside, and the atmosphere
   reading they add up to after the timed test. */
function evalLifeSupportAssembly(asm) {
  const parts = (asm && asm.parts) || [];
  const fail = (reason, extra) => Object.assign({ pass: false, stepId: "life-support", score: 0, reason }, extra || {});
  const enc = enclosureOf(parts, ["hull", "composite"]);
  if (!enc || enc.plates.length < TECH_RULES.lifeMinPlates)
    return fail("Life support starts with an enclosure: at least " + TECH_RULES.lifeMinPlates + " hull plates in a ring.");
  const hasPlant = enc.inside.some(i => parts[i].item === "plant");
  const hasWater = enc.inside.some(i => parts[i].item === "tank");
  const reading = 0.45 * enc.closure + (hasPlant ? 0.3 : 0) + (hasWater ? 0.25 : 0);
  const checks = { closure: enc.closure, plant: hasPlant, water: hasWater, reading };
  if (enc.closure < TECH_RULES.lifeMinClosure)
    return fail("The enclosure leaks: closure " + enc.closure.toFixed(2) + " against the " + TECH_RULES.lifeMinClosure + " line.", checks);
  if (!hasPlant) return fail("Nothing green inside. A Plant Cutting turns breath back into air.", checks);
  if (!hasWater) return fail("No water inside. A Water Tank buffers everything living things do.", checks);
  if (reading < TECH_RULES.lifeMinReading)
    return fail("The air reads " + reading.toFixed(2) + ", under the creature-safe " + TECH_RULES.lifeMinReading + " line.", checks);
  const score = Math.round(30 + reading * 70);
  return { pass: true, stepId: "life-support", score, checks, durability: assemblyDurability(parts),
    materials: assemblyMaterials(parts),
    reason: "The timed test ends with the air at " + reading.toFixed(2) + ": creature-safe. Life Support banks " + score + "." };
}
function evalTechStep(stepId, asm) {
  if (stepId === "wheel") return evalWheelAssembly(asm);
  if (stepId === "engine") return evalEngineAssembly(asm);
  if (stepId === "power") return evalPowerAssembly(asm);
  if (stepId === "hull") return evalHullAssembly(asm);
  if (stepId === "life-support") return evalLifeSupportAssembly(asm);
  return { pass: false, stepId, score: 0, reason: "No such step." };
}

/* ---------- Competent hands: the auto builds ----------
   Fixed mid-tier assemblies, judged by the same evaluators as
   any player's work. Because the assemblies never change, an
   auto rebuild of an already-banked step reproduces its score
   exactly and never disturbs a best, manual or otherwise,
   unless a genuinely better competent build exists (a wooden
   wheel the player banked, say, against the stone one the civ
   would raise). */
function wsRing(itemId, n, R, cx, cy, jitter) {
  const parts = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    // The jittered ring is the auto wheel: sound, but placed by
    // eye rather than by measure, which is what keeps its score
    // competent rather than masterful.
    const jr = jitter ? ((k * 37) % 13) - 6 : 0;
    parts.push({ item: itemId, x: Math.round(cx + Math.cos(a) * (R + jr)), y: Math.round(cy + Math.sin(a) * (R + jr)) });
  }
  return parts;
}
function autoAssemble(stepId) {
  if (stepId === "wheel") {
    const parts = wsRing("stone", 8, 34, 450, 270, true);
    parts.push({ item: "stone", x: 450, y: 270 });
    return { parts };
  }
  if (stepId === "engine") {
    const parts = [{ item: "fuel", x: 300, y: 430 }];
    for (const hx of [390, 520]) {
      parts.push({ item: "stone", x: hx, y: 430 });
      parts.push({ item: "plank", x: hx, y: 412 }, { item: "plank", x: hx, y: 448 },
                  { item: "plank", x: hx - 18, y: 430 }, { item: "plank", x: hx + 18, y: 430 });
    }
    return { parts };
  }
  if (stepId === "power")
    return { parts: [{ item: "coil", x: 450, y: 300 }, { item: "magnet", x: 482, y: 300 }, { item: "cell", x: 418, y: 300 }] };
  if (stepId === "hull") {
    const parts = wsRing("hull", 10, 55, 450, 280, false);
    parts.push({ item: "sealant", x: 450 + 55, y: 280 - 17 }, { item: "sealant", x: 450 - 55, y: 280 + 17 });
    return { parts };
  }
  if (stepId === "life-support") {
    const parts = wsRing("hull", 8, 48, 450, 280, false);
    parts.push({ item: "plant", x: 435, y: 280 }, { item: "tank", x: 468, y: 280 });
    return { parts };
  }
  return { parts: [] };
}
function autoBankStep(target, stepId) {
  const asm = autoAssemble(stepId);
  const res = evalTechStep(stepId, asm);
  if (!res || !res.pass) return null;
  const payload = { score: res.score, durability: res.durability, materials: res.materials, assembly: asm };
  if (typeof target === "string") return bankTechResult(target, stepId, payload, { manual: false });
  if (target && target.tech) return bankIntoTech(target.tech, target.homePlanetId, stepId, payload, { manual: false });
  return null;
}
/* Once per settlement, a civ set to auto-manage works its own
   bank: the next unbanked step, or one honest upgrade. */
function autoManageTech(civ) {
  if (!civ || civ.extinct || !civ.tech) return null;
  if (!techAutoEnabled(civ)) return null;
  const tech = civ.tech;
  for (const step of TECH_STEPS) {
    if (!techStepBanked(tech, step.id) && techStepOpen(tech, step.id, civ)) {
      const art = autoBankStep(civ.homePlanetId, step.id);
      if (art) { tech.autoMark = civ.settleCount || 0; persistCivs(); }
      return art;
    }
  }
  let pick = null, pickGain = 0;
  for (const step of TECH_STEPS) {
    const art = tech.bank[step.id];
    if (!art) continue;
    const res = evalTechStep(step.id, autoAssemble(step.id));
    if (!res || !res.pass) continue;
    const gain = res.score - art.score;
    if (gain > pickGain) { pick = { stepId: step.id, res }; pickGain = gain; }
  }
  if (pick) {
    const art = bankTechResult(civ.homePlanetId, pick.stepId,
      { score: pick.res.score, durability: pick.res.durability, materials: pick.res.materials, assembly: autoAssemble(pick.stepId) },
      { manual: false });
    if (art) { tech.autoMark = civ.settleCount || 0; persistCivs(); }
    return art;
  }
  return null;
}

/* ---------- Panels ---------- */
function techLineHTML(planetId) {
  const tech = techForPlanet(planetId);
  if (!tech) return "";
  let h = "<div class='ms'><b>Tech Level " + tech.level + ": " + TECH_LEVEL_NAMES[tech.level] + "</b> - Tech Score " + techScoreOf(tech) + "</div>";
  const badgeNames = Object.keys(tech.badges).map(id => TECH_BADGES[id] ? TECH_BADGES[id].name : id);
  if (badgeNames.length) h += "<div class='ms'>Tech Badges: " + badgeNames.join(", ") + "</div>";
  const banked = TECH_STEPS.filter(s => techStepBanked(tech, s.id)).map(s => s.name + " (" + tech.bank[s.id].score + ")");
  h += "<div class='ms'>Cov'Tech Bank: " + (banked.length ? banked.join(" - ") : "empty") + "</div>";
  if (tech.level >= 1)
    h += "<div class='ms'><button type='button' class='feat-btn' data-workshop='" + planetId + "'>Open the Workshop</button></div>";
  else
    h += "<div class='ms'>The Workshop opens when the species turns Curious. A re-dawn after extinction starts a fresh line at Sticks & Stones with an empty bank: nothing is inherited from the dead.</div>";
  return h;
}

/* ---------- The Story's tech phase ---------- */
/* No checkpoint of its own: the objectives are witnessed here,
   completion is a marker inside the story record, and the
   marker rides into the Checkpoint 10 save when Drake's
   Equation closes, because saves carry the whole story. */
function evalTechGoal(dt) {
  if (!story || story.phase !== 9 || (story.tech && story.tech.complete)) return;
  const tech = techForPlanet("home");
  if (!tech) return;
  const T = story.tech;
  let changed = false;
  if (tech.level >= 1 && !T.curious) { T.curious = true; changed = true; }
  if (techStepBanked(tech, "wheel") && !T.wheel) { T.wheel = true; changed = true; }
  if (techStepBanked(tech, "engine") && !T.engine) { T.engine = true; changed = true; }
  if (techStepBanked(tech, "power") && !T.power) { T.power = true; changed = true; }
  if (T.curious && T.wheel && T.engine && T.power && !T.complete) {
    T.complete = true; changed = true;
    showToast("The Tech Phase is complete: power is banked, and Drake's Equation stands open.");
    drakeEvent("Power is banked on Home. The Tech Phase closes; the founding can follow.", true);
  }
  if (changed) { persistStory(); updateStoryCard(); }
}

/* ---------- The Workshop bench ---------- */
let wsSession = null;
function workshopToolbox(planetId) {
  const tech = techForPlanet(planetId);
  if (!tech) return [];
  const civ = civForHome(planetId);
  const stage = civ ? civ.stage : 0;
  return Object.keys(WORKSHOP_ITEMS).filter(id => {
    const t = WORKSHOP_ITEMS[id].tier;
    return t.level ? tech.level >= t.level : stage >= t.stage;
  });
}
function nextWorkshopStep(planetId) {
  const tech = techForPlanet(planetId);
  const civ = civForHome(planetId);
  for (const s of TECH_STEPS) if (!techStepBanked(tech, s.id) && techStepOpen(tech, s.id, civ)) return s.id;
  for (const s of TECH_STEPS) if (techStepBanked(tech, s.id) && techStepOpen(tech, s.id, civ)) return s.id;
  return "wheel";
}
function enterWorkshop(planetId) {
  const tech = techForPlanet(planetId);
  if (!tech || tech.level < 1) { showToast("The Workshop opens when the species turns Curious: one revolution survived."); return; }
  wsSession = { planetId, parts: [], selected: null, drag: -1, stepId: nextWorkshopStep(planetId),
    result: null, testT: 0, message: "Choose stock from the toolbox, click the bench to place it, drag pieces to arrange them. Pieces that touch, bind." };
  view = "workshop";
  const ov = document.getElementById("workshopOverlay");
  if (ov) ov.classList.add("open");
  renderWorkshopPanel();
}
function exitWorkshop() {
  view = "planetary";
  wsSession = null;
  const ov = document.getElementById("workshopOverlay");
  if (ov) ov.classList.remove("open");
  renderPlanetInfo();
}
function wsSnapshot() {
  if (!wsSession) return { parts: [] };
  return { parts: wsSession.parts.map(p => ({ item: p.item, x: Math.round(p.x), y: Math.round(p.y) })) };
}
function runWorkshopTest() {
  if (!wsSession) return null;
  const res = evalTechStep(wsSession.stepId, wsSnapshot());
  wsSession.result = res;
  wsSession.testT = 2.5;
  if (wsSession.stepId === "wheel" && res.pass) for (const p of wsSession.parts) p.vx = 95;
  if (wsSession.stepId === "engine") wsSession.testT = 2.5;
  wsSession.message = res.reason;
  renderWorkshopPanel();
  return res;
}
function bankWorkshopBuild() {
  if (!wsSession || !wsSession.result || !wsSession.result.pass || wsSession.result.stepId !== wsSession.stepId) return null;
  const civ = civForHome(wsSession.planetId);
  const art = bankTechResult(wsSession.planetId, wsSession.stepId,
    { score: wsSession.result.score, durability: wsSession.result.durability,
      materials: wsSession.result.materials, assembly: wsSnapshot() },
    { manual: true, settle: civ ? (civ.settleCount || 0) : 0 });
  if (art) {
    wsSession.message = art.name + " is in the Cov'Tech Bank at score " + art.score + " (version " + art.version + "). Pull it back any time to upgrade it.";
    wsSession.result = null;
    wsSession.stepId = nextWorkshopStep(wsSession.planetId);
  }
  renderWorkshopPanel();
  return art;
}
function loadBankedIntoWorkshop() {
  if (!wsSession) return;
  const tech = techForPlanet(wsSession.planetId);
  const art = tech && tech.bank[wsSession.stepId];
  if (!art || !art.assembly) { wsSession.message = "Nothing banked for this step yet."; renderWorkshopPanel(); return; }
  wsSession.parts = art.assembly.parts.map(p => ({ item: p.item, x: p.x, y: p.y, vx: 0, vy: 0 }));
  wsSession.result = null;
  wsSession.message = art.name + " version " + art.version + " is back on the bench. Upgrade it, test it, bank it: a worse test never lowers the banked best.";
  renderWorkshopPanel();
}
function stepWorkshop(dt) {
  if (!wsSession) return;
  if (wsSession.testT > 0) wsSession.testT = Math.max(0, wsSession.testT - dt);
  const links = wsLinks(wsSession.parts);
  const sub = Math.max(1, Math.min(4, Math.round(dt * 60)));
  for (let s = 0; s < sub; s++) wsStepParts(wsSession.parts, links, dt / sub);
}
function drawWorkshop() {
  ctx.fillStyle = "#10131c";
  ctx.fillRect(0, 0, W, H);
  if (!wsSession) return;
  // The bench: a heavy table line and its surface.
  ctx.fillStyle = "#2a2118";
  ctx.fillRect(0, WS_FLOOR, W, H - WS_FLOOR);
  ctx.fillStyle = "#4a3826";
  ctx.fillRect(0, WS_FLOOR, W, 5);
  ctx.fillStyle = "rgba(232,226,200,.25)";
  ctx.font = "12px system-ui";
  ctx.fillText("THE WORKBENCH", 14, WS_FLOOR + 26);
  const links = wsLinks(wsSession.parts);
  ctx.strokeStyle = "rgba(216,160,60,.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const l of links) {
    ctx.moveTo(wsSession.parts[l.a].x, wsSession.parts[l.a].y);
    ctx.lineTo(wsSession.parts[l.b].x, wsSession.parts[l.b].y);
  }
  ctx.stroke();
  for (const p of wsSession.parts) {
    const it = WORKSHOP_ITEMS[p.item];
    if (!it) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, it.r, 0, Math.PI * 2);
    ctx.fillStyle = it.color;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "rgba(10,10,14,.75)";
    ctx.font = "bold 10px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(it.name.split(" ").map(w => w[0]).join("").slice(0, 2), p.x, p.y + 3);
    ctx.textAlign = "left";
  }
  if (wsSession.testT > 0) {
    ctx.fillStyle = "rgba(232,200,90,.9)";
    ctx.font = "bold 15px system-ui";
    ctx.fillText("TESTING...", 14, 30);
  }
}
function workshopPointerDown(p) {
  if (!wsSession) return;
  // A piece under the hand drags; empty bench with stock chosen places.
  let best = -1, bd = Infinity;
  wsSession.parts.forEach((part, i) => {
    const d = Math.hypot(part.x - p.x, part.y - p.y);
    if (d <= WORKSHOP_ITEMS[part.item].r + 8 && d < bd) { bd = d; best = i; }
  });
  if (best >= 0) { wsSession.drag = best; return; }
  if (wsSession.selected) {
    const it = WORKSHOP_ITEMS[wsSession.selected];
    wsSession.parts.push({ item: wsSession.selected, x: Math.min(Math.max(p.x, it.r), WS_W - it.r),
      y: Math.min(Math.max(p.y, it.r), WS_FLOOR - it.r), vx: 0, vy: 0 });
    wsSession.result = null;
  }
}
function workshopPointerMove(p) {
  if (!wsSession || wsSession.drag < 0) return;
  const part = wsSession.parts[wsSession.drag];
  if (!part) return;
  const it = WORKSHOP_ITEMS[part.item];
  part.x = Math.min(Math.max(p.x, it.r), WS_W - it.r);
  part.y = Math.min(Math.max(p.y, it.r), WS_FLOOR - it.r);
  part.vx = 0; part.vy = 0;
}
function workshopPointerUp() { if (wsSession) wsSession.drag = -1; }
function renderWorkshopPanel() {
  const ov = document.getElementById("workshopOverlay");
  if (!ov || !wsSession) return;
  const tech = techForPlanet(wsSession.planetId);
  const civ = civForHome(wsSession.planetId);
  const rec = findWorld(wsSession.planetId);
  const title = document.getElementById("wsTitle");
  if (title) title.textContent = "The Workshop - " + (rec ? rec.name : "Home");
  const info = document.getElementById("wsInfo");
  if (info && tech) info.innerHTML =
    "Tech Level " + tech.level + ": " + TECH_LEVEL_NAMES[tech.level] + " - Tech Score " + techScoreOf(tech) +
    "<br>Cov'Tech Bank: " + (TECH_STEPS.filter(s => techStepBanked(tech, s.id)).map(s => s.name + " (" + tech.bank[s.id].score + ")").join(" - ") || "empty") +
    "<br>Life Support is judged as a scored checklist: enclosure, green life, water, and the air they make. Everything else is judged by simulation on this bench.";
  const sel = document.getElementById("wsStep");
  if (sel) {
    const cur = wsSession.stepId;
    sel.innerHTML = "";
    for (const s of TECH_STEPS) {
      const open = techStepOpen(tech, s.id, civ);
      const banked = techStepBanked(tech, s.id);
      if (!open && !banked) continue;
      const o = document.createElement("option");
      o.value = s.id;
      o.textContent = s.name + (banked ? " (banked " + tech.bank[s.id].score + ")" : "");
      sel.appendChild(o);
    }
    sel.value = cur;
    const def = techStepDef(wsSession.stepId);
    const blurb = document.getElementById("wsBlurb");
    if (blurb && def) blurb.textContent = def.blurb;
  }
  const grid = document.getElementById("wsToolbox");
  if (grid) {
    grid.innerHTML = "";
    for (const id of workshopToolbox(wsSession.planetId)) {
      const it = WORKSHOP_ITEMS[id];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ws-item" + (wsSession.selected === id ? " sel" : "");
      b.textContent = it.name;
      b.addEventListener("click", () => { wsSession.selected = wsSession.selected === id ? null : id; renderWorkshopPanel(); });
      grid.appendChild(b);
    }
  }
  const msg = document.getElementById("wsMsg");
  if (msg) msg.textContent = wsSession.message || "";
  const bankBtn = document.getElementById("wsBank");
  if (bankBtn) bankBtn.disabled = !(wsSession.result && wsSession.result.pass && wsSession.result.stepId === wsSession.stepId);
}
/* Workshop wiring: the planet-info button, the overlay's own
   controls, and delegated clicks from the panels. */
wireFeatureButton("workshopBtn", () => enterWorkshop(selectedPlanetId));
wireFeatureButton("wsExit", () => exitWorkshop());
wireFeatureButton("wsTest", () => runWorkshopTest());
wireFeatureButton("wsBank", () => bankWorkshopBuild());
wireFeatureButton("wsLoad", () => loadBankedIntoWorkshop());
wireFeatureButton("wsClear", () => {
  if (!wsSession) return;
  wsSession.parts = []; wsSession.result = null;
  wsSession.message = "The bench is swept clean.";
  renderWorkshopPanel();
});
(function () {
  const sel = document.getElementById("wsStep");
  if (sel) sel.addEventListener("change", () => {
    if (!wsSession) return;
    wsSession.stepId = sel.value;
    wsSession.result = null;
    wsSession.message = "Building for: " + (techStepDef(sel.value) || {}).name + ".";
    renderWorkshopPanel();
  });
})();
document.addEventListener("click", e => {
  const w = e.target && e.target.closest ? e.target.closest("[data-workshop]") : null;
  if (w) { enterWorkshop(w.getAttribute("data-workshop")); return; }
  const a = e.target && e.target.closest ? e.target.closest("[data-autotech]") : null;
  if (a) {
    const civ = getCivs().find(c => c.id === a.getAttribute("data-autotech"));
    if (civ && civ.tech) {
      civ.tech.autoManage = !techAutoEnabled(civ);
      persistCivs();
      showToast("Auto-manage Tech Bank is " + (civ.tech.autoManage ? "on" : "off") + " for " + civ.name + ".");
      renderDrakePanel();
    }
  }
});

/* ---------- The Dyson Accord, Chaos & Order, and the
   Rogue Lifecycle (v19) ----------
   Three systems that grow out of the Drake endgame's own
   machinery, and one visual pass.

   THE ENERGY LADDER. A civilization that ends revolution
   after revolution in energy surplus climbs a technology
   ladder, Biomass to Dyson Sphere, each tier gated by the
   surplus held and the Drake stage stood at, and each tier
   raising every generation source by an eighth. The top of
   the ladder is not a private prize: from Orbital Swarm the
   Dyson project exists, and it is SYSTEM-WIDE. Construction
   advances only while every living civilization cooperates:
   trade routes flowing, no war fleet in flight, no rogue
   holdout unaccounted for. Cooperating civilizations at
   Fusion or better contribute production and stored energy
   at each of their settlements, and the sphere's shares are
   reweighed by diplomacy at every cooperative settlement:
   trade strength and compliance carry the weight, Guide
   civilizations give ground readily, Govern slowly. When
   war breaks the Accord, the built sphere is CONTESTED:
   construction halts, shares freeze, and civilizations may
   fight swarm wars over segments, moving share by the same
   arithmetic as conquest. While contested, the sphere beams
   compensation only to share-holders' worlds; every other
   planet's effective sol falls with the built percentage,
   and its climates and economy feel the cold through the
   ordinary energy ledger. Two consecutive cooperative
   settlements restore the Accord, reweigh the shares, and
   resume the beaming. A civilization whose share stands
   alone holds a monopoly in everything but name: only its
   worlds are compensated.

   CHAOS & ORDER. The first time a civilization enters
   Diplomacy & Conflict, its first rogue world, first
   contact, or first war, it PERMANENTLY chooses Govern or
   Guide, and the choice is read off its own record at that
   moment: wars, security posture, and the war dead weigh
   toward Govern; trade, diplomacy, and a content people
   weigh toward Guide. Govern generates a quarter more
   energy and strikes a third harder, its governor drafts
   deep, but its compliance is capped and taxed, and its
   fortitude swings wildly settlement to settlement. Guide
   trades a fifth richer, rests its compliance upward, and
   stands on a stronger, steadier fortitude, but its
   governor will not draft past fifteen percent and its
   generation runs lean. The secession law is binding and
   asymmetric: fortitude feeds a planet's rogue chance ONLY
   under Govern; under Guide it has no say at all. A status
   changes through exactly two doors: losing a war flips it,
   and a civilization whose fortitude has fallen below
   thirty carries a one-in-four chance each settlement of
   reforming into the other way. There is no third door,
   and no player control anywhere in it.

   THE ROGUE LIFECYCLE. A seceded world is a BREAKAWAY, not
   a civilization: its parent may talk it home (the old
   rejoin road) or recapture it by force at a discount,
   while the window stands open. A breakaway whose economy
   steadies, compliance and fortitude above the line and
   its people not dwindling, across two consecutive
   revolutions CLAIMS SOVEREIGNTY: a full civilization with
   its own seeded name, banner, and design language, its
   own fresh Chaos & Order choice, and the recapture window
   closed forever. Or it may judge another civilization a
   better home and JOIN it whole, which closes the window
   the same way. A breakaway that does none of this decays,
   six percent of its people a revolution, until it can go
   quiet: an empty planet, a ruins marker, and a world the
   next ship may claim again. */
const ENERGY_TIERS = [
  { name: "Biomass", minStage: 1, surplus: 1 },
  { name: "Solar Fields", minStage: 2, surplus: 2 },
  { name: "Deep Geothermal", minStage: 2, surplus: 3 },
  { name: "Fusion", minStage: 3, surplus: 3 },
  { name: "Orbital Swarm", minStage: 4, surplus: 4 },
  { name: "Dyson Swarm", minStage: 4, surplus: 4, dyson: true },
  { name: "Dyson Sphere", minStage: 5, surplus: 5, sphere: true }
];
const DYSON_RULES = {
  tierGenStep: 0.12,        // generation gained per ladder tier, as a fraction
  contributionTier: 4,      // Fusion or better contributes to the sphere
  contributionEnergy: 25,   // stored energy offered per contributing settlement
  baseGain: 3,              // sphere progress per contributing settlement
  restoreRevs: 2,           // cooperative settlements that restore a contested Accord
  dimMax: 0.8,              // an uncompensated world loses up to this share of its sol
  swarmWarChance: 0.5,      // a Govern civilization's settlement roll to contest the sphere
  swarmWarTake: 10          // base share points a swarm war moves, before the roll's part
};
const ORDER_RULES = {
  governGen: 1.25, governSec: 1.3, governDraftCap: 60,
  governCompCap: 85, governCompDrift: -2, governSwing: 8,
  guideGen: 0.85, guideSec: 0.85, guideDraftCap: 15,
  guideTrade: 1.2, guideCompRest: 2, guideFortBonus: 5, guideSwing: 2,
  rogueFortLine: 45, rogueFortWeight: 0.006,
  reformFortMean: 30, reformChance: 0.25
};
const BREAKAWAY_RULES = {
  stableCompliance: 55, stableFortitude: 50, stableRevs: 2,
  decayRate: 0.06, quietPop: 25,
  recaptureDefMult: 0.6,
  joinThreshold: 55, joinCompatBonus: 15, joinProtectionCap: 15
};
const DYSON_KEY = "hwgame_dyson_v1";
function freshDyson() {
  return { active: false, progress: 0, complete: false, contested: false, quietRevs: 0, shares: {}, lastCoop: null };
}
let dyson = freshDyson();
function persistDysonState() { try { localStorage.setItem(DYSON_KEY, JSON.stringify(dyson)); } catch (e) {} }
function restoreDysonState() {
  try {
    const d = JSON.parse(localStorage.getItem(DYSON_KEY) || "null");
    if (d && typeof d === "object") dyson = Object.assign(freshDyson(), d,
      { shares: (d.shares && typeof d.shares === "object") ? d.shares : {} });
  } catch (e) {}
}
restoreDysonState();
function resetDysonState() {
  dyson = freshDyson();
  try { localStorage.removeItem(DYSON_KEY); } catch (e) {}
}

/* ----- The energy ladder ----- */
function energyTierName(civ) {
  const t = civ ? (civ.energyTier || 0) : 0;
  return t > 0 && t <= ENERGY_TIERS.length ? ENERGY_TIERS[t - 1].name : "None";
}
/* One multiplier for every generation source: the ladder
   climbs by eighths, and the Chaos & Order choice leans on
   the whole ladder at once. Pre-ladder and unchosen, the
   multiplier is exactly one, and the v16 ledger is untouched. */
function energyGenMult(civ) {
  if (!civ) return 1;
  return (1 + DYSON_RULES.tierGenStep * (civ.energyTier || 0)) * orderGenMult(civ);
}
function checkEnergyTier(civ) {
  if (!civ || civ.extinct) return null;
  // The Dyson gates read the project as it stood when this
  // settlement's grants began: raising the Orbital Swarm
  // starts the Accord, but the Dyson Swarm tier above it is
  // earned under a project that already exists, never in the
  // same breath that creates it.
  const dysonWasActive = dyson.active, dysonWasComplete = dyson.complete;
  let granted = null;
  while ((civ.energyTier || 0) < ENERGY_TIERS.length) {
    const next = ENERGY_TIERS[civ.energyTier || 0];
    if (civ.stage < next.minStage) break;
    if ((civ.surplusRevs || 0) < next.surplus) break;
    if (next.dyson && !dysonWasActive) break;
    if (next.sphere && !dysonWasComplete) break;
    civ.energyTier = (civ.energyTier || 0) + 1;
    granted = next;
    drakeEvent(civ.name + " masters a new energy technology: " + next.name + " (tier " + civ.energyTier + " of " + ENERGY_TIERS.length + "). Its generation climbs.", true);
    if (next.name === "Orbital Swarm" && !dyson.active) {
      dyson.active = true;
      drakeEvent("The Dyson Accord begins: " + civ.name + " has raised an orbital swarm, and the sphere is now a project every civilization in the system must build together, or not at all.", true);
      persistDysonState();
    }
    persistCivs();
  }
  return granted;
}

/* ----- Chaos & Order ----- */
function orderGenMult(civ) {
  if (!civ || !civ.order) return 1;
  return civ.order === "govern" ? ORDER_RULES.governGen : ORDER_RULES.guideGen;
}
function orderSecMult(civ) {
  if (!civ || !civ.order) return 1;
  return civ.order === "govern" ? ORDER_RULES.governSec : ORDER_RULES.guideSec;
}
function orderTradeMult(civ) {
  if (!civ || !civ.order) return 1;
  return civ.order === "guide" ? ORDER_RULES.guideTrade : 1;
}
/* The fortitude adjustment a settlement applies, as a pure
   function of the choice and the roll: Govern swings up to
   eight points either way; Guide adds its flat five with a
   tremor of at most two. */
function orderFortitudeAdjust(civ, roll) {
  if (!civ || !civ.order) return 0;
  const r = roll === undefined ? drakeRng() : roll;
  if (civ.order === "govern") return Math.round((r * 2 - 1) * ORDER_RULES.governSwing);
  return ORDER_RULES.guideFortBonus + Math.round((r * 2 - 1) * ORDER_RULES.guideSwing);
}
/* Pure: the choice a record makes. War history, security
   posture, and the war dead weigh toward Govern; trade,
   diplomacy, and a content people weigh toward Guide. Ties
   and quiet records fall to Guide: a civilization that has
   not earned its hardness is assumed gentle. */
function deriveOrder(civ) {
  if (!civ) return { order: "guide", reason: "a quiet record", warScore: 0, tradeScore: 0 };
  let war = 0; const warWhy = [];
  if ((civ.warsWon || 0) > 0) { war += civ.warsWon * 2; warWhy.push("wars it has won"); }
  if ((civ.warsLost || 0) > 0) { war += civ.warsLost * 1.5; warWhy.push("wars it has survived"); }
  if ((civ.securityPct || 0) >= 25) { war += 2; warWhy.push("a heavy security draft"); }
  else if ((civ.securityPct || 0) >= 15) { war += 1; warWhy.push("a standing security draft"); }
  if ((civ.warTier || 0) > 0) { war += civ.warTier; warWhy.push("weapons of war"); }
  const cas = Math.min(3, Math.floor((civ.warCasualties || 0) / 400));
  if (cas > 0) { war += cas; warWhy.push("its war dead"); }
  let trade = 0; const tradeWhy = [];
  const ti = Math.min(4, Math.floor((civ.tradeIncome || 0) / 50));
  if (ti > 0) { trade += ti; tradeWhy.push("a rich trade web"); }
  if ((civ.diplomacyWins || 0) > 0) { trade += civ.diplomacyWins * 2; tradeWhy.push("diplomacy that worked"); }
  if ((civ.compliance || 0) >= 65) { trade += 2; tradeWhy.push("a compliant, content people"); }
  else if ((civ.compliance || 0) >= 55) { trade += 1; tradeWhy.push("a steady people"); }
  if (civ.traits && civ.traits.includes("Brokers")) { trade += 1; tradeWhy.push("born brokers"); }
  if (war > trade) return { order: "govern", reason: "a record of " + (warWhy.slice(0, 2).join(" and ") || "hard years"), warScore: war, tradeScore: trade };
  return { order: "guide", reason: "a record of " + (tradeWhy.slice(0, 2).join(" and ") || "quiet years"), warScore: war, tradeScore: trade };
}
/* The choosing itself. It fires once, at the first Diplomacy
   & Conflict event, and never again: the record is read, the
   way is named, and the event line carries it. A breakaway
   does not choose here: its choice waits for sovereignty. */
function activateOrder(civ, trigger) {
  if (!civ || civ.extinct || civ.order) return null;
  if (civ.breakaway && !civ.sovereign) return null;
  const d = deriveOrder(civ);
  civ.order = d.order;
  civ.orderReason = d.reason;
  civ.orderTrigger = trigger || "";
  drakeEvent(civ.name + " enters Diplomacy & Conflict and chooses its way, permanently: " +
    (d.order === "govern" ? "GOVERN" : "GUIDE") + ", from " + d.reason + ".", true);
  persistCivs();
  return d.order;
}
/* The only other way a status ever changes, and it is never
   chosen: a lost war, or a people's despair. */
function flipOrder(civ, why) {
  if (!civ || !civ.order || civ.extinct) return null;
  const from = civ.order;
  civ.order = from === "govern" ? "guide" : "govern";
  civ.orderReason = why === "war"
    ? "a war lost, and a people who learned the other way the hard way"
    : "fortitude failed across its worlds, and the old way was abandoned in despair";
  drakeEvent(civ.name + " abandons " + (from === "govern" ? "Govern" : "Guide") + " for " +
    (civ.order === "govern" ? "Govern" : "Guide") + ": " + civ.orderReason + ".", true);
  persistCivs();
  return civ.order;
}
/* Fortitude is kept per civilization and stands as the value
   on every world it holds, so the mean across its planets is
   that value, read plainly. */
function meanPlanetFortitude(civ) { return civ ? (civ.fortitude || 0) : 0; }
function checkOrderReform(civ, roll) {
  if (!civ || civ.extinct || !civ.order) return false;
  if (meanPlanetFortitude(civ) >= ORDER_RULES.reformFortMean) return false;
  const r = roll === undefined ? drakeRng() : roll;
  if (r >= ORDER_RULES.reformChance) return false;
  return flipOrder(civ, "reform") !== null;
}
/* The war record, kept by every armed resolution: wins,
   losses, and the dead counted from each side's own losses,
   then the Diplomacy & Conflict bookkeeping, activation for
   the unchosen and the flip for a loser who already held a
   way, and the breaking of the Accord over a built sphere. */
function noteWar(attacker, defender, attackerWon, atkCas, defCas) {
  if (attacker) {
    if (attackerWon) attacker.warsWon = (attacker.warsWon || 0) + 1;
    else attacker.warsLost = (attacker.warsLost || 0) + 1;
    attacker.warCasualties = (attacker.warCasualties || 0) + (atkCas || 0);
  }
  if (defender) {
    if (attackerWon) defender.warsLost = (defender.warsLost || 0) + 1;
    else defender.warsWon = (defender.warsWon || 0) + 1;
    defender.warCasualties = (defender.warCasualties || 0) + (defCas || 0);
  }
  const atkHad = !!(attacker && attacker.order), defHad = !!(defender && defender.order);
  if (attacker) activateOrder(attacker, "war");
  if (defender) activateOrder(defender, "war");
  const loser = attackerWon ? defender : attacker;
  const loserHad = attackerWon ? defHad : atkHad;
  if (loser && loserHad && !loser.extinct) flipOrder(loser, "war");
  if (dyson.active && dyson.progress > 0 && !dyson.contested) {
    dyson.contested = true; dyson.quietRevs = 0;
    drakeEvent("War breaks the Dyson Accord: the sphere's beaming falters, and what was built together stands contested.", true);
    persistDysonState();
  }
}

/* ----- The Battle Spectacle (v21) ----- */
/* Conquests and swarm wars used to resolve the instant the
   strength math landed. Now, when the presentation is armed
   (the live page; tests arm it explicitly), the resolution
   STAGES as a visible fleet battle in Planetary view and the
   math lands when the battle does. Outcome integrity is the
   contract: the battle's result equals resolveConquest /
   resolveSwarmWar on the roll drawn at staging, unless the
   player's levers change it through the documented opts.
   The visuals distribute the outcome across the fight; they
   never contradict it. Damage the visuals show is real in
   one place that matters: surviving designs carry wear home
   on their persisted design state, and new hulls of a worn
   class launch thinner (makeShip reads design.wear).
   Rogue raids are continuous pressure, not a resolution
   moment, so they stage no battle of their own; a raid's
   world changes hands only through a conquest, and that
   conquest stages here like any other. */
const BATTLE_RULES = {
  duration: 24,        // battle-seconds, warp-in to resolution
  timeScale: 0.5,      // the battle clock runs at half speed: presentation slows so the fight can be watched and the levers reached
  maxShipsPerSide: 9,  // display cap; overflow folds into reinforced squadrons (hull strength scales, the count does not)
  pressMult: 1.3,      // Press: the backed side's strength is multiplied by this at resolution
  pressCasMult: 1.5,   // Press: BOTH sides' casualty counts are multiplied by this (it deals and takes more)
  withdrawLossMult: 0.4, // Withdraw: the conceding side's casualty count is multiplied by this (the fleet is saved)
  debrisLife: 90,      // seconds a debris field lingers in orbit after a battle
  loserDps: 0.028,     // fraction of the projected loser's fleet hull lost per battle-second in the exchange
  winnerDps: 0.010,    // the same, for the projected winner: winning a battle still costs hull
  batteryDps: 0.006,   // extra fraction per battle-second ground batteries deal to the attacker, scaled by built infrastructure
  shieldFrac: 0.35,    // a stage 3+ world raises a shield worth this fraction of its defending fleet's hull
  laserPeriod: 2.2,    // battle-seconds between defensive laser shots
  laserChunk: 0.10     // fraction of the target hull one laser shot takes
};
let battle = null;               // the one staged battle, or null
let battleSeq = 0;
let spaceDebris = [];            // {planetId, ox, oy, life, seed}: wreckage that outlives its battle
let battlePresentation = (typeof location !== "undefined" && /^https?:$/.test(location.protocol || ""));
function setBattlePresentation(v) { battlePresentation = !!v; }
function activeBattle() { return battle; }
/* A design to draw and fight with: the civ's real class
   design when it has one, a plain display fallback when it
   does not (never written back into the civ's designs). */
function battleDesignFor(civ, cls) {
  const d = civ && civ.designs && civ.designs.classes ? civ.designs.classes[cls] : null;
  if (d) return { design: d, real: true };
  return { design: { cls, name: cls, durability: 40, speed: 1, stage: 1 }, real: false };
}
/* Formation slots in facing space (the fleet faces +x; the
   defender's fleet is mirrored at placement). Doctrine
   shapes the array: Govern wedges and presses, Guide holds
   a deep screen, the unchosen fly a plain line. */
function formationSlot(civ, cls, idx) {
  const order = civ ? civ.order : null;
  if (cls === "warship") {
    if (order === "govern") return [{ x: 30, y: 0 }, { x: 15, y: -15 }, { x: 15, y: 15 }, { x: 2, y: -28 }, { x: 2, y: 28 }][idx % 5];
    if (order === "guide") return [{ x: 6, y: -36 }, { x: 11, y: -18 }, { x: 13, y: 0 }, { x: 11, y: 18 }, { x: 6, y: 36 }][idx % 5];
    return { x: 14, y: (idx - 2) * 11 };
  }
  if (cls === "scout") {
    if (order === "govern") return idx % 2 ? { x: 42, y: 32 } : { x: 42, y: -32 };
    if (order === "guide") return idx % 2 ? { x: 22, y: 46 } : { x: 22, y: -46 };
    return idx % 2 ? { x: 26, y: 28 } : { x: 26, y: -28 };
  }
  // The protected core: haulers and colony ships.
  if (order === "guide") return idx % 2 ? { x: -34, y: 9 } : { x: -34, y: -7 };
  if (order === "govern") return idx % 2 ? { x: -20, y: 11 } : { x: -20, y: -9 };
  return idx % 2 ? { x: -16, y: 9 } : { x: -16, y: -7 };
}
/* One side's displayed fleet: warships by war tier in the
   vanguard, two scouts on the screen, a hauler and a colony
   ship in the core, capped with squadron aggregation. */
function battleFleetFor(civ, side) {
  const ships = [];
  if (!civ) return ships;
  const plan = [];
  const war = Math.max(2, Math.min(5, 1 + (civ.warTier || 0)));
  for (let i = 0; i < war; i++) plan.push("warship");
  plan.push("scout", "scout", "hauler", "colony");
  let mult = 1, list = plan;
  if (plan.length > BATTLE_RULES.maxShipsPerSide) {
    mult = plan.length / BATTLE_RULES.maxShipsPerSide;
    list = plan.slice(0, BATTLE_RULES.maxShipsPerSide);
  }
  const facing = side === "attacker" ? 1 : -1;
  const anchorX = side === "attacker" ? -104 : 40;
  const counts = {};
  for (const cls of list) {
    const idx = counts[cls] || 0; counts[cls] = idx + 1;
    const got = battleDesignFor(civ, cls);
    const d = got.design;
    const worn = Math.max(5, Math.round((d.durability || 40) * (1 - (d.wear || 0))));
    const hp = Math.max(5, Math.round(worn * mult));
    const slot = formationSlot(civ, cls, idx);
    ships.push({ side, cls, real: got.real, hp, hpMax: hp, alive: true, vent: 0,
      slotX: anchorX + facing * slot.x, slotY: slot.y,
      ox: anchorX + facing * (slot.x - 170), oy: slot.y * 1.6, wob: (idx * 1.7 + slot.y) % 6.28 });
  }
  return ships;
}
function battleCaption(key, msg) {
  if (!battle || battle.captions[key]) return;
  battle.captions[key] = 1;
  showToast(msg);
}
/* Stage a battle. Returns the battle, or null when one is
   already running or the attacker cannot fight. The roll is
   drawn here, once, and the resolution at the end spends
   exactly that roll: staging changes nothing about the math. */
function beginBattle(kind, attacker, planetId, defender, roll) {
  if (battle || !attacker || attacker.extinct) return null;
  const r = roll === undefined ? drakeRng() : roll;
  let baseAtk = 0, baseDef = 0;
  if (kind === "swarm") {
    if (!defender) return null;
    const SS = swarmStrengths(attacker, defender, r);
    baseAtk = SS.atk; baseDef = SS.def;
  } else {
    const S = conquestStrengths(attacker, planetId, r);
    baseAtk = S.atk; baseDef = S.def;
    if (!defender) defender = S.defender;
  }
  battle = { id: ++battleSeq, kind, planetId, attackerId: attacker.id,
    defenderId: defender ? defender.id : null, roll: r, t: 0, phase: "approach",
    influence: "watch", backedSide: null, pressed: null, withdrawn: null,
    resolved: false, result: null, baseAtk, baseDef,
    atkFleet: battleFleetFor(attacker, "attacker"),
    defFleet: defender ? battleFleetFor(defender, "defender") : [],
    shieldHp: 0, shieldMax: 0, laserTimer: 0, laserFired: false, batteryOn: false,
    fx: [], captions: {}, rng: drakeSeededRng("battlefx:" + battleSeq + ":" + attacker.id) };
  const planet = findWorld(planetId);
  // A developed world (its civilization at Drake stage 3 or
  // beyond) fights behind a shield; a young one has none.
  if (defender && planet && (defender.stage || 1) >= 3) {
    const tot = battle.defFleet.reduce((a, s) => a + s.hpMax, 0);
    battle.shieldMax = Math.round(tot * BATTLE_RULES.shieldFrac);
    battle.shieldHp = battle.shieldMax;
  }
  if (defender) {
    const infra = (defender.infra && defender.infra[planetId]) || {};
    battle.batteryOn = infraUsed(infra) > 0;
  }
  // The camera focuses the contested world ONCE, at staging;
  // the player's pan and zoom own it from then on.
  if (view === "planetary" && planet) {
    const pos = planetOrbitPos(planet, W, H, false);
    if (pos && isFinite(pos.x) && isFinite(pos.y)) { const cam = camOf("planetary"); cam.fx = pos.x; cam.fy = pos.y; }
  }
  battleCaption("start", "Battle over " + worldName(planetId) + ": " + attacker.name +
    (defender ? " moves on " + defender.name + "." : " moves on an undefended world."));
  renderBattlePanel();
  return battle;
}
/* The staging gate the resolution call sites use: a battle
   stages only when the presentation is armed and no battle
   is already running; otherwise the caller resolves at once,
   exactly as it always has. */
function stageBattleFor(kind, attacker, planetId, defender, roll) {
  if (!battlePresentation || battle) return null;
  return beginBattle(kind, attacker, planetId, defender, roll);
}
/* Who a fleet shoots at, per its doctrine and its Tech
   Score: Govern breaks the screen and then hunts the core;
   Guide and the unchosen focus the weakest hull. A high Tech
   Score concentrates the fire on one hull at a time; a low
   one splits it across two. */
function battleTargets(fleet, civ) {
  const aliveShips = fleet.filter(s => s.alive);
  if (!aliveShips.length) return [];
  const excess = civ ? Math.max(0, techScoreOf(civ.tech) - (civ.techBaseline || 0)) : 0;
  const n = excess >= 25 ? 1 : 2;
  let pool;
  if (civ && civ.order === "govern") {
    const screen = aliveShips.filter(s => s.cls === "warship");
    pool = (screen.length ? screen : aliveShips).slice().sort((a, b2) => a.hp - b2.hp);
  } else {
    pool = aliveShips.slice().sort((a, b2) => a.hp - b2.hp);
  }
  return pool.slice(0, n);
}
function battleKillShip(b, s) {
  s.alive = false; s.hp = 0;
  b.fx.push({ kind: "burst", x: s.ox, y: s.oy, life: 1 });
  spaceDebris.push({ planetId: b.planetId, ox: s.ox, oy: s.oy, life: BATTLE_RULES.debrisLife, seed: b.rng() * 6.28 });
  battleCaption("firstkill-" + s.side, s.side === "attacker" ? "An attacking hull breaks apart." : "A defending hull breaks apart.");
}
function battleDamageFleet(b, fleet, amount, byCiv) {
  if (amount <= 0) return;
  const targets = battleTargets(fleet, byCiv);
  if (!targets.length) return;
  const each = amount / targets.length;
  for (const s of targets) {
    if (!s.alive) continue;
    s.hp -= each;
    s.vent = Math.min(1, s.vent + 0.5);
    b.fx.push({ kind: "hit", x: s.ox, y: s.oy, life: 1 });
    if (s.hp <= 0) battleKillShip(b, s);
  }
}
/* Damage to the defender passes through the world's shield
   first: the shield flares, absorbs, and can collapse. */
function battleHitDefender(b, amount, byCiv) {
  let rest = amount;
  if (b.shieldHp > 0) {
    const absorbed = Math.min(b.shieldHp, rest);
    b.shieldHp -= absorbed; rest -= absorbed;
    b.fx.push({ kind: "shield", x: 24, y: 0, life: 1 });
    if (b.shieldHp <= 0) battleCaption("shielddown", "The shield over " + worldName(b.planetId) + " collapses.");
  }
  if (rest > 0) battleDamageFleet(b, b.defFleet, rest, byCiv);
}
/* The outcome the fight is distributing, recomputed from
   the base strengths and the levers pulled so far. */
function battleProjected(b) {
  if (b.withdrawn === "attacker") return "defender";
  if (b.withdrawn === "defender") return "attacker";
  let atk = b.baseAtk, def = b.baseDef;
  if (b.pressed === "attacker") atk *= BATTLE_RULES.pressMult;
  if (b.pressed === "defender") def *= BATTLE_RULES.pressMult;
  return atk > def ? "attacker" : "defender";
}
/* The world's own laser shoots in its defense: real shots
   through the real laser state (heat and overheat included),
   at the attacking screen. */
function battleLaserShot(b) {
  const defCiv = civs.find(c => c.id === b.defenderId);
  if (!defCiv) return false;
  const st = featureState(defCiv, b.planetId, "laser");
  if (!st.ok) return false;
  const ls = laserStateFor(defCiv, b.planetId);
  if (ls.overheated) return false;
  const targets = b.atkFleet.filter(s => s.alive && (s.cls === "warship" || s.cls === "scout"));
  if (!targets.length) return false;
  const t = targets[Math.floor(b.rng() * targets.length)];
  const cap = laserCapacityFor(defCiv, b.planetId);
  ls.heat = Math.min(cap, ls.heat + cap * LASER_RULES.cometHeat);
  if (ls.heat >= cap - 0.001) { ls.heat = cap; ls.overheated = true; }
  b.fx.push({ kind: "laser", x: t.ox, y: t.oy, life: 1 });
  t.hp -= t.hpMax * BATTLE_RULES.laserChunk;
  t.vent = 1;
  if (t.hp <= 0 && t.alive) battleKillShip(b, t);
  if (!b.laserFired) { b.laserFired = true; battleCaption("laser", "The laser over " + worldName(b.planetId) + " fires in its defense."); }
  persistCivs();
  return true;
}
function battleCloseShift(b, s) {
  if (b.phase !== "press" && b.phase !== "resolution") return 0;
  if (b.withdrawn === s.side) return 0;
  const civ = civs.find(c => c.id === (s.side === "attacker" ? b.attackerId : b.defenderId));
  const pressing = b.pressed === s.side || (civ && civ.order === "govern");
  return pressing ? (s.side === "attacker" ? 1 : -1) * 16 : 0;
}
function stepBattle(dt) {
  if (!battle) return null;
  const b = battle;
  const step = dt * BATTLE_RULES.timeScale;
  b.t += step;
  for (const f of b.fx) f.life -= step * 1.6;
  b.fx = b.fx.filter(f => f.life > 0);
  if (b.resolved) {
    if (b.t >= (b.clearAt || 0)) { battle = null; renderBattlePanel(); }
    return null;
  }
  const frac = Math.min(1, b.t / BATTLE_RULES.duration);
  b.phase = frac < 0.2 ? "approach" : frac < 0.55 ? "exchange" : frac < 0.85 ? "press" : "resolution";
  if (b.phase === "exchange") battleCaption("exchange", "First exchange over " + worldName(b.planetId) + ".");
  if (b.phase === "press") {
    const atkCiv = civs.find(c => c.id === b.attackerId);
    if (atkCiv && atkCiv.order === "govern") battleCaption("wedge", "The wedge presses in.");
    else if (battleProjected(b) === "attacker") battleCaption("pressphase", "The attackers press for a decision.");
    else battleCaption("pressphase", "The defenders press for a decision.");
  }
  for (const fleet of [b.atkFleet, b.defFleet]) for (const s of fleet) {
    if (!s.alive) continue;
    let tx = s.slotX + battleCloseShift(b, s);
    if (b.withdrawn === s.side) tx = s.slotX + (s.side === "attacker" ? -70 : 70);
    s.ox += (tx - s.ox) * Math.min(1, step * 1.5);
    s.oy += (s.slotY + Math.sin(b.t * 0.7 + s.wob) * 2.2 - s.oy) * Math.min(1, step * 1.5);
    if (s.vent > 0) s.vent = Math.max(0, s.vent - step * 0.25);
  }
  if (frac >= 0.2) {
    const winner = battleProjected(b);
    const pressBoost = b.pressed ? BATTLE_RULES.pressCasMult : 1;
    const atkCiv = civs.find(c => c.id === b.attackerId);
    const defCiv = civs.find(c => c.id === b.defenderId);
    const atkTot = b.atkFleet.reduce((a, s) => a + s.hpMax, 0);
    const defTot = b.defFleet.reduce((a, s) => a + s.hpMax, 0);
    let dmgAtk = (winner === "attacker" ? BATTLE_RULES.winnerDps : BATTLE_RULES.loserDps) * atkTot * step * pressBoost;
    let dmgDef = (winner === "defender" ? BATTLE_RULES.winnerDps : BATTLE_RULES.loserDps) * defTot * step * pressBoost;
    if (b.batteryOn && defCiv) {
      const used = infraUsed((defCiv.infra && defCiv.infra[b.planetId]) || {});
      dmgAtk += BATTLE_RULES.batteryDps * atkTot * step * Math.min(1, used / 8);
      battleCaption("battery", "Ground batteries fire from " + worldName(b.planetId) + ".");
    }
    if (b.withdrawn === "attacker") dmgAtk *= 0.3;
    if (b.withdrawn === "defender") dmgDef *= 0.3;
    battleDamageFleet(b, b.atkFleet, dmgAtk, defCiv);
    battleHitDefender(b, dmgDef, atkCiv);
    b.laserTimer += step;
    if (b.laserTimer >= BATTLE_RULES.laserPeriod) { b.laserTimer = 0; battleLaserShot(b); }
  }
  if (b.t >= BATTLE_RULES.duration) resolveBattle();
  renderBattlePanel();
  return b;
}
/* The lever contract, translated into resolution opts. */
function battleOpts(b) {
  const o = {};
  if (b.pressed === "attacker") { o.atkMult = BATTLE_RULES.pressMult; o.casMultAtk = BATTLE_RULES.pressCasMult; o.casMultDef = BATTLE_RULES.pressCasMult; }
  if (b.pressed === "defender") { o.defMult = BATTLE_RULES.pressMult; o.casMultAtk = BATTLE_RULES.pressCasMult; o.casMultDef = BATTLE_RULES.pressCasMult; }
  if (b.withdrawn === "attacker") { o.concede = "attacker"; o.casMultAtk = BATTLE_RULES.withdrawLossMult; }
  if (b.withdrawn === "defender") { o.concede = "defender"; o.casMultDef = BATTLE_RULES.withdrawLossMult; }
  return o;
}
/* Survivors carry their damage home: each class design of
   each fighting civ gains wear from the average damage of
   the hulls that flew it (the dead count in full when a
   class lost every hull). Persisted on the design state. */
function applyBattleWear(b) {
  for (const pair of [[b.attackerId, b.atkFleet], [b.defenderId, b.defFleet]]) {
    const civ = civs.find(c => c.id === pair[0]);
    if (!civ || !civ.designs || !civ.designs.classes) continue;
    const byCls = {};
    for (const s of pair[1]) { if (s.real) (byCls[s.cls] = byCls[s.cls] || []).push(s); }
    for (const cls of Object.keys(byCls)) {
      const d = civ.designs.classes[cls];
      if (!d) continue;
      const group = byCls[cls];
      const survivors = group.filter(s => s.alive);
      const base = survivors.length ? survivors : group;
      const fracLost = base.reduce((a, s) => a + (1 - s.hp / s.hpMax), 0) / base.length;
      d.wear = Math.min(0.6, (d.wear || 0) + fracLost * 0.5);
    }
  }
}
function resolveBattle() {
  const b = battle;
  if (!b || b.resolved) return null;
  b.resolved = true;
  const attacker = civs.find(c => c.id === b.attackerId);
  const o = battleOpts(b);
  let result = null;
  if (attacker) {
    result = b.kind === "swarm" ? resolveSwarmWar(attacker, b.defenderId, b.roll, o)
                                : resolveConquest(attacker, b.planetId, b.roll, o);
  }
  b.result = result;
  b.clearAt = b.t + 8;
  applyBattleWear(b);
  persistCivs();
  battleCaption("done", result === "attacker" ? "The day is theirs: " + worldName(b.planetId) + " changes hands in fact as it did in fire."
                                               : "The world holds: the defense over " + worldName(b.planetId) + " stands.");
  renderBattlePanel();
  return result;
}
/* The player's levers: the influence dropdown and, for the
   backed side only, Press and Withdraw. Nothing else. */
function setBattleInfluence(v) {
  if (!battle || battle.resolved) return;
  battle.influence = v;
  battle.backedSide = v === "attackers" ? "attacker" : v === "defenders" ? "defender" : null;
  renderBattlePanel();
}
function battlePress() {
  if (!battle || battle.resolved || !battle.backedSide || battle.pressed || battle.withdrawn) return false;
  battle.pressed = battle.backedSide;
  battleCaption("press", (battle.backedSide === "attacker" ? "The attackers" : "The defenders") + " press the attack: more damage dealt, more taken, and the odds shift their way.");
  renderBattlePanel();
  return true;
}
function battleWithdraw() {
  if (!battle || battle.resolved || !battle.backedSide || battle.withdrawn) return false;
  battle.withdrawn = battle.backedSide;
  battle.t = Math.max(battle.t, BATTLE_RULES.duration * 0.8);
  battleCaption("withdraw", "The backed fleet withdraws in order, conceding the objective to save its hulls.");
  renderBattlePanel();
  return true;
}
let battlePanelCache = "";
function renderBattlePanel() {
  const el = ui.battlePanel;
  if (!el) return;
  if (!battle) { el.hidden = true; battlePanelCache = ""; return; }
  const b = battle;
  const atkCiv = civs.find(c => c.id === b.attackerId);
  const defCiv = civs.find(c => c.id === b.defenderId);
  const key = [b.id, b.phase, b.influence, b.pressed, b.withdrawn, b.resolved, b.result].join("|");
  el.hidden = false;
  if (key === battlePanelCache) return;
  battlePanelCache = key;
  ui.battleTitle.textContent = "Battle over " + worldName(b.planetId);
  if (ui.battleInfluence && ui.battleInfluence.value !== b.influence) ui.battleInfluence.value = b.influence;
  const canLever = !b.resolved && !!b.backedSide;
  ui.battlePressBtn.style.display = canLever && !b.pressed ? "" : "none";
  ui.battleWithdrawBtn.style.display = canLever && !b.withdrawn ? "" : "none";
  const phaseName = { approach: "Approach", exchange: "First Exchange", press: "Decisive Press", resolution: "Resolution" }[b.phase] || b.phase;
  ui.battleStatus.textContent = b.resolved
    ? (b.result === "attacker" ? (atkCiv ? atkCiv.name : "The attackers") + " take the day." : (defCiv ? defCiv.name : "The defenders") + " hold the world.")
    : phaseName + ": " + (atkCiv ? atkCiv.name : "Attackers") + " vs " + (defCiv ? defCiv.name : "no defenders") +
      (b.shieldMax ? " - shield " + Math.max(0, Math.round(b.shieldHp / b.shieldMax * 100)) + "%" : "");
}
/* Debris outlives its battle, then clears. */
function stepSpaceDebris(dt) {
  if (!spaceDebris.length) return;
  for (const d of spaceDebris) d.life -= dt;
  spaceDebris = spaceDebris.filter(d => d.life > 0);
}
function battleCraftFor(civ, s) {
  const lang = civ && civ.designs && civ.designs.language ? civ.designs.language
    : { hullStyle: "Spindle", engine: "Ion", finSweep: 0, hullLen: 26, hullWid: 9 };
  const scale = s.cls === "scout" ? 0.55 : s.cls === "hauler" ? 0.95 : s.cls === "colony" ? 1.25 : 1.0;
  const widScale = s.cls === "hauler" ? 1.6 : s.cls === "colony" ? 1.35 : 1.0;
  return { x: 0, y: 0, heading: s.side === "attacker" ? 0 : Math.PI,
    hullLen: lang.hullLen * scale, hullWid: lang.hullWid * widScale, finSweep: lang.finSweep,
    hullStyle: lang.hullStyle, color: civ ? civ.bannerColor : "#cfe6ff",
    accent: "#9adcff", alpha: s.alive ? Math.max(0.45, s.hp / s.hpMax) : 0 };
}
/* The fight, drawn in Planetary view over the contested
   world: warp-in streaks in approach, beams and bursts in
   the exchange, the shield's ring and flare, the laser's
   line, venting hulls, and the debris that stays behind. */
function drawBattle(g) {
  const byId = planetLayout(planets, selectedPlanetId, W, H);
  for (const d of spaceDebris) {
    const e = byId[d.planetId];
    if (!e) continue;
    g.save();
    g.globalAlpha = Math.max(0, Math.min(0.8, d.life / BATTLE_RULES.debrisLife));
    g.fillStyle = "#8fa8bd";
    for (let i = 0; i < 5; i++) {
      const a = d.seed + i * 1.9, rr = 3 + (i % 3) * 3.5;
      g.fillRect(e.x + d.ox + Math.cos(a) * rr - 1, e.y + d.oy + Math.sin(a) * rr - 1, 2.4, 2.4);
    }
    g.restore();
  }
  if (!battle) return;
  const b = battle;
  const e = byId[b.planetId];
  if (!e) return;
  const atkCiv = civs.find(c => c.id === b.attackerId);
  const defCiv = civs.find(c => c.id === b.defenderId);
  if (b.shieldMax > 0 && b.shieldHp > 0) {
    const flare = b.fx.some(f => f.kind === "shield" && f.life > 0.4) ? 0.3 : 0;
    g.save();
    g.globalAlpha = 0.22 + flare + 0.2 * (b.shieldHp / b.shieldMax);
    g.strokeStyle = "#7fd8ff";
    g.lineWidth = 2;
    g.beginPath(); g.arc(e.x, e.y, e.r + 15, 0, 6.29); g.stroke();
    g.restore();
  }
  for (const pair of [[b.atkFleet, atkCiv], [b.defFleet, defCiv]]) {
    for (const s of pair[0]) {
      if (!s.alive) continue;
      const cf = battleCraftFor(pair[1], s);
      cf.x = e.x + s.ox; cf.y = e.y + s.oy;
      if (b.phase === "approach") {
        g.save();
        g.globalAlpha = 0.35;
        g.strokeStyle = cf.color;
        g.beginPath(); g.moveTo(cf.x - (s.side === "attacker" ? 46 : -46), cf.y); g.lineTo(cf.x, cf.y); g.stroke();
        g.restore();
      }
      // The detailed bake (v22) flies in the Spectacle when the
      // craft's class has one; the drawn craft is the fallback.
      const bk = pair[1] ? bakeForDesign(pair[1], s.cls, "detail") : null;
      if (bk) drawBakeGrid(g, bk, cf.x, cf.y, Math.max(1, Math.round(cf.hullLen / bk.w)));
      else drawWelcomeCraft(g, cf);
      if (s.vent > 0.15 || s.hp < s.hpMax * 0.55) {
        g.save();
        g.globalAlpha = 0.5 * Math.max(s.vent, 0.3);
        g.fillStyle = "#ffb35c";
        g.fillRect(cf.x - 2, cf.y - 6, 2, 2); g.fillRect(cf.x + 2, cf.y + 3, 2, 2); g.fillRect(cf.x - 5, cf.y + 1, 2, 2);
        g.restore();
      }
    }
  }
  for (const f of b.fx) {
    g.save();
    if (f.kind === "laser") {
      g.globalAlpha = Math.max(0, f.life);
      g.strokeStyle = "#ffd76a"; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x + f.x, e.y + f.y); g.stroke();
    } else if (f.kind === "burst") {
      g.globalAlpha = Math.max(0, f.life);
      g.fillStyle = "#cfe9ff";
      g.beginPath(); g.arc(e.x + f.x, e.y + f.y, 5 + (1 - f.life) * 15, 0, 6.29); g.fill();
      g.fillStyle = "#7fd8ff";
      g.beginPath(); g.arc(e.x + f.x, e.y + f.y, 3 + (1 - f.life) * 8, 0, 6.29); g.fill();
    } else if (f.kind === "hit") {
      g.globalAlpha = Math.max(0, f.life) * 0.8;
      g.fillStyle = "#ffb35c";
      g.beginPath(); g.arc(e.x + f.x, e.y + f.y, 3.5, 0, 6.29); g.fill();
    }
    g.restore();
  }
}

/* ----- The Dyson Accord ----- */
/* Cooperation, evaluated live: every living civilization in
   the system, trade routes flowing somewhere among them, no
   war fleet in flight, and no breakaway unaccounted for. */
function dysonCooperation() {
  const living = civs.filter(c => !c.extinct);
  const reasons = [];
  let war = false;
  if (!living.length) reasons.push("no living civilization");
  if (ships.some(s => s.mission === "conquest")) { reasons.push("a war fleet is in flight"); war = true; }
  if (living.some(c => c.breakaway && !c.sovereign)) reasons.push("a rogue holdout is unaccounted for");
  if (living.length >= 2 && !living.some(c => routesFor(c).length > 0)) reasons.push("no trade routes are flowing");
  return { ok: reasons.length === 0, reasons, war, civs: living };
}
/* The diplomacy evaluation that weighs a share: trade
   strength first, then production, then a content people,
   with Guide readier to give and Govern slower. */
function dysonShareWeight(civ) {
  let w = 10 + (civ.tradeIncome || 0) + (civ.production || 0) * 0.05 + (civ.compliance || 0) * 0.5;
  if (civ.order === "guide") w *= 1.15;
  else if (civ.order === "govern") w *= 0.9;
  return Math.round(w * 10) / 10;
}
/* One civilization's settlement with the sphere. While
   cooperation fails, nothing advances, and a war in the sky
   over a built sphere contests it. While contested, nothing
   advances either, until two consecutive cooperative
   settlements restore the Accord. In cooperation, shares
   are reweighed and a contributor at Fusion or better pays
   production and stored energy into the next percent. */
function settleDyson(civ) {
  if (!dyson.active || !civ || civ.extinct) return null;
  const coop = dysonCooperation();
  dyson.lastCoop = { ok: coop.ok, reasons: coop.reasons.slice() };
  if (!coop.ok) {
    dyson.quietRevs = 0;
    if (coop.war && dyson.progress > 0) dyson.contested = true;
    persistDysonState();
    return { advanced: 0, cooperation: coop, contributed: false };
  }
  if (dyson.contested) {
    dyson.quietRevs = (dyson.quietRevs || 0) + 1;
    if (dyson.quietRevs < DYSON_RULES.restoreRevs) {
      persistDysonState();
      return { advanced: 0, cooperation: coop, restoring: true, contributed: false };
    }
    dyson.contested = false; dyson.quietRevs = 0;
    drakeEvent("The Dyson Accord is restored: every civilization cooperates again, the shares are reweighed, and the beaming resumes over every world.", true);
  }
  const weights = coop.civs.map(c => ({ id: c.id, w: dysonShareWeight(c) }));
  const totalW = weights.reduce((s, x) => s + x.w, 0);
  dyson.shares = {};
  if (totalW > 0) for (const x of weights) dyson.shares[x.id] = Math.round(x.w / totalW * 1000) / 10;
  let gain = 0, contributed = false;
  if (!dyson.complete && (civ.energyTier || 0) >= DYSON_RULES.contributionTier) {
    const spend = Math.min(Math.max(0, civ.energyStored || 0), DYSON_RULES.contributionEnergy);
    civ.energyStored -= spend;
    gain = DYSON_RULES.baseGain + Math.min(4, (civ.production || 0) / 400) + spend * 0.04;
    dyson.progress = Math.min(100, Math.round((dyson.progress + gain) * 10) / 10);
    contributed = true;
    if (dyson.progress >= 100 && !dyson.complete) {
      dyson.complete = true;
      drakeEvent("The Dyson Sphere closes around the star. Every cooperating civilization holds its share of a finished sun, and the Accord is written into the light itself.", true);
    }
    persistCivs();
  }
  persistDysonState();
  return { advanced: gain, cooperation: coop, contributed };
}
/* Who the sphere's light reaches. Under the Accord, or
   before any of it is built, every world is compensated.
   Contested, only share-holders' worlds are; a sphere one
   civilization holds alone compensates that civilization
   alone, which is what a monopoly means here. */
function dysonCompensated(planetId) {
  if (!dyson.active || dyson.progress <= 0) return true;
  if (!dyson.contested) return true;
  const civ = civForPlanet(planetId);
  return !!(civ && (dyson.shares[civ.id] || 0) > 0);
}
/* The sol a world's energy ledger actually receives: the
   full star, or the star diminished by the captured share
   of it, up to four fifths gone at a finished sphere. */
function effectiveSol(planetId) {
  if (dysonCompensated(planetId)) return solValue;
  const captured = Math.max(0, Math.min(100, dyson.progress));
  return Math.round(solValue * (1 - DYSON_RULES.dimMax * captured / 100) * 10) / 10;
}
/* How much the star itself dims in the sky as the sphere
   closes around it: nearly half its glow at completion. */
function dysonDimFactor() { return 1 - 0.45 * (dyson.active ? dyson.progress : 0) / 100; }
function dysonStarLine() {
  if (!dyson.active) return "";
  return " - Dyson Accord: " + Math.round(dyson.progress) + "% built" +
    (dyson.complete ? " - the sphere is closed" : dyson.contested ? " - CONTESTED" : " - the Accord holds");
}
/* A swarm war: conquest's arithmetic aimed at a share
   instead of a planet. Only a contested sphere can be
   fought over; the winner tears share points from the
   loser, and the war enters both records like any other. */
/* The swarm war comparison, pure (v21), for the same
   staging reason as conquestStrengths above. */
function swarmStrengths(attacker, defender, roll) {
  const r = roll === undefined ? 0.5 : roll;
  return { atk: securityPop(attacker) * orderSecMult(attacker) * Math.max(1, attacker.warTier) * (0.7 + attacker.fortitude / 100) * (0.9 + r * 0.2),
           def: securityPop(defender) * orderSecMult(defender) * Math.max(1, defender.warTier) * (0.7 + defender.fortitude / 100) * 1.15 * (0.9 + r * 0.2) };
}
/* opts: the same Battle Spectacle lever contract as
   resolveConquest (v21). */
function resolveSwarmWar(attacker, defenderId, roll, opts) {
  if (!attacker || attacker.extinct || !dyson.active || dyson.progress <= 0 || !dyson.contested) return null;
  const defender = civs.find(c => c.id === defenderId && !c.extinct);
  if (!defender || defender.id === attacker.id) return null;
  const r = roll === undefined ? drakeRng() : roll;
  const SS = swarmStrengths(attacker, defender, r);
  const atk = SS.atk * (opts && opts.atkMult ? opts.atkMult : 1);
  const def = SS.def * (opts && opts.defMult ? opts.defMult : 1);
  const casA = opts && opts.casMultAtk ? opts.casMultAtk : 1;
  const casD = opts && opts.casMultDef ? opts.casMultDef : 1;
  const attackerWins = opts && opts.concede === "attacker" ? false
    : opts && opts.concede === "defender" ? true : atk > def;
  const atkHad = !!attacker.order, defHad = !!defender.order;
  if (attackerWins) {
    const take = Math.min(dyson.shares[defender.id] || 0, DYSON_RULES.swarmWarTake + Math.floor(r * 10));
    dyson.shares[defender.id] = Math.round(((dyson.shares[defender.id] || 0) - take) * 10) / 10;
    dyson.shares[attacker.id] = Math.round(((dyson.shares[attacker.id] || 0) + take) * 10) / 10;
    attacker.warsWon = (attacker.warsWon || 0) + 1;
    defender.warsLost = (defender.warsLost || 0) + 1;
    attacker.warCasualties = (attacker.warCasualties || 0) + Math.round(securityPop(attacker) * 0.03 * casA);
    defender.warCasualties = (defender.warCasualties || 0) + Math.round(securityPop(defender) * 0.06 * casD);
    activateOrder(attacker, "war"); activateOrder(defender, "war");
    if (defHad) flipOrder(defender, "war");
    drakeEvent(attacker.name + " tears " + take + " points of the sphere's share from " + defender.name + " in a swarm war. The worlds under no share grow colder.", true);
    persistCivs(); persistDysonState();
    return "attacker";
  }
  attacker.warsLost = (attacker.warsLost || 0) + 1;
  defender.warsWon = (defender.warsWon || 0) + 1;
  attacker.warCasualties = (attacker.warCasualties || 0) + Math.round(securityPop(attacker) * 0.06 * casA);
  defender.warCasualties = (defender.warCasualties || 0) + Math.round(securityPop(defender) * 0.03 * casD);
  activateOrder(attacker, "war"); activateOrder(defender, "war");
  if (atkHad) flipOrder(attacker, "war");
  drakeEvent(defender.name + " holds its segment of the sphere against " + attacker.name + ". The swarm war moves no shares, and both sides count their dead.", true);
  persistCivs(); persistDysonState();
  return "defender";
}
/* Who starts swarm wars: Govern civilizations with fleets
   and grievances, at their settlements, against the largest
   other share. Guide civilizations never start one. */
function maybeSwarmWar(civ, roll) {
  if (!civ || civ.extinct || !dyson.contested || dyson.progress <= 0) return null;
  if (civ.order !== "govern" || (civ.warTier || 0) < 2 || (civ.tension || 0) < 40) return null;
  const others = civs.filter(c => !c.extinct && c.id !== civ.id && (dyson.shares[c.id] || 0) > 0);
  if (!others.length) return null;
  const r = roll === undefined ? drakeRng() : roll;
  if (r >= DYSON_RULES.swarmWarChance) return null;
  const target = others.reduce((m, c) => ((dyson.shares[c.id] || 0) > (dyson.shares[m.id] || 0) ? c : m), others[0]);
  // The Battle Spectacle (v21): a swarm war stages over the
  // defender's home world when the presentation is armed.
  if (stageBattleFor("swarm", civ, target.homePlanetId, target, r)) return "staged";
  return resolveSwarmWar(civ, target.id, r);
}

/* ----- The rogue lifecycle ----- */
/* The stability a sovereignty claim is made of: compliance
   and fortitude above the line, and a people not dwindling,
   read off the settlement that just closed. */
function breakawayStable(civ) {
  return !!civ && (civ.compliance || 0) >= BREAKAWAY_RULES.stableCompliance &&
         (civ.fortitude || 0) >= BREAKAWAY_RULES.stableFortitude && (civ.lastTrend || 0) >= 0;
}
/* A sovereign's own identity, seeded from the breakaway it
   was: a new name from the same syllable well, a banner of
   its own hue. Its design language is re-rolled from its
   new seed by generateDesigns at the claiming. */
function generateSovereignIdentity(civ) {
  const rng = drakeSeededRng("sov:" + civ.seed + ":" + civ.id);
  const nSyl = 2 + Math.floor(rng() * 2);
  let stem = "";
  for (let i = 0; i < nSyl; i++) stem += CIV_SYLLABLES[Math.floor(rng() * CIV_SYLLABLES.length)];
  stem = stem.charAt(0).toUpperCase() + stem.slice(1);
  return { name: stem + " " + CIV_SUFFIXES[Math.floor(rng() * CIV_SUFFIXES.length)],
           bannerColor: hslHex(Math.floor(rng() * 360), 55, 55) };
}
function claimSovereignty(civ) {
  if (!civ || civ.extinct || !civ.breakaway || civ.sovereign) return null;
  const identity = generateSovereignIdentity(civ);
  const oldName = civ.name;
  civ.name = identity.name;
  civ.bannerColor = identity.bannerColor;
  civ.traits = (civ.traits || []).filter(t => t !== "Breakaway").concat(["Sovereign"]);
  civ.seed = civ.seed + ":sov";
  civ.designs = null;
  generateDesigns(civ);
  civ.sovereign = true; civ.breakaway = false; civ.rogue = false; civ.stableRevs = 0;
  raiseBanner(findWorld(civ.homePlanetId), civ, { silent: true });
  drakeEvent(oldName + " claims sovereignty as " + civ.name + ": its economy has steadied across two revolutions, its banner and designs are its own, and the recapture window closes forever. It is a foreign civilization now.", true);
  // Its own Chaos & Order choice, made fresh, from its own
  // circumstances and no one else's.
  activateOrder(civ, "sovereignty");
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  return civ;
}
/* The patron a breakaway would choose, by its own lights:
   the worth of the road between them, the protection the
   candidate's security offers over its own, and whether the
   candidate's way matches the way the breakaway itself
   leans. The parent is never a candidate here: the road
   home is the rejoin, and it is the parent's to open. */
function breakawayJoinCandidate(civ) {
  if (!civ || !civ.breakaway) return null;
  let best = null, bestScore = -1;
  for (const cand of civs) {
    if (!cand || cand.extinct || cand.id === civ.id || cand.id === civ.parentCivId) continue;
    if (cand.breakaway) continue;
    let score = routeValue(cand, cand.homePlanetId, civ.homePlanetId);
    score += Math.min(BREAKAWAY_RULES.joinProtectionCap, Math.max(0, securityPop(cand) - securityPop(civ)) / 100);
    if (cand.order && cand.order === deriveOrder(civ).order) score += BREAKAWAY_RULES.joinCompatBonus;
    if (score > bestScore) { bestScore = score; best = cand; }
  }
  return best ? { civ: best, score: Math.round(bestScore * 10) / 10 } : null;
}
function joinBreakaway(civ, host) {
  if (!civ || !host || civ.extinct || host.extinct || !civ.breakaway || civ.sovereign) return false;
  transferInfra(civ, host, civ.homePlanetId);
  host.colonies.push({ planetId: civ.homePlanetId, pop: civ.pop, foundedRev: currentRev(civ.homePlanetId), foundedSettle: host.settleCount });
  civ.pop = 0; civ.extinct = true; civ.absorbed = true; civ.joinedCivId = host.id;
  raiseBanner(findWorld(civ.homePlanetId), host, { silent: true });
  drakeEvent(civ.name + " judges that " + host.name + " serves it better, and joins it whole: planet, people, and economy under a new banner. The recapture window closes.", true);
  activateOrder(host, "contact");
  persistCivs();
  if (typeof syncProgress === "function") syncProgress();
  return true;
}
/* The quiet end: too few people, too little heart. The
   planet remains, ruined and claimable. */
function goQuiet(civ) {
  if (!civ || civ.extinct) return false;
  const planet = findWorld(civ.homePlanetId);
  civ.extinct = true; civ.pop = 0; civ.colonies = [];
  if (planet) { planet.ruined = true; persistPlanets(); }
  drakeEvent(civ.name + " goes quiet: too few people, too little heart. " + worldName(civ.homePlanetId) + " stands empty under its ruins, waiting for the next ship.", true);
  persistCivs();
  return true;
}
/* One breakaway settlement's own roads, run at the close of
   its settlement: steadied toward sovereignty, joined by
   its own judgment, or decayed toward the quiet. The
   parent's roads, rejoin by talk and recapture by force,
   run elsewhere and are not this function's business. */
function stepBreakaway(civ) {
  if (!civ || civ.extinct || !civ.breakaway || civ.sovereign) return null;
  if (breakawayStable(civ)) {
    civ.stableRevs = (civ.stableRevs || 0) + 1;
    if (civ.stableRevs >= BREAKAWAY_RULES.stableRevs) { claimSovereignty(civ); return "sovereign"; }
    drakeEvent(civ.name + " steadies: its economy held its line this revolution (" + civ.stableRevs + " of " + BREAKAWAY_RULES.stableRevs + "). One more like it, and it will claim sovereignty.", false);
    persistCivs();
    return "steadying";
  }
  civ.stableRevs = 0;
  const join = breakawayJoinCandidate(civ);
  if (join && join.score >= BREAKAWAY_RULES.joinThreshold) { joinBreakaway(civ, join.civ); return "joined"; }
  civ.pop = Math.max(0, Math.round(civ.pop * (1 - BREAKAWAY_RULES.decayRate)));
  if (civ.pop < BREAKAWAY_RULES.quietPop) { goQuiet(civ); return "quiet"; }
  persistCivs();
  return "decaying";
}

/* ----- Panel lines: the ladder, the choice, the Accord ----- */
function dysonLineHTML(civ) {
  if (!civ) return "";
  let h = "<div class='ms'>Energy technology: <b>" + energyTierName(civ) + "</b> (tier " + (civ.energyTier || 0) + " of " + ENERGY_TIERS.length + ")" +
    ((civ.surplusRevs || 0) > 0 ? " - surplus held " + civ.surplusRevs + " revolution" + (civ.surplusRevs === 1 ? "" : "s") : "") + "</div>";
  if (civ.order) {
    h += "<div class='ms'>Chaos &amp; Order: <b>" + (civ.order === "govern" ? "Govern" : "Guide") + "</b>, from " + civ.orderReason + ". The choice is permanent: only a lost war, or despair across its worlds, can turn it.</div>";
  } else if (!civ.breakaway) {
    h += "<div class='ms'>Chaos &amp; Order: unchosen. The choice comes with the first rogue world, first contact, or first war, and is made from the civilization's own record.</div>";
  }
  if (civ.breakaway) {
    h += "<div class='ms'><b>Breakaway.</b> Not yet a civilization: its parent may recapture it or talk it home while the window stands open. Stability toward sovereignty: " + (civ.stableRevs || 0) + " of " + BREAKAWAY_RULES.stableRevs + " revolutions. Failing that, it may join another civilization by its own judgment, or decay into ruins.</div>";
  } else if (civ.sovereign) {
    h += "<div class='ms'><b>Sovereign.</b> This civilization was a breakaway once; it steadied its own economy and claimed itself. The recapture window is closed forever.</div>";
  }
  if (dyson.active) {
    const share = dyson.shares[civ.id];
    h += "<div class='ms'>The Dyson Accord: the sphere stands " + Math.round(dyson.progress) + "% built" +
      (dyson.complete ? ", and closed" : dyson.contested ? ", and CONTESTED: its beaming reaches only share-holders' worlds" : ", and the Accord holds: its beaming reaches every world") +
      (share !== undefined ? " - this civilization's share: " + share + "%" : "") + "</div>";
  }
  return h;
}

/* ----- Planetary rendering: the swarm around the star ----- */
/* Collector rings at swarm tier, then the sphere itself
   accreting: scattered motes, then arcs, then a segmented
   shell, tinted ember while contested. The star's own glow
   dims behind it in drawStar, by dysonDimFactor. */
function drawDysonSwarm() {
  const anySwarm = civs.some(c => !c.extinct && (c.energyTier || 0) >= 5);
  if (!anySwarm && !dyson.active) return;
  const st = starLayout(W, H);
  if (anySwarm) {
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r + 13, 0, 6.29);
    ctx.strokeStyle = "rgba(150,220,255,0.35)"; ctx.lineWidth = 1.5;
    if (typeof ctx.setLineDash === "function") { ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]); }
    else ctx.stroke();
  }
  if (!dyson.active || dyson.progress <= 0) return;
  const R = st.r + 24;
  const n = Math.round(dyson.progress * 1.4);
  ctx.fillStyle = dyson.contested ? "rgba(255,150,90,0.85)" : "rgba(190,225,255,0.85)";
  for (let i = 0; i < n; i++) {
    const a = hash01("dyson-a" + i) * 6.283 + planetSpin * 0.15;
    const rr = R + (hash01("dyson-r" + i) - 0.5) * 7;
    ctx.beginPath(); ctx.arc(st.x + Math.cos(a) * rr, st.y + Math.sin(a) * rr, 1.6, 0, 6.29); ctx.fill();
  }
  if (dyson.progress >= 35) {
    ctx.strokeStyle = dyson.contested ? "rgba(255,150,90,0.5)" : "rgba(190,225,255,0.45)";
    ctx.lineWidth = 3;
    const arcs = Math.max(2, Math.round(dyson.progress / 12));
    for (let k = 0; k < arcs; k++) {
      const a0 = hash01("dyson-arc" + k) * 6.283 + planetSpin * 0.1;
      ctx.beginPath(); ctx.arc(st.x, st.y, R, a0, a0 + 0.7); ctx.stroke();
    }
  }
  if (dyson.progress >= 70) {
    ctx.strokeStyle = "rgba(220,235,255,0.28)"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(st.x, st.y, R, 0, 6.29); ctx.stroke();
  }
}

/* ----- Macro rendering: a civilization's surface industry ----- */
/* Drawn from the managing civilization's infrastructure
   record for this world, which the capacity law already
   governs: the governor and the features never build past
   infraCapacity, so the drawing never shows more industry
   than the planet can hold. Solar rows, geothermal stacks,
   and fusion domes stand on the real ground; a swarm-tier
   civilization's collectors glint in its sky; and while the
   Accord beams to this world, a pillar of light stands on
   it, thin and steady. */
function drawMacroIndustry(ww) {
  const planet = currentMacroPlanet();
  if (!planet) return;
  const civ = civForPlanet(planet.id);
  if (civ && civ.infra && civ.infra[planet.id]) {
    const infra = civ.infra[planet.id];
    const kinds = [["solar", infra.solar || 0], ["geo", infra.geo || 0], ["fusion", infra.fusion || 0]];
    for (const [kind, count] of kinds) {
      for (let i = 0; i < count; i++) {
        const x = (0.08 + 0.84 * hash01(planet.id + ":ind:" + kind + ":" + i)) * ww;
        const gy = groundY(x);
        if (kind === "solar") {
          ctx.strokeStyle = "rgba(30,40,55,0.9)"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy - 7); ctx.stroke();
          ctx.save(); ctx.translate(x, gy - 9); ctx.rotate(-0.35);
          ctx.fillStyle = "#2b5ea7"; ctx.fillRect(-8, -2.5, 16, 5);
          ctx.strokeStyle = "rgba(160,210,255,0.8)"; ctx.lineWidth = 0.8; ctx.strokeRect(-8, -2.5, 16, 5);
          ctx.restore();
        } else if (kind === "geo") {
          ctx.fillStyle = "#5a4632"; ctx.fillRect(x - 3, gy - 16, 6, 16);
          ctx.fillStyle = "rgba(230,240,250,0.5)";
          ctx.beginPath(); ctx.arc(x + Math.sin(frame * 0.05 + i) * 2, gy - 20 - ((frame * 0.3 + i * 7) % 8), 2.6, 0, 6.29); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(x, gy, 10, Math.PI, 0); ctx.closePath();
          ctx.fillStyle = "rgba(140,190,235,0.5)"; ctx.fill();
          ctx.strokeStyle = "rgba(200,230,255,0.85)"; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.fillStyle = "rgba(255,220,150,0.9)";
          ctx.beginPath(); ctx.arc(x, gy - 4, 1.8 + Math.sin(frame * 0.2 + i * 2) * 0.7, 0, 6.29); ctx.fill();
        }
      }
    }
    if ((civ.energyTier || 0) >= 5) {
      ctx.fillStyle = "rgba(210,235,255,0.8)";
      for (let i = 0; i < 7; i++) {
        const gx = hash01(planet.id + ":glint:" + i) * ww;
        const gy2 = 20 + hash01(planet.id + ":glinty:" + i) * 60;
        ctx.globalAlpha = (0.4 + 0.6 * Math.abs(Math.sin(frame * 0.07 + i * 1.7))) * 0.8;
        ctx.beginPath(); ctx.arc(gx, gy2, 1.6, 0, 6.29); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
  if (dyson.active && dyson.progress > 0 && dysonCompensated(planet.id)) {
    const bx = (0.3 + 0.4 * hash01(planet.id + ":beam")) * ww;
    if (typeof ctx.createLinearGradient === "function") {
      const grd = ctx.createLinearGradient(bx, 0, bx, groundY(bx));
      grd.addColorStop(0, "rgba(255,240,190,0.20)"); grd.addColorStop(1, "rgba(255,240,190,0.03)");
      ctx.fillStyle = grd;
    } else ctx.fillStyle = "rgba(255,240,190,0.10)";
    ctx.fillRect(bx - 5, 0, 10, groundY(bx));
  }
}
/* Ruins on the surface: broken columns where a breakaway's
   people built, seeded by the world's own id. */
function drawMacroRuins(ww) {
  const planet = currentMacroPlanet();
  if (!planet) return;
  ctx.fillStyle = "rgba(120,118,110,0.85)";
  for (let i = 0; i < 4; i++) {
    const x = (0.15 + 0.7 * hash01(planet.id + ":ruins:" + i)) * ww;
    const hgt = 10 + hash01(planet.id + ":ruinh:" + i) * 14 - (i % 2) * 5;
    const gy = groundY(x);
    ctx.fillRect(x - 2.5, gy - hgt, 5, hgt);
    ctx.fillRect(x - 4, gy - hgt, 8, 2.5);
  }
}

/* ----- Story epilogue: The Dyson Accord ----- */
/* Past Checkpoint 10 the story has one page left, and it is
   not the player's to write alone: the epilogue completes
   when the sphere closes, which takes every civilization in
   the system cooperating at once. The marker rides in the
   story record beside the others; no checkpoint renumbers. */
function evalDysonGoal(dt) {
  if (!storyMode || story.checkpoints < 10) return null;
  if (!story.dyson) story.dyson = { complete: false };
  if (story.dyson.complete) return null;
  if (!dyson.complete) return null;
  story.dyson.complete = true;
  persistStory();
  showToast("Epilogue complete: The Dyson Accord. The sphere is closed, and the story ends in shared light.");
  drakeEvent("The Dyson Accord: the story's epilogue is complete. What one consciousness began in the void, every civilization in the system finished together.", true);
  if (typeof updateStoryCard === "function") updateStoryCard();
  return "dyson";
}

/* ---------- The Tool Bank (v20) ----------
   One hand, chosen from one dropdown, in every view. The
   Particle Bank still decides WHAT the Brush lays down; the
   Tool dropdown decides what a press and drag DOES. The Brush
   is the hand the game has always had: with it selected, every
   pointer behavior is the pre-v20 behavior, bank item and all.
   Any other tool overrides the bank item while it is held.
   Choices persist per view, the way scenes do. */
const TOOL_DEFS = {
  brush: { name: "Brush" },
  navigate: { name: "Navigate" },
  grab: { name: "Grab" },
  gust: { name: "Gust" },
  remove: { name: "Remove" },
  raiseland: { name: "Raise Land" },
  lowerland: { name: "Lower Land" },
  uproot: { name: "Uproot" },
  scrub: { name: "Anomaly Scrub" }
};
const TOOL_SIM_VIEWS = ["quantum", "particle", "molecular", "cellular", "macro"];
function toolsForView(v) {
  if (v === "macro") return ["brush", "navigate", "grab", "gust", "remove", "raiseland", "lowerland", "uproot"];
  if (v === "planetary") return ["brush", "navigate", "grab", "remove", "scrub"];
  if (TOOL_SIM_VIEWS.includes(v)) return ["brush", "navigate", "grab", "gust", "remove"];
  return ["brush", "navigate"];
}
let toolByView = { quantum: "brush", particle: "brush", molecular: "brush", cellular: "brush", macro: "brush", planetary: "brush" };
function activeTool(v) {
  const vv = v || view;
  const t = toolByView[vv] || "brush";
  return toolsForView(vv).includes(t) ? t : "brush";
}
function setTool(v, t) {
  if (!toolsForView(v).includes(t)) return null;
  toolByView[v] = t;
  if (v === view) syncToolUI();
  return t;
}
function cycleTool(v) {
  const vv = v || view;
  const list = toolsForView(vv);
  const i = list.indexOf(activeTool(vv));
  return setTool(vv, list[(i + 1) % list.length]);
}
function syncToolUI() {
  const sel = document.getElementById("toolSel");
  if (!sel) return;
  const list = toolsForView(view);
  sel.innerHTML = list.map(t => "<option value='" + t + "'>" + TOOL_DEFS[t].name + "</option>").join("");
  sel.value = activeTool(view);
  syncNavCursor();
  updateToolReadout();
}

/* The Tool Bank's Gust, dispatched by view (v20): in the small
   views it shoves that view's own particles; in the water it
   stirs the medium; in Macro it IS gustAt, the classic gust,
   which keeps its exact original meaning (and its name) for
   everything that already calls it. */
function gustToolAt(p, dvx, dvy) {
  if (view === "cellular") return gustCellular(p, dvx, dvy);
  if (view === "quantum" || view === "particle" || view === "molecular") {
    const R = gustRadius();
    const list = view === "quantum" ? qparts : view === "particle" ? particles : atoms;
    let n = 0;
    for (const e of list) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < R) { const f = (1 - d / R) * 0.09 / Math.sqrt(e.mass || 1); e.vx += dvx * f * 10; e.vy += dvy * f * 10; n++; }
    }
    return n;
  }
  return gustAt(p, dvx, dvy);
}

/* Grab: a spring in the hand. While the press lasts, everything
   in the ring is pulled toward the pointer; on release, the
   drag's own velocity is handed over, which makes it a fling.
   In Macro, bodies heavier than GRAB_BODY_MASS are rooted: a
   hand can haul a cluster or a creature, not a mountain. */
const GRAB_BODY_MASS = 120;
function grabRadius() { return parseFloat(ui.brush.value) * 2 + 14; }
function entityImpulse(e, ix, iy) {
  if (e.nodes) { for (const n of e.nodes) { n.px -= ix; n.py -= iy; } }
  else { e.vx = (e.vx || 0) + ix; e.vy = (e.vy || 0) + iy; }
}
function grabTargets(v) {
  switch (v || view) {
    case "quantum": return qparts;
    case "particle": return particles;
    case "molecular": return atoms;
    case "cellular": return cells.concat(cellFood, cellToxins);
    case "macro": return bodies;
    default: return [];
  }
}
function grabPull(p) {
  if (view === "macro" && macroLockedNow()) return refuseLocked();
  const R = grabRadius();
  let n = 0;
  const pull = e => {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d >= R) return;
    if (view === "macro" && e.mass > GRAB_BODY_MASS) return;
    const f = (1 - d / R) * 0.06;
    entityImpulse(e, (p.x - e.x) * f, (p.y - e.y) * f);
    n++;
  };
  for (const e of grabTargets(view)) pull(e);
  if (view === "macro") for (const c of creatures) pull(c);
  return n;
}
function grabFling(p, vx, vy) {
  const R = grabRadius();
  let n = 0;
  const fl = e => {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d >= R) return;
    if (view === "macro" && e.mass > GRAB_BODY_MASS) return;
    const f = (1 - d / R) * 0.4;
    entityImpulse(e, vx * f, vy * f);
    n++;
  };
  for (const e of grabTargets(view)) fl(e);
  if (view === "macro") for (const c of creatures) fl(c);
  return n;
}

/* Remove: the eraser, grown into a tool with a conscience. It
   clears what it touches, but three things are never deleted by
   hand: the player's own cell, a sentient being, and a world a
   civilization lives on. Those refusals are said out loud. */
function removeToolAt(p) {
  const R = eraseRadius();
  if (view === "cellular") {
    const pc = playerCell();
    if (pc && Math.hypot(pc.x - p.x, pc.y - p.y) <= R + pc.r) {
      showToast("Your cell cannot be removed. It is the one doing the living here.");
      return { refused: "player" };
    }
    const before = cells.length + cellFood.length + cellToxins.length;
    cells = cells.filter(c => c.player || Math.hypot(c.x - p.x, c.y - p.y) > R + c.r);
    cellFood = cellFood.filter(f => Math.hypot(f.x - p.x, f.y - p.y) > R);
    cellToxins = cellToxins.filter(t => Math.hypot(t.x - p.x, t.y - p.y) > R + t.r * 0.4);
    return { removed: before - (cells.length + cellFood.length + cellToxins.length) };
  }
  if (view === "macro") {
    const s = creatures.find(c => c.kind === "sentient" && Math.hypot(c.x - p.x, c.y - p.y) <= R + c.r);
    if (s) { showToast("A sentient being cannot be removed by hand."); return { refused: "sentient" }; }
    eraseAt(p);
    return { removed: true };
  }
  if (view === "planetary") {
    const hit = planetAtPoint(p);
    if (hit && civForPlanet(hit.id)) {
      showToast(hit.name + " is a civilization's world. It cannot be removed by hand.");
      return { refused: "civ" };
    }
    let n = 0;
    seeds = seeds.filter(s => { const sp = unitsToStage(s.x, s.y); const keep = Math.hypot(sp.x - p.x, sp.y - p.y) > R; if (!keep) n++; return keep; });
    comets = comets.filter(c => { const sp = unitsToStage(c.ux, c.uy); const keep = Math.hypot(sp.x - p.x, sp.y - p.y) > R; if (!keep) n++; return keep; });
    if (n) persistOrbits();
    return { removed: n };
  }
  eraseAt(p);
  return { removed: true };
}

/* Grab in orbit: a seed or a comet can be picked up, carried,
   and thrown. The drag's stage velocity becomes the body's own
   course on release, converted back into orbit units. */
function planetaryGrabStart(p) {
  const R = Math.max(22, grabRadius() * 0.6);
  for (const c of comets) {
    const sp = unitsToStage(c.ux, c.uy);
    if (Math.hypot(sp.x - p.x, sp.y - p.y) <= R) return { kind: "comet", id: c.id };
  }
  for (const s of seeds) {
    const sp = unitsToStage(s.x, s.y);
    if (Math.hypot(sp.x - p.x, sp.y - p.y) <= R) return { kind: "seed", id: s.id };
  }
  return null;
}
function grabTargetOf(d) {
  if (!d) return null;
  return d.grabKind === "comet" ? comets.find(c => c.id === d.grabId) : seeds.find(s => s.id === d.grabId);
}
function planetaryGrabMove(d, p) {
  const t = grabTargetOf(d);
  if (!t) return null;
  const u = stageToUnits(p.x, p.y);
  if (d.grabKind === "comet") { t.ux = u.x; t.uy = u.y; }
  else { t.x = u.x; t.y = u.y; }
  return t;
}
function planetaryGrabRelease(d) {
  const t = grabTargetOf(d);
  if (!t) return null;
  const sc = orbitScale(W, H) || 1;
  t.vx = (d.vx || 0) / sc * 0.055;
  t.vy = (d.vy || 0) / sc * 0.055;
  if (d.grabKind === "seed") persistOrbits();
  return t;
}

/* ---------- Cellular view (v20) ----------
   A living medium between the molecules and the world: slow
   seeded currents, drifting food, toxin clouds, and cells. A
   cell is a soft body in the XPBD style: a ring of membrane
   nodes integrated with Verlet steps, held together by
   constraints PROJECTED directly each iteration (ring edge
   lengths, then enclosed area as pressure), never by spring
   forces balanced against a timestep. The cell's logical body
   (mass, energy, health, organelles) rides on the ring's
   centroid; mass sets the ring's target radius and area.
   All randomness in this system runs on one seeded stream per
   scene (cellRand below, the game's FNV + mulberry algorithm,
   the same one the Drake system uses), so a scene's life is
   reproducible from its seed. */
const CELL_RULES = {
  maxCells: 26, maxFood: 160, maxToxins: 30,
  startMass: 10, minMass: 4,
  divideMass: 42, divideEnergy: 52,
  multiMass: 34,        // story: a division at or above this mass binds its daughters
  colonyNeed: 4,        // bound daughters that make a colony, and then an organism
  biteRatio: 1.3,       // mass ratio at which a cell can bite a smaller one
  jawRatio: 2.4,        // with a jaw, prey up to this multiple of the biter can be bitten
  evoStep: 14,          // mass gained by eating, per evolution point banked
  senseR: 200,
  foodTarget: 84, toxinTarget: 7,
  nodes: 10,            // membrane nodes per cell
  solveIters: 3,        // XPBD projection passes per step
  toxinDps: 5.0
};
function cellSeedState(seed) {
  const s = "cell:" + seed;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h | 0;
}
function freshCellMeta(seed) {
  const sd = typeof seed === "number" ? seed : Math.floor(Math.random() * 1e9);
  return { evo: 0, evoProgress: 0, evolved: 0, respawnT: 0, seeded: false,
           flowSeed: sd, rng: cellSeedState(sd), gustX: 0, gustY: 0, flavor: null, ambientT: 0 };
}
/* The scene's seeded stream: FNV-seeded mulberry, the Drake
   system's algorithm, carried as state so a scene replays. */
function cellRand() {
  let a = (cellMeta.rng = (cellMeta.rng + 0x6D2B79F5) | 0);
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/* The medium's slow currents: a fixed field per scene seed,
   plus whatever gust the player's hand has stirred into it. */
function cellFlowAt(x, y) {
  const s = cellMeta.flowSeed * 0.001;
  return {
    x: (Math.sin(y * 0.011 + s) + Math.sin((x + y) * 0.005 + s * 1.7)) * 0.011 + cellMeta.gustX,
    y: (Math.cos(x * 0.009 + s * 0.6) + Math.sin((y - x) * 0.004 + s)) * 0.011 + cellMeta.gustY
  };
}

/* Organelles: bought with evolution points in the Cell Editor,
   worn on the body, and read by every system the cell touches.
   Diet is not chosen; it EMERGES from the build. */
const ORGANELLES = [
  { id: "flagellum", name: "Flagellum", cost: 2, blurb: "Swim speed, plainly." },
  { id: "cilia", name: "Cilia", cost: 1, blurb: "Steering, and a feeding current that pulls food in." },
  { id: "chloroplast", name: "Chloroplast", cost: 2, blurb: "Photosynthesis: under a high Sol, the light itself is food." },
  { id: "mitochondria", name: "Mitochondria", cost: 2, blurb: "Food converts better, and the burn runs slower." },
  { id: "spike", name: "Spike", cost: 2, blurb: "Wounds whatever crowds you or bites you." },
  { id: "jaw", name: "Jaw", cost: 3, blurb: "Bite chunks from prey, even prey larger than you." },
  { id: "vacuole", name: "Vacuole", cost: 1, blurb: "Storage: a deep buffer to burn through before starvation bites." },
  { id: "membrane", name: "Tough Membrane", cost: 2, blurb: "Resistance against teeth, spikes, and toxins." }
];
const ORGANELLE_BY_ID = {};
for (const o of ORGANELLES) ORGANELLE_BY_ID[o.id] = o;
const ORG_CAP = 4;
function freshOrg() { return { flagellum: 0, cilia: 0, chloroplast: 0, mitochondria: 0, spike: 0, jaw: 0, vacuole: 0, membrane: 0 }; }
function cellOrgTotal(c) { let n = 0; for (const o of ORGANELLES) n += (c.org && c.org[o.id]) || 0; return n; }
function cellRadius(mass) { return 6 + Math.sqrt(Math.max(1, mass)) * 1.9; }
function cellDiet(c) {
  const carn = (c.org.jaw || 0) * 2 + (c.org.spike || 0);
  const herb = (c.org.chloroplast || 0) * 2 + (c.org.cilia || 0);
  if (carn > herb + 1) return "carnivore";
  if (herb > carn + 1) return "herbivore";
  return "omnivore";
}
/* Pure: what a cell's build makes of it. Every number here is a
   tuning choice the tests measure. */
function cellStats(c) {
  const o = c.org || freshOrg();
  // Possession features (v22): a possessed cell's cilia current
  // and spike readiness are the player's toggles, and the stats
  // honor them, so switching cilia off really stops the pull.
  let ciN = o.cilia || 0, spN = o.spike || 0;
  if (possession && possession.kind === "cell" && possession.ref === c && possession.features) {
    if (possession.features.cilia === false) ciN = 0;
    if (possession.features.spikeReady === false) spN = 0;
  }
  return {
    speed: 26 * (1 + 0.4 * (o.flagellum || 0)),          // swim acceleration scale
    feedR: 26 + ciN * 9,                                // feeding current reach past the membrane
    feedPull: ciN * 14,                                  // feeding current strength
    photo: o.chloroplast || 0,                           // photosynthesis rate scale
    eff: 1 + 0.3 * (o.mitochondria || 0),                // food and energy conversion
    drain: Math.max(0.45, 1 - 0.16 * (o.mitochondria || 0)),  // metabolic burn multiplier
    bite: 2.2 + (o.jaw || 0) * 2.6,                      // mass per bite
    spike: spN * 1.6,                                    // contact damage scale
    storage: 30 + (o.vacuole || 0) * 25,                 // energy debt buffer before health burns
    resist: Math.min(0.75, (o.membrane || 0) * 0.22),    // fraction of damage shrugged off
    diet: cellDiet(c)
  };
}
function makeCell(x, y, opts) {
  opts = opts || {};
  const mass = opts.mass || CELL_RULES.startMass;
  const r = cellRadius(mass);
  const N = CELL_RULES.nodes, nodes = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r;
    nodes.push({ x: nx, y: ny, px: nx, py: ny });
  }
  return { id: "cell" + (cellSeq++) + "-" + cellRand().toFixed(6),
    x, y, vx: 0, vy: 0, mass, r,
    energy: opts.energy != null ? opts.energy : 70, health: 100,
    org: opts.org || freshOrg(), hue: opts.hue != null ? opts.hue : 90 + cellRand() * 120,
    player: !!opts.player, bound: !!opts.bound, colony: 0, parentId: null, slot: 0,
    seed: cellRand() * 6.28, heading: cellRand() * 6.28, wanderT: 0,
    divideCool: 120, biteCool: 0, age: 0, nodes };
}
function spawnCell(x, y, opts) {
  if (cells.length >= CELL_RULES.maxCells) return null;
  const c = makeCell(x, y, opts);
  cells.push(c);
  return c;
}
function playerCell() { return cells.find(c => c.player) || null; }
function rollCellOrg(archetype) {
  const org = freshOrg();
  const kind = archetype || (cellRand() < 0.4 ? "herbivore" : cellRand() < 0.62 ? "carnivore" : "omnivore");
  if (kind === "herbivore") { org.chloroplast = 1 + Math.floor(cellRand() * 2); org.cilia = 1; if (cellRand() < 0.4) org.membrane = 1; }
  else if (kind === "carnivore") { org.jaw = 1; org.flagellum = 1; if (cellRand() < 0.5) org.spike = 1; }
  else { org.cilia = 1; if (cellRand() < 0.5) org.flagellum = 1; if (cellRand() < 0.4) org.mitochondria = 1; }
  return org;
}
function spawnCellFood(kind, x, y) {
  if (cellFood.length >= CELL_RULES.maxFood) cellFood.splice(0, cellFood.length - CELL_RULES.maxFood + 1);
  const f = { id: "food" + (cellSeq++) + "-" + cellRand().toFixed(6), kind, x, y,
    vx: (cellRand() - 0.5) * 0.2, vy: (cellRand() - 0.5) * 0.2,
    r: kind === "protein" ? 3.4 : 3, value: kind === "protein" ? 3.4 : 2.2,
    color: kind === "protein" ? "#e0a35e" : "#57d977" };
  cellFood.push(f);
  return f;
}
function spawnCellToxin(x, y) {
  if (cellToxins.length >= CELL_RULES.maxToxins) cellToxins.splice(0, cellToxins.length - CELL_RULES.maxToxins + 1);
  const t = { id: "toxin" + (cellSeq++) + "-" + cellRand().toFixed(6), x, y, vx: 0, vy: 0,
    r: 16 + cellRand() * 16, strength: 0.7 + cellRand() * 0.6, age: 0 };
  cellToxins.push(t);
  return t;
}
/* A pond, seeded: your cell at the heart of it, an AI ecosystem
   around it, food on the currents, a little poison at the
   edges. The Story pool is the same pond, quieter, and flavored
   by Home's own water and heat. */
function seedCellPond(storyPool) {
  cells = []; cellFood = []; cellToxins = [];
  cellMeta = freshCellMeta(cellMeta.flowSeed);
  cellMeta.seeded = true;
  const cx = W / 2, cy = H / 2;
  const pc = spawnCell(cx, cy, { player: true, org: Object.assign(freshOrg(), { cilia: 1 }) });
  const aiN = storyPool ? 6 : 9;
  for (let i = 0; i < aiN; i++) {
    const a = (i / aiN) * 6.28 + cellRand();
    const d = 90 + cellRand() * Math.min(W, H) * 0.32;
    spawnCell(cx + Math.cos(a) * d, cy + Math.sin(a) * d, { org: rollCellOrg(), mass: 8 + cellRand() * 16 });
  }
  for (let i = 0; i < 90; i++) spawnCellFood(cellRand() < 0.62 ? "plant" : "protein", cellRand() * W, cellRand() * H);
  const toxN = storyPool ? 3 : 6;
  for (let i = 0; i < toxN; i++) spawnCellToxin(cellRand() * W, cellRand() * H);
  return pc;
}
function seedStoryPool() {
  const home = (typeof planets !== "undefined" && planets.length) ? planets[0] : null;
  const pc = seedCellPond(true);
  cellMeta.flavor = home ? { water: home.water, heat: home.heat, hue: home.hue } : null;
  showToast("You are a single cell in the primordial pool of " + (home ? home.name : "Home") + ". Eat. Grow. Become many.");
  return pc;
}
function resetCellForTest(seed) {
  cells = []; cellFood = []; cellToxins = [];
  cellMeta = freshCellMeta(typeof seed === "number" ? seed : 1234567);
  cellMeta.seeded = true;
  cellPointer = null;
  return cellMeta;
}

/* XPBD membrane: integrate the ring under steering and flow,
   then project the constraints. Edge lengths first, then the
   enclosed area (the cell's pressure), a few passes; the
   logical body is read back off the ring's centroid. */
function stepCellBody(c, dt, ax, ay) {
  const damp = Math.pow(0.90, dt);
  for (const n of c.nodes) {
    const vx = (n.x - n.px) * damp, vy = (n.y - n.py) * damp;
    n.px = n.x; n.py = n.y;
    const f = cellFlowAt(n.x, n.y);
    n.x += vx + (ax + f.x) * dt;
    n.y += vy + (ay + f.y) * dt;
  }
  solveCellMembrane(c);
}
function solveCellMembrane(c) {
  const N = c.nodes;
  const targetR = cellRadius(c.mass);
  const chord = 2 * targetR * Math.sin(Math.PI / N.length);
  for (let it = 0; it < CELL_RULES.solveIters; it++) {
    for (let i = 0; i < N.length; i++) {
      const a = N[i], b = N[(i + 1) % N.length];
      let dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - chord) / d * 0.5;
      dx *= diff; dy *= diff;
      a.x += dx; a.y += dy; b.x -= dx; b.y -= dy;
    }
    let cx = 0, cy = 0;
    for (const n of N) { cx += n.x; cy += n.y; }
    cx /= N.length; cy /= N.length;
    let area = 0;
    for (let i = 0; i < N.length; i++) {
      const a = N[i], b = N[(i + 1) % N.length];
      area += a.x * b.y - b.x * a.y;
    }
    area = Math.abs(area) / 2;
    const target = Math.PI * targetR * targetR;
    if (area > 1) {
      const s = 1 + (Math.sqrt(target / area) - 1) * 0.5;
      for (const n of N) { n.x = cx + (n.x - cx) * s; n.y = cy + (n.y - cy) * s; }
    }
  }
  for (const n of c.nodes) {
    if (n.x < 4) n.x = 4; if (n.x > W - 4) n.x = W - 4;
    if (n.y < 4) n.y = 4; if (n.y > H - 4) n.y = H - 4;
  }
  let cx = 0, cy = 0, vx = 0, vy = 0;
  for (const n of c.nodes) { cx += n.x; cy += n.y; vx += n.x - n.px; vy += n.y - n.py; }
  c.x = cx / N.length; c.y = cy / N.length;
  c.vx = vx / N.length; c.vy = vy / N.length;
  c.r = targetR;
  if (Math.hypot(c.vx, c.vy) > 0.05) c.heading = Math.atan2(c.vy, c.vx);
}
function rebuildCellNodes(c) {
  const N = CELL_RULES.nodes, r = cellRadius(c.mass);
  c.nodes = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const nx = c.x + Math.cos(a) * r, ny = c.y + Math.sin(a) * r;
    c.nodes.push({ x: nx, y: ny, px: nx - c.vx, py: ny - c.vy });
  }
  c.r = r;
}
function translateCell(c, dx, dy) {
  for (const n of c.nodes) { n.x += dx; n.y += dy; n.px += dx; n.py += dy; }
  c.x += dx; c.y += dy;
}

/* Eating is where mass comes from, and for the player's cell
   it is also where evolution points come from: every evoStep
   of mass gained banks a point. */
function gainCellMass(c, amt) {
  if (!(amt > 0)) return;
  c.mass += amt;
  c.r = cellRadius(c.mass);
  if (c.player) {
    cellMeta.evoProgress += amt;
    while (cellMeta.evoProgress >= CELL_RULES.evoStep) { cellMeta.evoProgress -= CELL_RULES.evoStep; cellMeta.evo++; }
  }
}
function cellConsumeFood(c, f) {
  const st = cellStats(c);
  gainCellMass(c, f.value * 0.55 * st.eff);
  c.energy = Math.min(100, c.energy + (f.kind === "protein" ? 13 : 9) * st.eff);
}
/* The AI mind, such as it is: flee what can eat you and what
   can poison you; otherwise hunt or graze by the diet your
   build gave you; otherwise wander the currents. One mercy of
   the medium: nothing here hunts the player's cell on purpose,
   though teeth still answer teeth on contact. */
function thinkCell(c, dt) {
  const st = cellStats(c);
  const accel = st.speed * 0.0019;
  let threat = null, threatD = 1e9;
  for (const o of cells) {
    if (o === c || o.bound) continue;
    const d = Math.hypot(o.x - c.x, o.y - c.y);
    if (d < CELL_RULES.senseR && o.mass > c.mass * CELL_RULES.biteRatio && cellStats(o).diet !== "herbivore" && d < threatD) { threat = o; threatD = d; }
  }
  for (const t of cellToxins) {
    const d = Math.hypot(t.x - c.x, t.y - c.y) - t.r;
    if (d < 60 && d < threatD) { threat = t; threatD = d; }
  }
  if (threat) {
    const d = Math.max(8, Math.hypot(c.x - threat.x, c.y - threat.y));
    return { ax: (c.x - threat.x) / d * accel * 1.35, ay: (c.y - threat.y) / d * accel * 1.35 };
  }
  let target = null, bestD = CELL_RULES.senseR;
  if (st.diet !== "herbivore") {
    for (const o of cells) {
      if (o === c || o.bound || o.player) continue;
      const d = Math.hypot(o.x - c.x, o.y - c.y);
      if (d < bestD && (c.mass >= o.mass * CELL_RULES.biteRatio || (st.bite > 2.2 && c.mass >= o.mass / CELL_RULES.jawRatio))) { target = o; bestD = d; }
    }
  }
  if (!target) {
    for (const f of cellFood) {
      if (st.diet === "carnivore" && f.kind === "plant") continue;
      const d = Math.hypot(f.x - c.x, f.y - c.y);
      if (d < bestD) { target = f; bestD = d; }
    }
  }
  if (target) {
    const d = Math.max(4, Math.hypot(target.x - c.x, target.y - c.y));
    return { ax: (target.x - c.x) / d * accel, ay: (target.y - c.y) / d * accel };
  }
  c.wanderT -= dt;
  if (c.wanderT <= 0) { c.wanderT = 90 + cellRand() * 160; c.heading = cellRand() * 6.28; }
  return { ax: Math.cos(c.heading) * accel * 0.4, ay: Math.sin(c.heading) * accel * 0.4 };
}
function cellBite(att, def) {
  if (att.biteCool > 0 || def.bound) return 0;
  const st = cellStats(att), dst = cellStats(def);
  if (st.diet === "herbivore" && !(att.org.jaw > 0)) return 0;
  const ratio = att.mass / Math.max(1, def.mass);
  const engulf = ratio >= CELL_RULES.biteRatio;
  const jawBite = (att.org.jaw || 0) > 0 && ratio >= 1 / CELL_RULES.jawRatio && ratio < CELL_RULES.biteRatio;
  if (!engulf && !jawBite) return 0;
  const chunk = Math.min(st.bite * (engulf ? 1 : 0.55), Math.max(0, def.mass - CELL_RULES.minMass * 0.5));
  if (chunk <= 0) return 0;
  def.mass -= chunk;
  def.r = cellRadius(def.mass);
  def.health -= chunk * 1.4 * (1 - dst.resist);
  att.biteCool = 26;
  gainCellMass(att, chunk * 0.7);
  att.energy = Math.min(100, att.energy + chunk * 0.9 * st.eff);
  if (dst.spike > 0) att.health -= dst.spike * chunk * 0.35 * (1 - st.resist);
  return chunk;
}
function divideCell(c) {
  if (cells.length >= CELL_RULES.maxCells) return null;
  const half = c.mass * 0.47;
  c.mass = half;
  c.energy *= 0.85;
  const orgA = freshOrg(), orgB = freshOrg();
  for (const o of ORGANELLES) { const n = (c.org && c.org[o.id]) || 0; orgB[o.id] = Math.floor(n / 2); orgA[o.id] = n - orgB[o.id]; }
  c.org = orgA;
  const a = cellRand() * 6.28;
  const d = makeCell(c.x + Math.cos(a) * c.r * 1.5, c.y + Math.sin(a) * c.r * 1.5,
    { mass: half, org: orgB, hue: c.hue, energy: c.energy * 0.8 });
  d.divideCool = 240;
  c.divideCool = 240;
  cells.push(d);
  rebuildCellNodes(c);
  return d;
}
/* The Story division: at the multicellular threshold the
   daughters do not swim away. They stay, bound to the parent,
   and the count of them is the colony. */
function bindDaughters(c) {
  c.mass *= 0.78;
  c.colony = (c.colony || 0) + 2;
  c.divideCool = 200;
  for (let k = 0; k < 2; k++) {
    const d = spawnCell(c.x + (cellRand() - 0.5) * c.r, c.y + (cellRand() - 0.5) * c.r,
      { mass: 6, org: freshOrg(), hue: c.hue, bound: true });
    if (d) { d.parentId = c.id; d.slot = (c.colony - 2) + k; }
  }
  rebuildCellNodes(c);
  showToast("Division, and the daughters stay. The colony is " + c.colony + " strong.");
  return c.colony;
}
function killCell(c) {
  const i = cells.indexOf(c);
  if (i === -1) return;
  cells.splice(i, 1);
  // What a cell was becomes what the water eats next.
  const bits = 3 + Math.floor(c.mass / 9);
  for (let k = 0; k < bits; k++) {
    const a = cellRand() * 6.28, d = cellRand() * c.r;
    spawnCellFood(k % 3 === 2 && (c.org && c.org.chloroplast > 0) ? "plant" : "protein",
      c.x + Math.cos(a) * d, c.y + Math.sin(a) * d);
  }
  flashes.push({ x: c.x, y: c.y, r: c.r + 4, life: 0.9 });
  for (const o of cells) if (o.bound && o.parentId === c.id) { o.bound = false; o.parentId = null; }
  if (c.player) {
    cellMeta.respawnT = 150;
    showToast("Your cell bursts. The water keeps your points; a new cell is already budding.");
  }
}
function stepOneCell(c, dt) {
  const st = cellStats(c);
  c.age += dt;
  if (c.divideCool > 0) c.divideCool -= dt;
  if (c.biteCool > 0) c.biteCool -= dt;
  let ax = 0, ay = 0;
  if (c.bound) {
    const parent = cells.find(o => o.id === c.parentId);
    if (!parent) { c.bound = false; c.parentId = null; }
    else {
      const slot = (c.slot || 0) * 2.4 + frame * 0.004;
      ax = (parent.x + Math.cos(slot) * (parent.r + c.r * 0.7) - c.x) * 0.004;
      ay = (parent.y + Math.sin(slot) * (parent.r + c.r * 0.7) - c.y) * 0.004;
    }
  } else if (isPossessed(c)) {
    // Possession (v22): the player swims this cell; metabolism,
    // feeding, and division below all still run.
    const iv = possInputVec();
    ax = iv.x * st.speed * 0.0019; ay = iv.y * st.speed * 0.0019;
  } else if (c.player) {
    if (cellPointer) {
      const dx = cellPointer.x - c.x, dy = cellPointer.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) { const s = st.speed * 0.0019; ax = dx / d * s; ay = dy / d * s; }
    }
  } else {
    const a = thinkCell(c, dt);
    ax = a.ax; ay = a.ay;
  }
  stepCellBody(c, dt, ax, ay);
  if (c.bound) return;
  // The feeding current, then the meal itself.
  for (const f of [...cellFood]) {
    const d = Math.hypot(f.x - c.x, f.y - c.y);
    if (d < c.r + f.r + 2) { cellConsumeFood(c, f); cellFood.splice(cellFood.indexOf(f), 1); }
    else if (st.feedPull > 0 && d > 1 && d < c.r + st.feedR) {
      const pull = st.feedPull * 0.0035 * (1 - d / (c.r + st.feedR)) * dt;
      f.vx += (c.x - f.x) / d * pull; f.vy += (c.y - f.y) / d * pull;
    }
  }
  // Photosynthesis: only under a real sun.
  const sol = getSol();
  if (st.photo > 0 && sol > 30) {
    const g = st.photo * (sol - 30) / 70;
    c.energy = Math.min(100, c.energy + g * 0.06 * dt);
    gainCellMass(c, g * 0.006 * dt);
  }
  // The burn: moving costs, size costs, mitochondria forgive.
  const speedRatio = Math.min(1, Math.hypot(c.vx, c.vy) / 0.9);
  c.energy -= (0.030 + speedRatio * 0.035 + c.mass * 0.0003) * st.drain * dt;
  if (c.energy < -st.storage) { c.energy = -st.storage; c.health -= 0.30 * dt; }
  else if (c.energy > 40 && c.health < 100) c.health = Math.min(100, c.health + 0.10 * dt);
  // Toxin clouds burn whatever membrane sits in them.
  for (const t of cellToxins) {
    const d = Math.hypot(t.x - c.x, t.y - c.y);
    const reach = t.r + c.r * 0.5;
    if (d < reach) c.health -= CELL_RULES.toxinDps * t.strength * (1 - d / reach) * (1 - st.resist) * 0.055 * dt;
  }
  // Division, free or bound by the story being told. In the
  // Story's Cellular chapter ANY cell binds its daughters into
  // a colony (v22 correction): the threshold is a property of
  // the water, not of the player's cell.
  if (c.mass >= CELL_RULES.divideMass && c.energy >= CELL_RULES.divideEnergy && c.divideCool <= 0) {
    if (storyMode && story.phase === 4 && !(story.cellular && story.cellular.complete) && c.mass >= CELL_RULES.multiMass) bindDaughters(c);
    else divideCell(c);
  }
}
function stepCellPairs(dt) {
  for (let i = 0; i < cells.length; i++) {
    const a = cells[i];
    for (let j = i + 1; j < cells.length; j++) {
      const b = cells[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      const minD = (a.r + b.r) * 0.82;
      if (d < minD) {
        // Soft bodies press apart; the lighter cell gives more.
        const push = minD - d, ux = dx / d, uy = dy / d;
        const wa = b.mass / (a.mass + b.mass), wb = a.mass / (a.mass + b.mass);
        translateCell(a, -ux * push * wa, -uy * push * wa);
        translateCell(b, ux * push * wb, uy * push * wb);
      }
      if (d < a.r + b.r) {
        cellBite(a, b); cellBite(b, a);
        const sa = cellStats(a), sb = cellStats(b);
        if (sa.spike > 0 && !b.bound) b.health -= sa.spike * 0.045 * dt * (1 - sb.resist);
        if (sb.spike > 0 && !a.bound) a.health -= sb.spike * 0.045 * dt * (1 - sa.resist);
      }
    }
  }
}
function wrapCellPoint(e) {
  if (e.x < -10) e.x = W + 10; if (e.x > W + 10) e.x = -10;
  if (e.y < -10) e.y = H + 10; if (e.y > H + 10) e.y = -10;
}
function stepCellular(dt) {
  const ts = parseFloat(ui.timescale.value) || 1;
  dt = dt * ts;
  cellMeta.gustX *= Math.pow(0.94, dt); cellMeta.gustY *= Math.pow(0.94, dt);
  cellMeta.ambientT -= dt;
  if (cellMeta.ambientT <= 0) {
    cellMeta.ambientT = 26;
    if (cellFood.length < CELL_RULES.foodTarget) spawnCellFood(cellRand() < 0.62 ? "plant" : "protein", cellRand() * W, cellRand() * H);
    if (cellToxins.length < CELL_RULES.toxinTarget) spawnCellToxin(cellRand() * W, cellRand() * H);
  }
  for (const f of cellFood) {
    const fl = cellFlowAt(f.x, f.y);
    f.vx = f.vx * 0.96 + fl.x * 2.2; f.vy = f.vy * 0.96 + fl.y * 2.2;
    f.x += f.vx * dt; f.y += f.vy * dt;
    wrapCellPoint(f);
  }
  for (const t of cellToxins) {
    const fl = cellFlowAt(t.x, t.y);
    t.x += fl.x * 1.4 * dt; t.y += fl.y * 1.4 * dt;
    t.age += dt;
    wrapCellPoint(t);
  }
  cellToxins = cellToxins.filter(t => t.age < 5400);
  // Death is a pause here, never an ending: the water buds a
  // fresh cell for the player, points and all.
  if (!playerCell() && cellMeta.seeded) {
    if (cellMeta.respawnT > 0) cellMeta.respawnT -= dt;
    if (cellMeta.respawnT <= 0) {
      spawnCell(W / 2 + (cellRand() - 0.5) * 160, H / 2 + (cellRand() - 0.5) * 160,
        { player: true, org: Object.assign(freshOrg(), { cilia: 1 }) });
    }
  }
  for (const c of [...cells]) stepOneCell(c, dt);
  stepCellPairs(dt);
  for (const c of [...cells]) if (c.health <= 0 || c.mass < CELL_RULES.minMass) killCell(c);
}
/* Test and editor steering: hold a destination for your cell. */
function steerPlayerCell(p, dt) {
  const pc = playerCell();
  if (!pc) return null;
  cellPointer = { x: p.x, y: p.y };
  stepOneCell(pc, dt || 1);
  return pc;
}
/* Gust in the water pushes the medium itself: the flow field
   gains a current that decays, and everything floating answers. */
function gustCellular(p, dvx, dvy) {
  const R = gustRadius();
  cellMeta.gustX = Math.max(-0.05, Math.min(0.05, cellMeta.gustX + dvx * 0.004));
  cellMeta.gustY = Math.max(-0.05, Math.min(0.05, cellMeta.gustY + dvy * 0.004));
  for (const c of cells) {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < R) { const f = (1 - d / R) * 0.09 / Math.sqrt(c.mass || 1); entityImpulse(c, dvx * f * 10, dvy * f * 10); }
  }
  for (const f of cellFood) {
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    if (d < R) { const k = (1 - d / R) * 0.09; f.vx += dvx * k; f.vy += dvy * k; }
  }
  return { gustX: cellMeta.gustX, gustY: cellMeta.gustY };
}

/* ---------- The Cell Editor ----------
   An overlay of one's own, like the Workshop and the
   Accelerator: the player's cell, taken apart on the page, and
   evolution points spent on the parts. Removal is free and
   unrefunded; what was evolved stays evolved on the record. */
function syncCellUI() {
  const grp = document.getElementById("cellEditorGrp");
  if (grp) grp.style.display = view === "cellular" ? "" : "none";
  if (view !== "cellular") closeCellEditor();
}
function openCellEditor() {
  if (view !== "cellular") return;
  const ov = document.getElementById("cellOverlay");
  if (ov) ov.classList.add("open");
  renderCellEditor();
}
function closeCellEditor() {
  const ov = document.getElementById("cellOverlay");
  if (ov) ov.classList.remove("open");
}
function addOrganelle(id) {
  const pc = playerCell();
  const def = ORGANELLE_BY_ID[id];
  if (!pc || !def) return { ok: false, reason: "No living cell to evolve." };
  if ((pc.org[id] || 0) >= ORG_CAP) return { ok: false, reason: def.name + " is at its most." };
  if (cellMeta.evo < def.cost) return { ok: false, reason: "Not enough evolution points. Eat, grow, and the points come." };
  cellMeta.evo -= def.cost;
  pc.org[id] = (pc.org[id] || 0) + 1;
  cellMeta.evolved++;
  renderCellEditor();
  return { ok: true, count: pc.org[id] };
}
function removeOrganelle(id) {
  const pc = playerCell();
  const def = ORGANELLE_BY_ID[id];
  if (!pc || !def || !(pc.org[id] > 0)) return { ok: false };
  pc.org[id]--;
  renderCellEditor();
  return { ok: true, count: pc.org[id] };
}
function cellEditorHTML() {
  const pc = playerCell();
  if (!pc) return "<p style='color:var(--muted);font-size:13px'>No living cell right now. The water will bud another; your points are kept.</p>";
  const st = cellStats(pc);
  let h = "<p style='color:var(--muted);font-size:13px;margin:0 0 6px'>Evolution points: <b style='color:var(--gold)'>" + cellMeta.evo +
    "</b> - Mass " + Math.round(pc.mass) + " - Diet: " + st.diet + " - Swim " + Math.round(st.speed) + "</p>";
  // The build's stat strip (v22, GUI pass 4.9): the diet is an
  // emergent property, and the strip says so, with the numbers
  // the current build actually produces.
  h += "<p style='color:var(--cyan);font-size:12px;margin:0 0 8px'>Your build: feed reach " + Math.round(st.feedR) +
    ", bite " + st.bite.toFixed(1) + ", spike " + st.spike.toFixed(1) + ", storage " + Math.round(st.storage) +
    ", toxin resistance " + Math.round(st.resist * 100) + "%, burn x" + st.drain.toFixed(2) +
    ". Diet emerges from the build: <b>" + st.diet + "</b>.</p>";
  // Stat cards (v22, GUI pass 4.9): each organelle is a card
  // carrying its blurb AND the stat effect it has right now.
  const fx = {
    flagellum: "swim speed " + Math.round(st.speed),
    cilia: "feeding reach " + Math.round(st.feedR) + ", pull " + st.feedPull.toFixed(0),
    chloroplast: "photosynthesis x" + st.photo.toFixed(1),
    mitochondria: "conversion x" + st.eff.toFixed(1) + ", burn x" + st.drain.toFixed(2),
    spike: "contact damage " + st.spike.toFixed(1),
    jaw: "bite " + st.bite.toFixed(1),
    vacuole: "energy storage " + Math.round(st.storage),
    membrane: "toxin resistance " + Math.round(st.resist * 100) + "%"
  };
  for (const o of ORGANELLES) {
    const n = pc.org[o.id] || 0;
    h += "<div class='cell-row cell-card'><span class='cr-name'>" + o.name + "</span><span class='cr-blurb'>" + o.blurb + "</span>" +
      "<span class='cr-stats'>" + (fx[o.id] || "") + "</span>" +
      "<span class='cr-count'>x" + n + " - " + o.cost + " pt</span>" +
      "<button type='button' data-org-add='" + o.id + "'>+</button><button type='button' data-org-remove='" + o.id + "'>-</button></div>";
  }
  return h;
}
function renderCellEditor() {
  const box = document.getElementById("cellOrgans");
  if (box) box.innerHTML = cellEditorHTML();
  const info = document.getElementById("cellInfo");
  if (info) info.textContent = playerCell()
    ? "Your cell, taken apart on the page. What you bolt on, it becomes. Removal is free; the points are not refunded."
    : "No living cell right now.";
}

/* ---------- The Cellular chapter's end, and its legacy ----------
   Emergence is recorded inside story.cellular: no checkpoint
   of its own, no renumbering. The legacy is what the water
   taught the organism, and the Macro life systems read it:
   niche claims come sooner for the niches the legacy leans
   toward, and a photosynthesizer's world germinates stranger
   plants. */
function evalCellularGoal(dt) {
  if (!storyMode || story.phase !== 4 || (story.cellular && story.cellular.complete)) return null;
  // Hayden's correction (v22): emergence is not the player's
  // cell alone. ANY cell in the water that binds a colony of
  // the required size completes the chapter, and the legacy
  // reads the winning cell's build. The player's cell is one
  // cell among many.
  for (const c of cells) {
    if ((c.colony || 0) < CELL_RULES.colonyNeed) continue;
    const total = cellOrgTotal(c);
    const evolved = c.player ? total - 1 : total;   // the starter cilium is a birthright, not an evolution
    if (evolved >= 2) return completeCellularPhase(c);
  }
  return null;
}
function completeCellularPhase(winner) {
  const pc = winner || playerCell();
  const C = story.cellular;
  C.complete = true; C.emerged = true;
  C.diet = pc ? cellDiet(pc) : "omnivore";
  C.organelles = pc ? Math.max(0, pc.player ? cellOrgTotal(pc) - 1 : cellOrgTotal(pc)) : 0;
  C.photosynthesis = pc ? (pc.org.chloroplast || 0) > 0 : false;
  C.winnerWasPlayer = !!(pc && pc.player);
  persistStory();
  showToast("Emergence. What was one cell is now a creature of many, and it crawls toward the light.");
  updateStoryCard();
  // The phase view for Phase 4 is the land now. The organism
  // comes with it: the First Life of this world is the thing
  // the water made.
  enterStoryPhase();
  const org = spawnCreature(W / 2, "A");
  if (org) showToast("It looks around. It is alive, and it is hungry.");
  return C;
}
function cellularLegacy() {
  if (typeof story !== "undefined" && story && story.cellular && story.cellular.complete) return story.cellular;
  return null;
}
function cellularLegacyPhoto() { const L = cellularLegacy(); return !!(L && L.photosynthesis); }
/* Pure: how much sooner a niche's claim lands on a world whose
   first organism lived this way. 1 means the legacy says
   nothing about it. */
function nicheBiasFor(id) {
  const L = cellularLegacy();
  if (!L) return 1;
  if (L.diet === "carnivore") return id === "apex" ? 2.2 : id === "scavenger" ? 1.5 : 1;
  if (L.diet === "herbivore") return id === "grazer" ? 2.0 : id === "drinker" ? 1.6 : 1;
  return 1.25;
}

/* ---------- Drawing the medium ---------- */
function drawCellOrgans(c) {
  const o = c.org || freshOrg();
  const ink = "rgba(12,26,20,0.85)";
  // Chloroplasts: green suns in the body.
  for (let k = 0; k < (o.chloroplast || 0); k++) {
    const a = c.seed + k * 2.3;
    ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * c.r * 0.52, c.y + Math.sin(a) * c.r * 0.52, 3.2, 0, 6.29);
    ctx.fillStyle = "#2fae4e"; ctx.fill();
  }
  // Mitochondria: amber beans.
  for (let k = 0; k < (o.mitochondria || 0); k++) {
    const a = c.seed + 1.1 + k * 2.9;
    ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * c.r * 0.6, c.y + Math.sin(a) * c.r * 0.6, 2.4, 0, 6.29);
    ctx.fillStyle = "#e08a3c"; ctx.fill();
  }
  // Vacuole: one pale reservoir.
  if (o.vacuole > 0) {
    ctx.beginPath(); ctx.arc(c.x - c.r * 0.3, c.y + c.r * 0.28, c.r * 0.26, 0, 6.29);
    ctx.fillStyle = "rgba(220,245,255,0.35)"; ctx.fill();
  }
  // Cilia: a fringe that never sits still.
  if (o.cilia > 0) {
    ctx.strokeStyle = ink; ctx.lineWidth = 1;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * 6.28 + frame * 0.05;
      ctx.beginPath();
      ctx.moveTo(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r);
      ctx.lineTo(c.x + Math.cos(a) * (c.r + 3.4), c.y + Math.sin(a) * (c.r + 3.4));
      ctx.stroke();
    }
  }
  // Spikes: the rim grows teeth.
  if (o.spike > 0) {
    ctx.fillStyle = ink;
    const n = 5 + o.spike * 2;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.28 + c.seed;
      const bx = c.x + Math.cos(a) * c.r, by = c.y + Math.sin(a) * c.r;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a - 0.16) * 3, by + Math.sin(a - 0.16) * 3);
      ctx.lineTo(c.x + Math.cos(a) * (c.r + 6), c.y + Math.sin(a) * (c.r + 6));
      ctx.lineTo(bx + Math.cos(a + 0.16) * 3, by + Math.sin(a + 0.16) * 3);
      ctx.closePath(); ctx.fill();
    }
  }
  // Jaw: a wedge at the heading.
  if (o.jaw > 0) {
    const a = c.heading;
    ctx.beginPath();
    ctx.moveTo(c.x + Math.cos(a - 0.5) * c.r * 0.92, c.y + Math.sin(a - 0.5) * c.r * 0.92);
    ctx.lineTo(c.x + Math.cos(a) * (c.r + 5), c.y + Math.sin(a) * (c.r + 5));
    ctx.lineTo(c.x + Math.cos(a + 0.5) * c.r * 0.92, c.y + Math.sin(a + 0.5) * c.r * 0.92);
    ctx.closePath(); ctx.fillStyle = "#f2f2f2"; ctx.fill();
  }
  // Flagellum: a tail that writes the swim behind the cell.
  if (o.flagellum > 0) {
    ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
    ctx.beginPath();
    const bx = c.x - Math.cos(c.heading) * c.r, by = c.y - Math.sin(c.heading) * c.r;
    ctx.moveTo(bx, by);
    for (let k = 1; k <= 4; k++) {
      const t = k / 4, wob = Math.sin(frame * 0.35 - t * 5) * 3.4 * t;
      ctx.lineTo(bx - Math.cos(c.heading) * t * (8 + o.flagellum * 3) - Math.sin(c.heading) * wob,
                 by - Math.sin(c.heading) * t * (8 + o.flagellum * 3) + Math.cos(c.heading) * wob);
    }
    ctx.stroke();
  }
  // Tough membrane: a second skin line inside the first.
  if (o.membrane > 0) {
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 0.86, 0, 6.29);
    ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
  }
}
function drawCell(c) {
  const wash = c.player ? { ghosted: false, alpha: 1, color: null } : densityWash(c, "cellular");
  ctx.save();
  const base = c.player ? "#ffd166" : "hsl(" + Math.round(c.hue) + ",55%,62%)";
  const fill = wash.ghosted && wash.color ? wash.color : base;
  const N = c.nodes;
  ctx.beginPath();
  ctx.moveTo((N[N.length - 1].x + N[0].x) / 2, (N[N.length - 1].y + N[0].y) / 2);
  for (let i = 0; i < N.length; i++) {
    const n = N[i], nx = N[(i + 1) % N.length];
    ctx.quadraticCurveTo(n.x, n.y, (n.x + nx.x) / 2, (n.y + nx.y) / 2);
  }
  ctx.closePath();
  ctx.globalAlpha = (wash.ghosted ? wash.alpha : 1) * 0.30;
  ctx.fillStyle = fill; ctx.fill();
  ctx.globalAlpha = wash.ghosted ? wash.alpha : 1;
  ctx.strokeStyle = fill; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 0.34, 0, 6.29);
  ctx.fillStyle = "rgba(10,20,16,0.55)"; ctx.fill();
  ctx.strokeStyle = fill; ctx.lineWidth = 1; ctx.stroke();
  drawCellOrgans(c);
  if (c.player) {
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r + 5 + Math.sin(frame * 0.08) * 1.4, 0, 6.29);
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 1.6; ctx.stroke();
  }
  if (ui.labels.checked) {
    ctx.fillStyle = "#eafff2"; ctx.font = "10px system-ui"; ctx.textAlign = "center";
    ctx.fillText(c.player ? "Your cell" : cellDiet(c), c.x, c.y - c.r - 7);
  }
  ctx.restore();
}
function drawCellular() {
  drawBackground("cellular");
  beginCamera("cellular");
  // Motes on the current: seeded specks, drifting with the frame.
  ctx.fillStyle = "rgba(220,255,235,0.20)";
  for (let k = 0; k < 42; k++) {
    const mx = (hash01("cmx" + k) * W + frame * (0.1 + hash01("cmf" + k) * 0.25)) % W;
    const my = (hash01("cmy" + k) * H + Math.sin(frame * 0.01 + k) * 5 + H) % H;
    ctx.beginPath(); ctx.arc(mx, my, 1.1, 0, 6.29); ctx.fill();
  }
  for (const t of cellToxins) {
    const g = ctx.createRadialGradient(t.x, t.y, 2, t.x, t.y, t.r);
    g.addColorStop(0, "rgba(179,136,255,0.40)");
    g.addColorStop(1, "rgba(179,136,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 6.29); ctx.fill();
  }
  for (const f of cellFood) {
    const w = densityWash(f, "cellular");
    ctx.globalAlpha = w.ghosted ? w.alpha : 0.92;
    ctx.fillStyle = w.ghosted ? w.color : f.color;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const c of cells) drawCell(c);
  drawFlashes();
  endCamera();
}

/* The living medium's bank (v20), registered like the
   Planetary bank: what the Brush lays down in the water. */
BANK.cellular = [
  { id: "cellplant", name: "Plant Matter", cat: "Food", glyph: "Pm", color: "#57d977", type: "cellplant", desc: "Green food on the currents. Everything eats it; chloroplasts make it." },
  { id: "cellprotein", name: "Protein Bit", cat: "Food", glyph: "Pr", color: "#e0a35e", type: "cellprotein", desc: "Richer food: more mass, more energy, the leavings of dead things." },
  { id: "celltoxin", name: "Toxin", cat: "Hazards", glyph: "Tx", color: "#b388ff", type: "celltoxin", desc: "A poison cloud. Membranes burn in it; tough ones burn slower." },
  { id: "cellspawn", name: "Cell", cat: "Life", glyph: "Ce", color: "#1fe2ff", type: "cellspawn", desc: "A wild cell, dropped into the medium with a build of its own." },
  { id: "gust", name: "Gust", cat: "Tools", glyph: "Gu", color: "#7bf1ff", kind: "tool", tool: "gust", desc: "Drag to stir the medium: a current that pushes cells and food alike." },
  { id: "eraser", name: "Eraser", cat: "Tools", glyph: "Er", color: "#ff9d9d", kind: "tool", tool: "eraser", desc: "Removes what it touches. Your own cell refuses, politely but firmly." }
];
BANK_CATS.cellular = ["All", "Food", "Hazards", "Life", "Tools"];

/* Wiring for the new controls (v20): the Tool dropdown, the
   Cell Editor's buttons, and the G key that cycles the hand. */
const toolSelEl = document.getElementById("toolSel");
if (toolSelEl) toolSelEl.addEventListener("change", () => {
  const t = setTool(view, toolSelEl.value);
  if (t) showToast("Tool: " + TOOL_DEFS[t].name);
});
const cellEditorBtnEl = document.getElementById("cellEditorBtn");
if (cellEditorBtnEl) cellEditorBtnEl.addEventListener("click", openCellEditor);
const cellExitEl = document.getElementById("cellExit");
if (cellExitEl) cellExitEl.addEventListener("click", closeCellEditor);
const cellOrgansEl = document.getElementById("cellOrgans");
if (cellOrgansEl) cellOrgansEl.addEventListener("click", e => {
  const add = e.target && e.target.dataset ? e.target.dataset.orgAdd : null;
  const rem = e.target && e.target.dataset ? e.target.dataset.orgRemove : null;
  if (add) { const r = addOrganelle(add); if (!r.ok && r.reason) showToast(r.reason); }
  else if (rem) removeOrganelle(rem);
});
document.addEventListener("keydown", e => {
  const tag = (e.target && e.target.tagName) || "";
  if ((e.key === "g" || e.key === "G") && !/INPUT|TEXTAREA|SELECT/.test(tag)) {
    const gv = document.getElementById("gameView");
    if (!gv || gv.style.display !== "flex") return;
    if (view === "accelerator" || view === "workshop") return;
    const t = cycleTool(view);
    if (t) showToast("Tool: " + TOOL_DEFS[t].name);
  }
});

/* ---------- Drag navigation (v20) ----------
   Every view can be panned, three ways in: the Navigate tool
   from the Tool dropdown, a held Space or the middle mouse
   button borrowing the hand from any tool, and a two-finger
   touch drag (which rides the pinch gesture's anchor math from
   v15, so it pans as the fingers travel together and zooms as
   they spread). The small views and Planetary pan their camera
   (a pan offset beside the zoom focus, read by every mapping);
   Macro pans its plane scroll horizontally, the bottom slider
   following both ways, plus a modest vertical offset. A pan
   keeps a little of its speed on release and settles; the
   bounds are generous but finite, soft at the edge, and the
   double-click reset brings pan and zoom home together. */
let spaceHeld = false;
function setSpaceHeld(b) { spaceHeld = !!b; syncNavCursor(); return spaceHeld; }
function getSpaceHeld() { return spaceHeld; }
function isPanPointer(e) {
  if (e && e.button === 1) return true;
  if (spaceHeld) return true;
  return typeof activeTool === "function" && activeTool() === "navigate";
}
function syncNavCursor() {
  if (!canvas || !canvas.style) return;
  canvas.style.cursor = (drag && drag.mode === "pan") ? "grabbing"
    : (spaceHeld || (typeof activeTool === "function" && activeTool() === "navigate")) ? "grab" : "";
}
const PAN_BOUND_X = () => W * 1.1, PAN_BOUND_Y = () => H * 1.1;
const MACRO_PAN_Y_MAX = 140;
function softClampPan(c) {
  const bx = PAN_BOUND_X(), by = PAN_BOUND_Y();
  if (c.px > bx) c.px = bx + (c.px - bx) * 0.4;
  if (c.px < -bx) c.px = -bx + (c.px + bx) * 0.4;
  if (c.py > by) c.py = by + (c.py - by) * 0.4;
  if (c.py < -by) c.py = -by + (c.py + by) * 0.4;
  const hx = bx * 1.5, hy = by * 1.5;
  c.px = Math.max(-hx, Math.min(hx, c.px));
  c.py = Math.max(-hy, Math.min(hy, c.py));
}
/* Pan a view by a pointer delta in screen px. The world follows
   the pointer: content moves WITH the drag, in every view. */
function panBy(v, dx, dy) {
  v = v || view;
  if (v === "macro") {
    const s = camOf("macro").scale;
    macroScrollX -= dx / s;
    clampMacroScroll();
    macroPanY = Math.max(-MACRO_PAN_Y_MAX, Math.min(MACRO_PAN_Y_MAX, macroPanY + dy / s));
    syncPlaneSlider();
    return navPanState("macro");
  }
  const c = camOf(v);
  const s = c.scale || 1;
  c.px = (c.px || 0) + dx / s;
  c.py = (c.py || 0) + dy / s;
  softClampPan(c);
  return navPanState(v);
}
function navPanState(v) {
  v = v || view;
  if (v === "macro") return { x: macroScrollX, y: macroPanY };
  const c = camOf(v);
  return { x: c.px || 0, y: c.py || 0 };
}
function panFling(v, vx, vy) {
  v = v || view;
  if (v === "macro") { macroPanVelX = vx || 0; macroPanVelY = vy || 0; return; }
  const c = camOf(v);
  c.pvx = vx || 0; c.pvy = vy || 0;
}
function navVelocity(v) {
  v = v || view;
  if (v === "macro") return { x: macroPanVelX, y: macroPanVelY };
  const c = camOf(v);
  return { x: c.pvx || 0, y: c.pvy || 0 };
}
/* The pan's afterlife: a damped fling, stepped by the main
   loop for the view on screen. */
function stepNavInertia(dt) {
  const v = view;
  if (v === "accelerator" || v === "workshop") return;
  const vel = navVelocity(v);
  if (Math.abs(vel.x) <= 0.02 && Math.abs(vel.y) <= 0.02) return;
  panBy(v, vel.x * dt, vel.y * dt);
  const d = Math.pow(0.90, dt);
  panFling(v, vel.x * d, vel.y * d);
}
function clearPan(v) {
  v = v || view;
  if (v === "macro") { macroPanY = 0; macroPanVelX = 0; macroPanVelY = 0; return navPanState("macro"); }
  const c = camOf(v);
  c.px = 0; c.py = 0; c.pvx = 0; c.pvy = 0;
  return navPanState(v);
}
document.addEventListener("keydown", e => {
  if (e.code !== "Space" && e.key !== " ") return;
  const tag = (e.target && e.target.tagName) || "";
  if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
  const gv = document.getElementById("gameView");
  if (!gv || gv.style.display !== "flex") return;
  if (!spaceHeld && e.preventDefault) e.preventDefault();
  setSpaceHeld(true);
});
document.addEventListener("keyup", e => {
  if (e.code !== "Space" && e.key !== " ") return;
  setSpaceHeld(false);
});
syncToolUI();
syncCellUI();


/* ============================================================
   v22 (1.21.0-gen1): The Generator Build.
   Species are generated, not hand-placed: creature genomes and
   plant trait vectors roll from a seeded foundation (vendored
   alea + simplex-noise), vegetation grows by a vendored
   L-system (lindenmayer), civ hulls bake through an adapted
   pixelship pipeline, and the player can take possession of a
   cell, a creature, a sentient, or a ship and drive it in
   Resume, Mission, or Free Play mode. Also here: the Field
   Guide, the two-layer Achievement Explorer, the Design
   Studio's four-channel paint mode, Cell Editor stat cards
   (in cellEditorHTML above), and the Cellular correction:
   ANY cell that binds the colony completes the chapter (the
   evalCellularGoal rewrite above).
   ============================================================ */

/* ---------- Workstream A: the seeded foundation ----------
   Adapters over the vendored files in vendor/ (see
   vendor/VENDOR.md). New generator code seeds from here;
   existing systems keep their own streams (the Drake mulberry,
   the cell FNV stream) so their suites stay stable. */
function genAlea(seedStr) {
  // The vendored UMD publishes the factory as `Alea` in the
  // browser and as module.exports in Node.
  const lib = typeof alea !== "undefined" ? alea
    : typeof Alea !== "undefined" ? Alea
    : (typeof module !== "undefined" && module.exports ? (() => { try { return require("../vendor/alea.js"); } catch (e) { return null; } })() : null);
  if (lib) return lib(String(seedStr));
  // Fallback (should never run): the game's own FNV stream.
  return drakeSeededRng("gen:" + seedStr);
}
function genNoise2D(seedStr) {
  let lib = null;
  if (typeof SimplexNoiseLib !== "undefined") lib = SimplexNoiseLib;
  else if (typeof module !== "undefined" && module.exports) { try { lib = require("../vendor/simplex-noise.js"); } catch (e) { lib = null; } }
  if (lib && lib.createNoise2D) return lib.createNoise2D(genAlea("noise:" + seedStr));
  const rng = genAlea("noise:" + seedStr);
  return (x, y) => Math.sin(x * 12.9898 + y * 78.233 + rng() * 0.0001) * 0.5;
}
/* The L-system adapter: productions are arrays of alternative
   strings. The vendored engine does not roll dice among
   alternatives (a list yields its first valid entry), so the
   adapter hands it FUNCTION productions that choose among the
   alternatives on our alea stream: the threading is real, and
   a growth string is a pure function of its seed. */
function genLSystemRun(seedStr, axiom, productions, iterations) {
  const rng = genAlea(seedStr);
  const LS = typeof LSystem !== "undefined" ? LSystem
    : (typeof module !== "undefined" && module.exports ? (() => { try { return require("../vendor/lindenmayer.js"); } catch (e) { return null; } })() : null);
  if (!LS) { // deterministic hand roll, same contract
    let s = axiom;
    for (let i = 0; i < iterations; i++) {
      let out = "";
      for (const ch of s) {
        const alts = productions[ch];
        out += alts ? alts[Math.floor(rng() * alts.length)] : ch;
      }
      s = out;
    }
    return s;
  }
  const fnProds = {};
  for (const sym of Object.keys(productions)) {
    const alts = productions[sym];
    fnProds[sym] = () => alts[Math.floor(rng() * alts.length)];
  }
  const sys = new LS({ axiom, productions: fnProds, finals: {} });
  return sys.iterate(iterations);
}
function genPick(rng, pairs) { // [[value, weight], ...]
  let total = 0;
  for (const p of pairs) total += Math.max(0, p[1]);
  if (total <= 0) return pairs[0][0];
  let r = rng() * total;
  for (const p of pairs) { r -= Math.max(0, p[1]); if (r <= 0) return p[0]; }
  return pairs[pairs.length - 1][0];
}
function genHashStr(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }

/* ---------- Procedural names ---------- */
const GENUS_A = ["Vel", "Kor", "Tha", "Mir", "Ost", "Bel", "Nar", "Quil", "Sar", "Tol", "Ur", "Xan", "Pel", "Dor", "Ash", "Fen"];
const GENUS_B = ["andra", "okis", "uther", "issa", "orn", "ekta", "umis", "arion", "oth", "ira", "ess", "uka"];
const EPITHETS = ["velox", "profunda", "luminis", "arida", "pelagica", "rupis", "umbra", "prata", "silens", "ferox", "mitis", "vaga", "alta", "brevis", "longa", "noctis"];
const PLANT_GENUS_A = ["Lum", "Verd", "Spin", "Flor", "Rad", "Cort", "Vell", "Ost", "Mir", "Thal", "Bry", "Sel"];
const PLANT_GENUS_B = ["aria", "essa", "orn", "isca", "ula", "anth", "eris", "ovia"];
const PLANT_EPITHETS = ["ardens", "humilis", "aquila", "sicca", "umbra", "pratensis", "rupestris", "lucens", "spina", "velox", "pluvia", "solis"];
function speciesNameFor(seedStr, plant) {
  const rng = genAlea("name:" + seedStr);
  const A = plant ? PLANT_GENUS_A : GENUS_A, B = plant ? PLANT_GENUS_B : GENUS_B, E = plant ? PLANT_EPITHETS : EPITHETS;
  return { genus: A[Math.floor(rng() * A.length)] + B[Math.floor(rng() * B.length)],
           epithet: E[Math.floor(rng() * E.length)] };
}

/* ---------- The species registry (Field Guide state) ----------
   One entry per discovered species, creature or plant, keyed by
   species id. Persisted locally; the guide renders from here. */
let speciesRegistry = {};
try { speciesRegistry = JSON.parse(localStorage.getItem("hwgame_species_v22") || "{}"); } catch (e) { speciesRegistry = {}; }
function persistSpeciesRegistry() { try { localStorage.setItem("hwgame_species_v22", JSON.stringify(speciesRegistry)); } catch (e) {} }
function registerSpecies(entry) {
  if (!entry || !entry.id || speciesRegistry[entry.id]) return speciesRegistry[entry.id];
  entry.firstSeen = entry.firstSeen || Date.now();
  speciesRegistry[entry.id] = entry;
  persistSpeciesRegistry();
  return entry;
}

/* ---------- Workstream B: the creature generator ----------
   A genome is assembled from the research bank's part set and
   its stats are READ OFF the build. Generation is seeded per
   planet from its conditions, on the vendored foundation. */
const GEN_SKINS = ["scales", "hide", "plates", "fur", "chitin", "membrane"];
const GEN_PATTERNS = ["plain", "spots", "stripes", "bands", "mottled", "rings"];
const GEN_LOCO = ["legs", "wings", "fins", "burrow", "none"];
const GEN_MOUTHS = ["grazer", "jaw", "beak", "filter"];
function planetConditions() {
  const p = currentMacroPlanet();
  return { water: p ? p.water : 0.4, arid: p ? 1 - p.water : 0.6, heat: p ? p.heat : 0.4,
           ice: p ? p.ice : 0.1, sol: getSol() / 100 };
}
function generateGen2(seedStr, cond, opts) {
  opts = opts || {};
  const rng = genAlea("creature:" + seedStr);
  const noise = genNoise2D("creature:" + seedStr);
  cond = cond || planetConditions();
  const legacy = (typeof cellularLegacy === "function") ? cellularLegacy() : null;
  const biped = !!opts.biped;
  const loco = biped ? "legs" : genPick(rng, [
    ["legs", 3.0], ["wings", 0.7 + cond.heat * 0.5], ["fins", 0.3 + cond.water * 4.0],
    ["burrow", 0.5 + cond.arid * 2.2], ["none", 0.5]]);
  const mouth = genPick(rng, [
    ["grazer", 3.0 + (legacy && legacy.diet === "herbivore" ? 1.5 : 0)],
    ["jaw", 1.2 + (legacy && legacy.diet === "carnivore" ? 2.0 : 0)],
    ["beak", 1.4], ["filter", 0.3 + cond.water * 3.0]]);
  const g = {
    generated: true, biped,
    segments: biped ? 3 : 2 + Math.floor(rng() * 4),
    symmetry: biped ? "bilateral" : genPick(rng, [["bilateral", 5], ["radial", 1]]),
    size: 0.25 + rng() * 0.75,
    locomotion: loco,
    limbLen: 0.6 + rng() * 1.0,
    mouth,
    eyes: 1 + Math.floor(rng() * 3),
    antennae: rng() < 0.4,
    skin: genPick(rng, [["scales", 2], ["hide", 2.4], ["plates", 0.6 + cond.sol * 1.8 + cond.arid * 0.8],
                        ["fur", 1.2 + cond.ice * 1.6], ["chitin", 1.2], ["membrane", 0.7]]),
    pattern: GEN_PATTERNS[Math.floor(rng() * GEN_PATTERNS.length)],
    skinHue: Math.floor(rng() * 360),
    claws: rng() < 0.45 ? 1 + Math.floor(rng() * 2) : 0,
    shell: rng() < (0.22 + cond.arid * 0.15) ? 1 : 0,
    spikes: rng() < 0.3 ? 1 + Math.floor(rng() * 2) : 0,
    glow: rng() < (0.10 + cond.sol * 0.25 + (legacy && legacy.photosynthesis ? 0.15 : 0)) ? 1 : 0,
    storage: Math.floor(rng() * 3) * (cond.arid > 0.6 ? 1 : 0.4),
    noiseSeed: Math.floor(noise(1.7, 0.3) * 1000)
  };
  g.speciesId = "sp-" + genHashStr(genCanonical(g));
  const nm = speciesNameFor(g.speciesId, false);
  g.genus = nm.genus; g.epithet = nm.epithet;
  return g;
}
function genCanonical(g) {
  return [g.segments, g.symmetry, Math.round(g.size * 20), g.locomotion, Math.round(g.limbLen * 10),
          g.mouth, g.eyes, g.antennae ? 1 : 0, g.skin, g.pattern, Math.round(g.skinHue / 30),
          g.claws, g.shell, g.spikes, g.glow, g.storage].join("|");
}
/* Pure: the stats a build earns. Speed comes from locomotion,
   diet and niche eligibility from the mouth, defense from shell
   and spikes, swim and flight from fins and wings. */
function statsFromGen2(g) {
  const locoBase = { legs: 1.0, wings: 1.25, fins: 0.85, burrow: 0.55, none: 0.3 }[g.locomotion] || 0.6;
  return {
    speed: locoBase * (0.75 + 0.35 * (g.limbLen / 1.6)) * (g.biped ? 0.95 : 1),
    swim: g.locomotion === "fins" ? 1 : g.locomotion === "wings" ? 0.3 : 0.2,
    fly: g.locomotion === "wings" ? 1 : 0,
    defense: (g.shell ? 3 : 0) + (g.spikes || 0) * 1.5 + (g.skin === "plates" ? 1.5 : 0) + (g.skin === "chitin" ? 0.8 : 0),
    offense: (g.claws || 0) * 1.6 + (g.mouth === "jaw" ? 1.6 : 0) + (g.spikes || 0) * 0.5,
    diet: g.mouth === "jaw" ? "meat" : "plants",
    sense: (g.eyes || 1) + (g.antennae ? 1.5 : 0)
  };
}
/* Pure: does this generated build qualify for a Chain niche? */
function nicheQualifies(genome, nicheId) {
  const g = genome && genome.gen;
  if (!g) return true;
  const st = statsFromGen2(g);
  switch (nicheId) {
    case "drinker": return g.locomotion !== "none" && st.speed >= 0.3;
    case "grazer": return g.mouth === "grazer" || g.mouth === "beak";
    case "burrower": return g.locomotion === "burrow" || (g.claws || 0) > 0;
    case "scavenger": return (g.mouth === "jaw" || g.mouth === "beak") && st.sense >= 2;
    case "hardy": return st.defense >= 2 || (g.storage || 0) >= 1 || g.skin === "plates" || g.skin === "scales";
    case "apex": return st.offense >= 3 && g.mouth === "jaw";
    default: return true;
  }
}
/* The legacy genome a generated build wears in the existing
   life systems: derived, never the other way around. */
function legacyFromGen2(g, rng) {
  const st = statsFromGen2(g);
  const limbs = g.locomotion === "legs" ? (g.biped ? 2 : 4)
    : g.locomotion === "burrow" ? 4 : g.locomotion === "fins" ? 2 : g.locomotion === "wings" ? 2 : 2;
  return { size: 7 + g.size * 8, hue: g.skinHue, limbs, limbLen: g.limbLen,
           aggression: Math.min(1, st.offense / 5), speed: Math.max(0.4, Math.min(1.8, st.speed * 1.1)),
           diet: st.diet, lifespan: 300 + Math.floor(rng() * 200),
           stature: g.biped ? 1 + g.size * 0.35 : undefined, gen: g };
}
/* Attach a generated (or honestly derived) genome to a freshly
   spawned creature and register its species for the guide. */
function ensureCreatureGen(c, natural) {
  if (!c || !c.genome) return c;
  if (!c.genome.gen) {
    if (natural) {
      const cond = planetConditions();
      const g = generateGen2("c" + c.id + ":" + c.species + ":" + (currentMacroPlanet() ? currentMacroPlanet().id : "wild"), cond);
      const legacy = legacyFromGen2(g, genAlea("legacy:" + g.speciesId));
      legacy.gen = g;
      Object.assign(c.genome, legacy);
    } else {
      // A hand-built genome (tests, story spawns): derive the
      // part record from what it already is, flagged as not
      // generated, so the niche gate never applies to it.
      c.genome.gen = { generated: false, biped: false, segments: 3, symmetry: "bilateral",
        size: (c.genome.size - 7) / 8, locomotion: "legs", limbLen: c.genome.limbLen || 1,
        mouth: c.genome.diet === "meat" ? "jaw" : "grazer", eyes: 2, antennae: false,
        skin: "hide", pattern: "spots", skinHue: c.genome.hue || 120, claws: 1, shell: 0,
        spikes: 0, glow: 0, storage: 0 };
      c.genome.gen.speciesId = "sp-derived-" + c.species;
      const nm = speciesNameFor(c.genome.gen.speciesId, false);
      c.genome.gen.genus = nm.genus; c.genome.gen.epithet = nm.epithet;
    }
  }
  c.genome.speciesId = c.genome.gen.speciesId;
  registerSpecies({ id: c.genome.gen.speciesId, kind: "creature",
    name: c.genome.gen.genus + " " + c.genome.gen.epithet,
    homePlanetId: currentMacroPlanetId, niche: null,
    summary: genSummary(c.genome.gen) });
  return c;
}
function ensureSentientGen(c) {
  if (!c || !c.genome) return c;
  if (!c.genome.gen) {
    const g = generateGen2("sentient:" + c.id + ":" + (currentMacroPlanet() ? currentMacroPlanet().id : "home"),
                           planetConditions(), { biped: true });
    c.genome.gen = g;
    c.genome.hue = g.skinHue;
    if (!c.genome.stature) c.genome.stature = 1 + g.size * 0.35;
  }
  c.genome.speciesId = c.genome.gen.speciesId;
  registerSpecies({ id: c.genome.gen.speciesId, kind: "creature",
    name: c.genome.gen.genus + " " + c.genome.gen.epithet + " (the dawn kind)",
    homePlanetId: currentMacroPlanetId, niche: null, summary: genSummary(c.genome.gen) });
  return c;
}
function genSummary(g) {
  return g.locomotion + " / " + g.mouth + " mouth / " + g.skin + " " + g.pattern +
    (g.shell ? " / shell" : "") + (g.spikes ? " / spikes" : "") + (g.glow ? " / glow" : "") +
    (g.biped ? " / biped" : "");
}
let inheritSeq = 0;
/* Genome distance: how far apart two builds are, 0 to about 1.
   Categorical swaps weigh most; numerics drift gently. */
function genDistance(a, b) {
  let d = 0;
  for (const k of ["locomotion", "mouth", "skin", "pattern", "symmetry"]) if (a[k] !== b[k]) d += 0.18;
  d += Math.abs(a.size - b.size) * 0.25 + Math.abs(a.limbLen - b.limbLen) * 0.12;
  d += Math.abs((a.claws || 0) - (b.claws || 0)) * 0.05 + Math.abs((a.spikes || 0) - (b.spikes || 0)) * 0.05;
  d += Math.abs((a.shell || 0) - (b.shell || 0)) * 0.08 + Math.abs((a.glow || 0) - (b.glow || 0)) * 0.08;
  d += Math.abs(a.segments - b.segments) * 0.04 + Math.abs(a.eyes - b.eyes) * 0.03;
  return Math.min(1, d);
}
/* Inheritance: a child crosses its parents gene by gene, with a
   small seeded mutation: a part swap, a size shift, a pattern
   change. Bounded by construction, and the suite measures it. */
function inheritGen2(a, b, rand) {
  const rng = typeof rand === "function" ? rand : Math.random;
  const pick = (x, y) => (rng() < 0.5 ? x : y);
  const jit = (v, amt) => v + (rng() * 2 - 1) * amt;
  const child = {
    generated: true, biped: !!(a.biped && b.biped),
    segments: Math.max(2, Math.min(6, Math.round((a.segments + b.segments) / 2))),
    symmetry: pick(a.symmetry, b.symmetry),
    size: Math.max(0.1, Math.min(1.2, jit((a.size + b.size) / 2, 0.05))),
    locomotion: pick(a.locomotion, b.locomotion),
    limbLen: Math.max(0.6, Math.min(1.6, jit((a.limbLen + b.limbLen) / 2, 0.06))),
    mouth: pick(a.mouth, b.mouth),
    eyes: Math.max(1, Math.min(4, Math.round((a.eyes + b.eyes) / 2))),
    antennae: rng() < 0.5 ? a.antennae : b.antennae,
    skin: pick(a.skin, b.skin), pattern: pick(a.pattern, b.pattern),
    skinHue: Math.round((jit((a.skinHue + b.skinHue) / 2, 12) + 360) % 360),
    claws: Math.max(0, Math.min(3, Math.round((a.claws + b.claws) / 2))),
    shell: pick(a.shell, b.shell), spikes: Math.max(0, Math.min(3, Math.round((a.spikes + b.spikes) / 2))),
    glow: pick(a.glow, b.glow), storage: Math.max(0, Math.min(3, Math.round((a.storage + b.storage) / 2)))
  };
  if (rng() < 0.16) { // the mutation: one part swaps outright
    const part = ["locomotion", "mouth", "skin", "pattern"][Math.floor(rng() * 4)];
    if (part === "locomotion") child.locomotion = GEN_LOCO[Math.floor(rng() * GEN_LOCO.length)];
    if (part === "mouth") child.mouth = GEN_MOUTHS[Math.floor(rng() * GEN_MOUTHS.length)];
    if (part === "skin") child.skin = GEN_SKINS[Math.floor(rng() * GEN_SKINS.length)];
    if (part === "pattern") child.pattern = GEN_PATTERNS[Math.floor(rng() * GEN_PATTERNS.length)];
    child.mutated = true;
  }
  const dA = genDistance(child, a), dB = genDistance(child, b);
  if (Math.min(dA, dB) <= 0.34) {
    child.speciesId = dA <= dB ? a.speciesId : b.speciesId;
    child.genus = dA <= dB ? a.genus : b.genus;
    child.epithet = dA <= dB ? a.epithet : b.epithet;
  } else {
    child.speciesId = "sp-" + genHashStr(genCanonical(child) + ":" + Math.floor(rng() * 1e6));
    const nm = speciesNameFor(child.speciesId, false);
    child.genus = nm.genus; child.epithet = nm.epithet;
    child.variantOf = dA <= dB ? a.speciesId : b.speciesId;
  }
  registerSpecies({ id: child.speciesId, kind: "creature", name: child.genus + " " + child.epithet,
    homePlanetId: currentMacroPlanetId, niche: null, summary: genSummary(child) });
  return child;
}

/* ---------- Workstream C: the vegetation generator ----------
   A plant species is a hereditary trait vector in Hayden's
   schema. Growth is particle-built in the matter sim (wood and
   leaf bodies are the tree system itself); the growth FORM
   comes from the vendored L-system, parameterized by the
   species' rule record. Reproduction is by seed only. Mutation
   happens only in seeds: a standing plant's traits never
   change across its life. */
const PLANT_NUMERIC = ["seedRatio", "growthRate", "height", "clusterDensity", "sprawl", "vineMix",
  "foliage", "waterNeed", "glow", "spore", "solMin", "solMax", "waterReq", "precipReq"];
const PLANT_NICHES_ALL = ["drinker", "grazer", "burrower", "scavenger", "hardy", "apex"];
function basePlantTraits(seedStr, cond) {
  const rng = genAlea("plant:" + seedStr);
  cond = cond || planetConditions();
  const t = {
    seedRatio: 0.25 + rng() * 0.75,
    growthRate: 0.6 + rng() * 0.9,
    height: 0.5 + rng() * 1.5,
    clusterDensity: rng(),
    sprawl: rng(),
    vineMix: rng(),
    hueA: 80 + Math.floor(rng() * 70), hueB: 60 + Math.floor(rng() * 90),
    foliage: 0.3 + rng() * 0.7,
    waterNeed: Math.max(0.05, Math.min(1, 0.55 - cond.water * 0.35 + rng() * 0.5)),
    glow: Math.max(0, Math.min(1, rng() * 0.5 + cond.sol * 0.45 - 0.18)),
    spore: rng() * 0.8,
    edibility: {}, habitat: {},
    substrate: { soil: true, rock: rng() < 0.4, sand: rng() < 0.35 + cond.arid * 0.3, water: rng() < 0.15 + cond.water * 0.3 },
    solMin: Math.floor(rng() * 35), solMax: 0, waterReq: rng() * 0.8, precipReq: rng() * 0.7
  };
  t.solMax = Math.min(100, t.solMin + 30 + Math.floor(rng() * 45));
  for (const n of PLANT_NICHES_ALL) { t.edibility[n] = +rng().toFixed(2); t.habitat[n] = +rng().toFixed(2); }
  return t;
}
/* The L-system rule record for a trait vector: branching angle
   from sprawl, internode from height, canopy from foliage. */
function plantRuleRecord(t) {
  return { axiom: "X",
    productions: { X: ["F[+X]F[-X]X", "F[+X]X", "FF[+X][-X]FX", "F[+X]F[+X]X"],
                   F: ["FF", "F"] },
    angle: 14 + t.sprawl * 26, internode: 3 + t.height * 4.5,
    iterations: 3, canopyR: 3 + t.foliage * 7 };
}
/* Interpret a growth string into branch segments and canopy
   anchors, in tree-local coordinates (origin at the root, up
   negative). Deterministic in the species seed. */
function plantFormFor(speciesId, t) {
  const rule = plantRuleRecord(t);
  const s = genLSystemRun("plantform:" + speciesId, rule.axiom, rule.productions, rule.iterations);
  const segs = [], canopy = [];
  let x = 0, y = 0, ang = -Math.PI / 2, stack = [];
  const stepA = rule.angle * Math.PI / 180;
  for (const ch of s) {
    if (ch === "F") { const nx = x + Math.cos(ang) * rule.internode, ny = y + Math.sin(ang) * rule.internode; segs.push([x, y, nx, ny]); x = nx; y = ny; }
    else if (ch === "+") ang += stepA;
    else if (ch === "-") ang -= stepA;
    else if (ch === "[") stack.push([x, y, ang]);
    else if (ch === "]") { const st = stack.pop(); if (st) { canopy.push({ x, y, r: rule.canopyR }); x = st[0]; y = st[1]; ang = st[2]; } }
    else if (ch === "X") canopy.push({ x, y, r: rule.canopyR * 0.7 });
  }
  if (segs.length > 260) segs.length = 260;
  if (canopy.length > 60) canopy.length = 60;
  return { segs, canopy };
}
function plantDistance(a, b) {
  let d = 0;
  for (const k of PLANT_NUMERIC) {
    const range = k === "solMin" || k === "solMax" ? 100 : k === "hueA" || k === "hueB" ? 90 : 1.6;
    d += Math.min(1, Math.abs((a[k] || 0) - (b[k] || 0)) / range);
  }
  d += Math.abs((a.hueA || 0) - (b.hueA || 0)) / 90 + Math.abs((a.hueB || 0) - (b.hueB || 0)) / 90;
  for (const n of PLANT_NICHES_ALL) d += Math.abs((a.edibility[n] || 0) - (b.edibility[n] || 0)) * 0.3 + Math.abs((a.habitat[n] || 0) - (b.habitat[n] || 0)) * 0.3;
  for (const s of ["soil", "rock", "sand", "water"]) if (!!a.substrate[s] !== !!b.substrate[s]) d += 0.22;
  return d / 10;
}
/* Seed inheritance: the parent's vector, drifted a little.
   Mutation lives here and ONLY here: odds rise with the boost
   (radiation, anomaly exposure, the mutate factor). */
function inheritPlantTraits(parent, rng, mutBoost) {
  const boost = Math.max(0, mutBoost || 0);
  const out = JSON.parse(JSON.stringify(parent));
  const driftAmt = 0.045 + boost * 0.09;
  for (const k of PLANT_NUMERIC) {
    const span = k === "solMin" || k === "solMax" ? 6 : 0.09;
    out[k] = (out[k] || 0) + (rng() * 2 - 1) * span * (0.5 + driftAmt * 5);
  }
  out.solMin = Math.max(0, Math.min(80, out.solMin));
  out.solMax = Math.max(out.solMin + 12, Math.min(100, out.solMax));
  out.hueA = Math.max(20, Math.min(200, out.hueA + (rng() * 2 - 1) * 7));
  out.hueB = Math.max(20, Math.min(200, out.hueB + (rng() * 2 - 1) * 7));
  for (const k of ["seedRatio", "growthRate", "foliage", "waterNeed", "glow", "spore", "waterReq", "precipReq", "clusterDensity", "sprawl", "vineMix"])
    out[k] = Math.max(0, Math.min(1.6, out[k]));
  out.height = Math.max(0.25, Math.min(2.6, out.height));
  out.growthRate = Math.max(0.25, Math.min(2.2, out.growthRate));
  for (const n of PLANT_NICHES_ALL) {
    out.edibility[n] = Math.max(0, Math.min(1, (out.edibility[n] || 0) + (rng() * 2 - 1) * 0.07));
    out.habitat[n] = Math.max(0, Math.min(1, (out.habitat[n] || 0) + (rng() * 2 - 1) * 0.07));
  }
  let mutated = false;
  for (const s of ["soil", "rock", "sand", "water"])
    if (rng() < 0.03 + boost * 0.08) { out.substrate[s] = !out.substrate[s]; mutated = true; }
  if (rng() < 0.05 + boost * 0.30) { // the mutation event: one trait jumps
    const k = PLANT_NUMERIC[Math.floor(rng() * PLANT_NUMERIC.length)];
    if (k !== "solMin" && k !== "solMax") out[k] = Math.max(0, Math.min(1.6, out[k] + (rng() < 0.5 ? -1 : 1) * (0.3 + rng() * 0.4)));
    mutated = true;
  }
  return { traits: out, mutated, distance: plantDistance(parent, out) };
}
/* Pure: does this species' build qualify for a Fruits niche? */
function plantNicheQualifies(t, nicheId) {
  switch (nicheId) {
    case "berry-bush": return (t.edibility.grazer || 0) >= 0.5 && t.vineMix < 0.6;
    case "sporecap": return t.spore >= 0.5 && t.waterNeed <= 0.6;
    case "water-reed": return !!t.substrate.water && t.waterReq >= 0.55;
    case "cactus": return !!t.substrate.sand && t.waterNeed <= 0.32 && t.solMin >= 25;
    case "vine": return t.vineMix >= 0.65;
    case "glowbloom": return t.glow >= 0.5;
    default: return false;
  }
}
/* Germination: the seedling's own requirements against where it
   landed. Unfit seeds fail quietly (false). */
function germinationFit(t, tree) {
  const soilBody = bodies.find(b => b.id === tree.soilId);
  const sub = soilBody ? soilBody.mat : "soil";
  if (!t.substrate[sub]) return false;
  const sol = getSol();
  if (sol < t.solMin || sol > t.solMax) return false;
  if (t.waterReq > 0.55 || t.precipReq > 0.6) {
    const ctx = plantContextAt(tree.x, tree.y);
    if (t.waterReq > 0.55 && !ctx.nearPool) return false;
    if (t.precipReq > 0.6 && !ctx.nearFreshPool) return false;
  }
  return true;
}
/* The plantSeed hook: a germinating seed becomes a species
   individual. Returns false when the seed is unfit where it
   landed, and the seed simply never enters the world. */
function assignPlantSpecies(tree, seedBody) {
  let traits, parentSpeciesId = null, generation = 0, mutated = false;
  if (seedBody && seedBody.plantTraits) {
    traits = seedBody.plantTraits;
    parentSpeciesId = seedBody.plantSpeciesId || null;
    mutated = !!seedBody.plantMutated;
    const parentEntry = parentSpeciesId ? speciesRegistry[parentSpeciesId] : null;
    generation = parentEntry ? (parentEntry.generation || 0) + 1 : 0;
  } else {
    traits = basePlantTraits("wild:" + tree.id + ":" + (currentMacroPlanet() ? currentMacroPlanet().id : "wild"), planetConditions());
    // A wild founder is locally adapted by construction: it is
    // whatever survived here. Its sol band covers this sky and
    // its thirst fits this ground, so a wild seed sprouts where
    // it lands. Carried species seeds face the full gate below.
    const solNow = getSol();
    traits.solMin = Math.min(traits.solMin, Math.max(0, solNow - 5));
    traits.solMax = Math.max(traits.solMax, Math.min(100, solNow + 5));
    const ctx0 = plantContextAt(tree.x, tree.y);
    if (!ctx0.nearPool) traits.waterReq = Math.min(traits.waterReq, 0.5);
    if (!ctx0.nearFreshPool) traits.precipReq = Math.min(traits.precipReq, 0.55);
  }
  if (!germinationFit(traits, tree)) return false;
  let speciesId;
  const parentEntry = parentSpeciesId ? speciesRegistry[parentSpeciesId] : null;
  if (parentEntry && plantDistance(traits, parentEntry.traits) <= 0.30) {
    speciesId = parentSpeciesId;
  } else {
    speciesId = "pl-" + genHashStr(JSON.stringify(traits).slice(0, 120) + ":" + tree.id);
    const nm = speciesNameFor(speciesId, true);
    registerSpecies({ id: speciesId, kind: "plant", name: nm.genus + " " + nm.epithet,
      homePlanetId: currentMacroPlanetId, niche: null, traits,
      parentSpeciesId, generation,
      summary: "height x" + traits.height.toFixed(1) + ", foliage " + Math.round(traits.foliage * 100) +
               "%, water need " + Math.round(traits.waterNeed * 100) + "%" });
  }
  tree.traits = traits;
  tree.speciesId = speciesId;
  tree.hScale = traits.height;
  tree.canopyScale = 0.6 + traits.foliage * 0.8;
  tree.hue = traits.hueA;
  tree.genForm = plantFormFor(speciesId, traits);
  // The Fruits niches consume generated species whose traits
  // qualify, when the seed itself carried a mutation (the
  // generator's channel; the v8 latch keeps its own). A seed
  // without a mutation grows as an ordinary tree.
  if (tree.kind === "tree" && mutated) {
    for (const pid of PLANT_EVAL_ORDER) {
      if (!plantHolder(pid) && plantNicheQualifies(traits, pid)) {
        tree.kind = pid;
        const e = speciesRegistry[speciesId]; if (e) { e.niche = pid; persistSpeciesRegistry(); }
        onPlantMutated(tree);
        break;
      }
    }
  }
  return true;
}
/* Seed rain: a mature species tree sheds seeds on the wind.
   The seed body carries the inherited vector; where it lands
   decides the rest. Runs on the generator clock, throttled. */
let genSeedClock = 0;
function genSeedTick(dt) {
  genSeedClock -= dt;
  if (genSeedClock > 0) return;
  genSeedClock = 110;
  if (view !== "macro" || bodies.length > 4200) return;
  for (const tr of trees) {
    if (!tr.traits || tr.growth < 1) continue;
    const rng = genAlea("seedrain:" + tr.id + ":" + Math.floor(frame / 110));
    if (rng() > tr.traits.seedRatio * 0.5) continue;
    const boost = (mutateActive ? 0.5 : 0) + ((typeof story !== "undefined" && story.life && story.life.anomaly) ? 0.2 : 0);
    const inh = inheritPlantTraits(tr.traits, genAlea("seed:" + tr.id + ":" + frame), boost);
    const sb = spawnBody("seed", tr.x + (rng() * 30 - 15), tr.y - 26, (rng() - 0.5) * 1.6, -0.4);
    if (sb) { sb.plantTraits = inh.traits; sb.plantSpeciesId = tr.speciesId; sb.plantMutated = inh.mutated; }
  }
}

/* ---------- Biodiversity feeds the Drake factors ----------
   fl scales with the distinct living creature species on the
   home world; fi with creatures and plants together. The
   factors are multipliers on the base 1.0 the panel has always
   shown, capped so a rich world helps without deciding. */
function biodiversityFactor(planetId) {
  const scene = (typeof sceneForPlanet === "function") ? sceneForPlanet(planetId) : null;
  const crs = scene && scene.creatures ? scene.creatures : (planetId === currentMacroPlanetId ? creatures : []);
  const trs = scene && scene.trees ? scene.trees : (planetId === currentMacroPlanetId ? trees : []);
  const cs = new Set(), ps = new Set();
  for (const c of crs) { const id = c.genome && (c.genome.speciesId || (c.genome.gen && c.genome.gen.speciesId)); if (id) cs.add(id); }
  for (const t of trs) if (t.speciesId) ps.add(t.speciesId);
  return { creatureSpecies: cs.size, plantSpecies: ps.size,
           fl: 1 + Math.min(0.5, cs.size * 0.05),
           fi: 1 + Math.min(0.5, (cs.size + ps.size) * 0.03) };
}

/* ---------- Workstream D: civ design baking ----------
   The pixelship lab pipeline, adapted behind this adapter:
   shape, mounts, shading, palette, bank. A design roll produces
   a mask; the pipeline smooths it, mounts features, shades it,
   and palettes it in the civ's four channels (paint, trim,
   glow, icon ring). The baker is presentation only: design
   ROLLS stay byte-identical, and a bake is a pure function of
   the roll plus the civ's paint, so the same seed always bakes
   the same sprite. */
const BAKE_STAGES = ["shape", "mounts", "shading", "palette", "bank"];
const PAINT_STYLES = [["inherited", "Inherited hull language"], ["spindle", "Spindle"], ["dart", "Dart"], ["bulwark", "Bulwark"], ["sail", "Sail"]];
const PAINT_SURFACES = [["standard", "Standard"], ["polished", "Polished"], ["weathered", "Weathered"], ["stealth", "Stealth"]];
const PAINT_MATERIALS = [["alloy", "Alloy"], ["ceramic", "Ceramic"], ["organic", "Organic"], ["crystal", "Crystal"]];
const PAINT_SCHEMES = {
  house:   c => ({ paint: c.bannerColor || "#7fb2ff", trim: "#dfe9f5", glow: "#9adcff", ring: c.bannerColor || "#7fb2ff" }),
  solar:   () => ({ paint: "#e8a33d", trim: "#fff3d6", glow: "#ffd166", ring: "#b97a1e" }),
  void:    () => ({ paint: "#4a5db0", trim: "#aab6ff", glow: "#c09aff", ring: "#2c3566" }),
  verdant: () => ({ paint: "#3f9e63", trim: "#d8ffd9", glow: "#a7ffcb", ring: "#1f5c38" }),
  crimson: () => ({ paint: "#b03a3a", trim: "#ffd9d9", glow: "#ff9a7a", ring: "#5c1f1f" }),
  mono:    () => ({ paint: "#8b98a8", trim: "#e8eef4", glow: "#ffffff", ring: "#4a5560" })
};
function defaultPaint() { return { style: "inherited", scheme: "house", surface: "standard", material: "alloy" }; }
function civPaint(civ) {
  const p = Object.assign(defaultPaint(), civ.paint || {});
  return p;
}
function bakeSeedFor(civ, cls) {
  const lang = civ.designs.language, d = civ.designs.classes[cls], p = civPaint(civ);
  return "bake:" + civ.seed + ":" + cls + ":" + (d ? d.stage : civ.stage) + ":" +
         (p.style === "inherited" ? lang.hullStyle : p.style) + ":" + lang.engine + ":" +
         p.scheme + ":" + p.surface + ":" + p.material;
}
function bakeShipSprite(civ, cls, detail) {
  if (!civ || !civ.designs || !civ.designs.classes[cls]) return null;
  const lang = civ.designs.language, p = civPaint(civ);
  const key = cls + ":" + (detail ? "detail" : "lod") + ":" + bakeSeedFor(civ, cls);
  civ.designs.bakes = civ.designs.bakes || {};
  if (civ.designs.bakes[key]) return civ.designs.bakes[key];
  const rng = genAlea(bakeSeedFor(civ, cls));
  const noise = genNoise2D(bakeSeedFor(civ, cls));
  const Wd = detail ? 28 : 14, Hd = detail ? 16 : 9;
  const cells = new Array(Wd * Hd).fill(0);
  const styleName = p.style === "inherited" ? lang.hullStyle : p.style;
  // Stage 1, shape: the hull mask from the design language.
  const lenF = Math.max(0.45, Math.min(1, lang.hullLen / 40)), widF = Math.max(0.4, Math.min(1, lang.hullWid / 14));
  for (let y = 0; y < Hd; y++) for (let x = 0; x < Wd; x++) {
    const u = x / (Wd - 1), v = (y - (Hd - 1) / 2) / (Hd / 2);
    let halfW = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.85 + 0.12;
    if (styleName === "Dart") halfW *= (1.1 - u * 0.55);
    if (styleName === "Bulwark") halfW *= 1.12;
    if (styleName === "Sail") halfW *= (0.7 + 0.5 * Math.sin(u * 5.5));
    if (styleName === "Spindle") halfW *= (0.75 + 0.25 * Math.cos((u - 0.5) * 3));
    const reach = halfW * widF * (0.55 + lenF * 0.45);
    if (Math.abs(v) <= reach && u <= 0.06 + lenF * 0.94) cells[y * Wd + x] = 2;
  }
  // Stage 2, mounts: engine glow at the stern, fins swept by
  // the language, a ring cell at the bow, trim along the spine.
  const glowCells = p.material === "crystal" ? 5 : p.material === "organic" ? 3 : 4;
  for (let i = 0; i < glowCells; i++) {
    const y = Math.floor(Hd / 2) + (i - Math.floor(glowCells / 2));
    if (y >= 0 && y < Hd) cells[y * Wd + 1] = 5;
  }
  const sweep = Math.max(-1, Math.min(1, (lang.finSweep || 0) / 20));
  for (let k = 0; k < 3; k++) {
    const fx = 3 + k, fyT = 1 + Math.round(k * sweep), fyB = Hd - 2 - Math.round(k * sweep);
    if (cells[fyT * Wd + fx] === 0) cells[fyT * Wd + fx] = 4;
    if (cells[fyB * Wd + fx] === 0) cells[fyB * Wd + fx] = 4;
  }
  const bowX = Wd - 2;
  if (cells[Math.floor(Hd / 2) * Wd + bowX] > 0) cells[Math.floor(Hd / 2) * Wd + bowX] = 6;
  for (let x = 3; x < Wd - 3; x++) if (cells[Math.floor(Hd / 2) * Wd + x] === 2) cells[Math.floor(Hd / 2) * Wd + x] = 4;
  // Stage 3, shading: light falls along the hull; surface and
  // material bend it. 1 dark paint, 2 paint, 3 lit paint.
  const contrast = p.surface === "polished" ? 1.3 : p.surface === "stealth" ? 0.45 : p.surface === "weathered" ? 0.8 : 1;
  for (let y = 0; y < Hd; y++) for (let x = 0; x < Wd; x++) {
    const i = y * Wd + x;
    if (cells[i] !== 2) continue;
    const n = noise(x * 0.35, y * 0.35) * (p.surface === "weathered" ? 0.5 : 0.16);
    const light = (1 - Math.abs(y - (Hd - 1) / 2) / (Hd / 2)) * contrast + n;
    cells[i] = light > 0.78 ? 3 : light < 0.34 ? 1 : 2;
  }
  // Stage 4, palette: channel ids resolve through the scheme.
  const schemeFn = PAINT_SCHEMES[p.scheme] || PAINT_SCHEMES.house;
  const palette = schemeFn(civ);
  const bake = { w: Wd, h: Hd, cells, palette, detail: !!detail, cls, stages: BAKE_STAGES.slice() };
  bake.hash = bakeHash(bake);
  // Stage 5, bank: the bake is cached on the design record.
  civ.designs.bakes[key] = bake;
  return bake;
}
function bakeHash(bake) {
  let h = 0x811c9dc5;
  const s = bake.cells.join(",") + "|" + bake.palette.paint + "|" + bake.palette.trim + "|" + bake.palette.glow + "|" + bake.palette.ring;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}
function bakeForDesign(civ, cls, kind) {
  if (!civ || !civ.designs || !civ.designs.classes[cls]) return null;
  return bakeShipSprite(civ, cls, kind === "detail");
}
function bakeCellColor(bake, v) {
  const p = bake.palette;
  return v === 1 ? shadeHex(p.paint, 0.62) : v === 2 ? p.paint : v === 3 ? shadeHex(p.paint, 1.3)
    : v === 4 ? p.trim : v === 5 ? p.glow : v === 6 ? p.ring : null;
}
function shadeHex(hex, f) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = v => Math.max(0, Math.min(255, Math.round(v * f)));
  return "rgb(" + ch(n >> 16) + "," + ch((n >> 8) & 255) + "," + ch(n & 255) + ")";
}
function drawBakeGrid(g, bake, cx, cy, cell) {
  if (!bake) return;
  for (let y = 0; y < bake.h; y++) for (let x = 0; x < bake.w; x++) {
    const v = bake.cells[y * bake.w + x];
    if (!v) continue;
    g.fillStyle = bakeCellColor(bake, v);
    g.fillRect(cx + (x - bake.w / 2) * cell, cy + (y - bake.h / 2) * cell, Math.max(1, cell), Math.max(1, cell));
  }
}
/* The Design Studio: four channels, four dropdowns. Style sets
   the hull language, the scheme sets all four channels at once,
   Surface and Material finish the bake. */
let studioCivId = null;
function openStudio() {
  const ov = document.getElementById("studioOverlay");
  if (!ov) return;
  const civSel = document.getElementById("studioCivSel");
  const civsWithDesigns = civs.filter(c => c.designs && !c.extinct);
  if (!civsWithDesigns.length) { showToast("No civilization has designs to paint yet."); return; }
  civSel.innerHTML = civsWithDesigns.map(c => "<option value='" + c.id + "'>" + c.name + "</option>").join("");
  if (!studioCivId || !civsWithDesigns.some(c => c.id === studioCivId)) studioCivId = civsWithDesigns[0].id;
  civSel.value = studioCivId;
  const fill = (id, defs, val) => { const s = document.getElementById(id); s.innerHTML = defs.map(d => "<option value='" + d[0] + "'>" + d[1] + "</option>").join(""); s.value = val; };
  const civ = civsWithDesigns.find(c => c.id === studioCivId), p = civPaint(civ);
  fill("studioStyleSel", PAINT_STYLES, p.style);
  fill("studioSurfaceSel", PAINT_SURFACES, p.surface);
  fill("studioMaterialSel", PAINT_MATERIALS, p.material);
  const schemeSel = document.getElementById("studioSchemeSel");
  schemeSel.innerHTML = Object.keys(PAINT_SCHEMES).map(k => "<option value='" + k + "'>" + k[0].toUpperCase() + k.slice(1) + "</option>").join("");
  schemeSel.value = p.scheme;
  ov.classList.add("open");
  renderStudioPreview();
}
function renderStudioPreview() {
  const civ = civs.find(c => c.id === studioCivId);
  const info = document.getElementById("studioInfo"), msg = document.getElementById("studioMsg");
  const cv = document.getElementById("studioCanvas");
  if (!civ || !cv) return;
  info.textContent = civ.name + ": the " + civ.designs.language.hullStyle + " language, " + civ.designs.language.engine + " engines.";
  const g = cv.getContext && cv.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, cv.width, cv.height);
  let y = 42;
  for (const cls of Object.keys(civ.designs.classes)) {
    const bake = bakeShipSprite(civ, cls, true);
    if (bake) { drawBakeGrid(g, bake, cv.width / 2, y, 4); y += 52; }
    if (y > cv.height - 20) break;
  }
  if (msg) msg.textContent = "";
}
function applyStudioPaint() {
  const civ = civs.find(c => c.id === studioCivId);
  if (!civ) return null;
  civ.paint = { style: document.getElementById("studioStyleSel").value,
                scheme: document.getElementById("studioSchemeSel").value,
                surface: document.getElementById("studioSurfaceSel").value,
                material: document.getElementById("studioMaterialSel").value };
  civ.designs.bakes = {};
  persistCivs();
  renderStudioPreview();
  const msg = document.getElementById("studioMsg");
  if (msg) msg.textContent = civ.name + " repainted: " + civ.paint.style + ", " + civ.paint.scheme + ", " + civ.paint.surface + ", " + civ.paint.material + ". The fleet re-bakes in the new colors.";
  return civ.paint;
}

/* ---------- Workstream E: the Field Guide ----------
   The manual's live lists get their permanent home: a codex of
   discovered species, per planet, with undiscovered niche slots
   shown as silhouettes without detail. */
let guideDetailId = null;
function guideEntries(kingdom, worldSel) {
  const kind = kingdom === "plants" ? "plant" : "creature";
  return Object.values(speciesRegistry).filter(e => e.kind === kind &&
    (worldSel === "all" || e.homePlanetId === worldSel));
}
function guideHTML() {
  const kingdom = (document.getElementById("guideKingdomSel") || {}).value || "creatures";
  const worldSel = (document.getElementById("guideWorldSel") || {}).value || "all";
  const entries = guideEntries(kingdom, worldSel);
  let h = "";
  if (!entries.length) h += "<p style='color:var(--muted);font-size:13px'>Nothing discovered here yet. Life writes this book as it is found.</p>";
  for (const e of entries) {
    h += "<div class='guide-card' data-guide-id='" + e.id + "'><b>" + e.name + "</b>" +
      "<div style='color:var(--muted);font-size:12px'>" + (e.kind === "plant" ? "Plant" : "Creature") +
      " - home: " + worldName(e.homePlanetId) + (e.niche ? " - niche: " + e.niche : "") + "</div>";
    if (guideDetailId === e.id) {
      h += "<div style='font-size:12px;margin-top:6px'>" + guideDetailHTML(e) + "</div>";
    }
    h += "</div>";
  }
  // Undiscovered slots: silhouettes, no detail. One per niche
  // the selected world has not yielded yet.
  const filled = new Set(entries.map(e => e.niche).filter(Boolean));
  const slots = kingdom === "creatures"
    ? Object.values(NICHE_BY_ID).map(n => n.id) : Object.values(PLANT_NICHE_BY_ID || {}).map(n => n.id);
  for (const id of slots) {
    if (filled.has(id)) continue;
    h += "<div class='guide-card guide-sil'><b>Undiscovered</b><div style='font-size:12px'>A shape in the field, not yet known.</div></div>";
  }
  return h;
}
function guideDetailHTML(e) {
  let h = "<div>" + (e.summary || "") + "</div>";
  h += "<div>First seen: " + new Date(e.firstSeen || Date.now()).toLocaleDateString() + "</div>";
  if (e.kind === "plant" && e.traits) {
    const t = e.traits;
    h += "<div>Genealogy: " + (e.parentSpeciesId ? "descended from " + ((speciesRegistry[e.parentSpeciesId] || {}).name || e.parentSpeciesId) : "a founding species") +
      ", generation " + (e.generation || 0) + "</div>";
    h += "<div>Seed ratio " + t.seedRatio.toFixed(2) + " - growth x" + t.growthRate.toFixed(2) +
      " - height x" + t.height.toFixed(2) + " - sprawl " + t.sprawl.toFixed(2) +
      " - vine/bush " + t.vineMix.toFixed(2) + " - foliage " + Math.round(t.foliage * 100) + "%</div>";
    h += "<div>Water need " + Math.round(t.waterNeed * 100) + "% - sol " + Math.round(t.solMin) + " to " + Math.round(t.solMax) +
      " - substrates: " + Object.keys(t.substrate).filter(k => t.substrate[k]).join(", ") + "</div>";
    h += "<div>Edibility (grazer " + (t.edibility.grazer || 0).toFixed(1) + ", apex " + (t.edibility.apex || 0).toFixed(1) +
      ") - habitat (grazer " + (t.habitat.grazer || 0).toFixed(1) + ", burrower " + (t.habitat.burrower || 0).toFixed(1) + ")</div>";
  }
  return h;
}
function renderGuide() {
  const box = document.getElementById("guideList");
  if (!box) return;
  const wsel = document.getElementById("guideWorldSel");
  if (wsel) {
    const cur = wsel.value || "all";
    wsel.innerHTML = "<option value='all'>All worlds</option>" + planets.map(p => "<option value='" + p.id + "'>" + p.name + "</option>").join("");
    wsel.value = [...wsel.options].some(o => o.value === cur) ? cur : "all";
  }
  box.innerHTML = guideHTML();
  box.querySelectorAll("[data-guide-id]").forEach(card => card.addEventListener("click", () => {
    guideDetailId = guideDetailId === card.getAttribute("data-guide-id") ? null : card.getAttribute("data-guide-id");
    renderGuide();
  }));
}

/* ---------- Workstream E: the Achievement Explorer ----------
   TWO LAYERS, per Hayden's ruling.
   PROFILE layer: every Story achievement ever accomplished on
   the account, from the server journey data (applyServerJourney
   keeps the last snapshot in serverJourneySeen; offline, the
   local achievement record stands in).
   INSTANCE layer: achievements earned inside THIS save, kept
   in the save's own state (story.earnedAch for a Story run,
   the freeplay instance log for Sandbox), organized by world.
   Locked STORY achievements in the instance layer are blacked
   out entirely: a solid black tile with no name, description,
   or hint anywhere in its text.
   The story flag mapping: an achievement is a STORY achievement
   when it is earned by a Story phase or checkpoint. The mapping
   below ties each to its phase; the predicate reads the run's
   own story record. */
const STORY_ACH = {
  "awakening":     { phase: 1, test: s => !!s.started },
  "first-matter":  { phase: 2, test: s => !!(s.built.proton && s.built.neutron && s.built.hydrogen) },
  "first-atom":    { phase: 3, test: s => s.checkpoints >= 2 || s.phase >= 4 },
  "first-molecules": { phase: 4, test: s => !!(s.built.water && s.built.co2) },
  "first-world":   { phase: 5, test: s => s.checkpoints >= 4 || s.phase >= 5 },
  "anomaly":       { phase: 5, test: s => !!(s.life && s.life.anomaly) },
  "world-whole":   { phase: 6, test: s => !!s.epilogueDone },
  "fruit-of-life": { phase: 7, test: s => s.checkpoints >= 7 || s.phase >= 8 },
  "the-dawn":      { phase: 8, test: s => !!(s.sent && s.sent.dawned) }
};
function isStoryAch(id) { return Object.prototype.hasOwnProperty.call(STORY_ACH, id); }
const INSTANCE_ACH_KEY = "hwgame_instance_ach_v22";
let freeplayEarnLog = [];
try { freeplayEarnLog = JSON.parse(localStorage.getItem(INSTANCE_ACH_KEY) || "[]"); } catch (e) { freeplayEarnLog = []; }
function persistFreeplayEarnLog() { try { localStorage.setItem(INSTANCE_ACH_KEY, JSON.stringify(freeplayEarnLog)); } catch (e) {} }
function instanceEarnedSet() {
  // The instance layer reads the CURRENT save's own record: a
  // Story run reads its story.earnedAch; a Sandbox instance
  // reads the freeplay earn log. The two never mix.
  if (storyMode) return new Set(Array.isArray(story.earnedAch) ? story.earnedAch : []);
  return new Set(freeplayEarnLog);
}
function noteInstanceEarn(id) {
  if (storyMode) {
    if (!Array.isArray(story.earnedAch)) story.earnedAch = [];
    if (!story.earnedAch.includes(id)) { story.earnedAch.push(id); persistStory(); }
  } else if (!freeplayEarnLog.includes(id)) {
    freeplayEarnLog.push(id); persistFreeplayEarnLog();
  }
}
/* Rebuild a Story run's instance record from its own state:
   the phase predicates above, so a run resumed in a later
   session still knows what it earned. */
function instanceAchTick() {
  if (!storyMode) return;
  if (!Array.isArray(story.earnedAch)) story.earnedAch = [];
  let changed = false;
  for (const id of Object.keys(STORY_ACH)) {
    if (!story.earnedAch.includes(id) && STORY_ACH[id].test(story)) { story.earnedAch.push(id); changed = true; }
  }
  if (changed) persistStory();
}
function profileEarnedSet() {
  const set = new Set();
  if (typeof serverJourneySeen !== "undefined" && serverJourneySeen && Array.isArray(serverJourneySeen.achievements)) {
    for (const a of serverJourneySeen.achievements) if (a.earned) set.add(a.id);
  } else {
    for (const id of Object.keys(ach)) if (ach[id]) set.add(id);
  }
  return set;
}
function explorerCounts(layer) {
  const earned = layer === "profile" ? profileEarnedSet() : instanceEarnedSet();
  const counts = {};
  for (const m of MILESTONES) {
    if (layer === "profile" && !isStoryAch(m[1])) continue;
    const w = m[0];
    counts[w] = counts[w] || { earned: 0, total: 0 };
    counts[w].total++;
    if (earned.has(m[1])) counts[w].earned++;
  }
  return counts;
}
function explorerHTML(layer, filter) {
  filter = filter || "all";
  const earned = layer === "profile" ? profileEarnedSet() : instanceEarnedSet();
  const counts = explorerCounts(layer);
  let h = layer === "profile"
    ? "<p style='color:var(--muted);font-size:12px'>The permanent record: Story achievements this account has ever accomplished.</p>"
    : "<p style='color:var(--muted);font-size:12px'>This save only: what this run, and no other, has earned.</p>";
  for (let w = 1; w <= 6; w++) {
    const ms = MILESTONES.filter(m => m[0] === w && (layer !== "profile" || isStoryAch(m[1])));
    if (!ms.length) continue;
    const c = counts[w] || { earned: 0, total: ms.length };
    h += "<h3 style='margin:12px 0 4px'>" + WORLDS[w - 1] + " <span style='color:var(--muted);font-size:12px'>" + c.earned + " of " + c.total + " earned</span></h3>";
    for (const m of ms) {
      const isEarned = earned.has(m[1]);
      if (filter === "unlocked" && !isEarned) continue;
      if (filter === "locked" && isEarned) continue;
      if (!isEarned && layer === "instance" && isStoryAch(m[1])) {
        // Blacked out entirely: no name, no description, no hint.
        h += "<div class='ach-tile blacked'></div>";
        continue;
      }
      h += "<div class='ach-tile" + (isEarned ? "" : " locked") + "'><b>" + m[2] + "</b>" +
        "<div style='color:var(--muted);font-size:12px'>" + (isEarned ? "Earned." : m[3]) + "</div></div>";
    }
  }
  return h;
}
function renderExplorer() {
  const box = document.getElementById("explorerList");
  if (!box) return;
  const layer = (document.getElementById("explorerLayerSel") || {}).value || "instance";
  const filter = (document.getElementById("explorerFilterSel") || {}).value || "all";
  box.innerHTML = explorerHTML(layer, filter);
}

/* ---------- Workstream F: possession ----------
   Take possession of a cell, a creature, a sentient being, or
   a ship and drive it. Modes (SimCity's U-Drive-It, by way of
   Hayden): Resume keeps the entity's task context live while
   the player drives; Mission is a guided activity with an
   objective and a modest reward; Free Play is just inhabiting.
   Mission state lives on the possession session only: it is
   never written into saves or civ state, releasing mid-mission
   abandons it with no penalty beyond the lost reward, and the
   entity returns to its AI. Simulation invariants hold: a
   possessed creature still hungers, a possessed cell still
   metabolizes, a possessed ship still burns its class rules. */
function isPossessed(ref) { return !!(possession && possession.ref === ref); }
const possKeys = new Set();
let possJoyVec = { x: 0, y: 0 };
function possInputVec() {
  let x = 0, y = 0;
  if (possKeys.has("a") || possKeys.has("arrowleft")) x -= 1;
  if (possKeys.has("d") || possKeys.has("arrowright")) x += 1;
  if (possKeys.has("w") || possKeys.has("arrowup")) y -= 1;
  if (possKeys.has("s") || possKeys.has("arrowdown")) y += 1;
  if (x === 0 && y === 0 && (possJoyVec.x || possJoyVec.y)) return { x: possJoyVec.x, y: possJoyVec.y };
  const d = Math.hypot(x, y);
  return d > 0 ? { x: x / d, y: y / d } : { x: 0, y: 0 };
}
function entityDisplayName(kind, ref) {
  if (kind === "cell") return "a cell (" + cellDiet(ref) + ")";
  if (kind === "ship") return "the " + ref.cls + " ship (" + ref.mission + ")";
  const g = ref.genome && ref.genome.gen;
  const nm = g && g.genus ? g.genus + " " + g.epithet : "Creature " + ref.species;
  return kind === "sentient" ? nm + ", a sentient being" : nm;
}
function pickEntityAt(x, y) {
  if (view === "cellular") {
    let best = null, bd = 1e9;
    for (const c of cells) { const d = Math.hypot(c.x - x, c.y - y); if (d < c.r + 10 && d < bd) { bd = d; best = c; } }
    return best ? { kind: "cell", ref: best } : null;
  }
  if (view === "macro") {
    let best = null, bd = 1e9;
    for (const c of creatures) { const d = Math.hypot(c.x - x, c.y - y); if (d < c.r + 12 && d < bd) { bd = d; best = c; } }
    if (!best) return null;
    return { kind: (best.sentient || best.kind === "sentient") ? "sentient" : "creature", ref: best };
  }
  if (view === "planetary") {
    let best = null, bd = 1e9;
    for (const s of ships) { const p = shipPos(s); const d = Math.hypot(p.x - x, p.y - y); if (d < 18 && d < bd) { bd = d; best = s; } }
    return best ? { kind: "ship", ref: best } : null;
  }
  return null;
}
function selectEntity(kind, ref) {
  selectedEntity = { kind, ref };
  const chip = document.getElementById("possSelectChip");
  if (chip) {
    document.getElementById("possSelectName").textContent = "Selected: " + entityDisplayName(kind, ref);
    chip.hidden = false;
  }
}
function defaultFeaturesFor(kind) {
  if (kind === "cell") return { cilia: true, spikeReady: true };
  if (kind === "creature") return { burrow: false, stance: "calm" };
  if (kind === "sentient") return { task: "tend" };
  if (kind === "ship") return { engineMode: "cruise", freeFire: false, routeHold: false };
  return {};
}
function takePossession(kind, ref) {
  if (!kind && selectedEntity) { kind = selectedEntity.kind; ref = selectedEntity.ref; }
  if (!kind || !ref) return null;
  if (possession) releasePossession();
  possession = { kind, ref, mode: "resume", features: defaultFeaturesFor(kind), mission: null, startedAt: frame };
  if (kind === "ship") {
    const p = shipPos(ref);
    ref.manualPos = null; ref.possOffset = { x: 0, y: 0 };
    possession.shipHome = { ux: p.ux, uy: p.uy };
  }
  const chip = document.getElementById("possessionChip");
  if (chip) chip.hidden = false;
  const sel = document.getElementById("possSelectChip");
  if (sel) sel.hidden = true;
  const touch = document.getElementById("possTouch");
  if (touch && ("ontouchstart" in window || navigator.maxTouchPoints > 0)) touch.hidden = false;
  renderPossessionChip();
  showToast("You are " + entityDisplayName(kind, ref) + ". WASD or arrows to move, P or Esc to release.");
  return possession;
}
function releasePossession() {
  if (!possession) return;
  const { kind, ref } = possession;
  if (kind === "ship" && ref) {
    // Re-plot the route from where the player left the ship.
    if (ref.manualPos && ref.fromId && ref.toId) {
      const a = planetOrbitPos(findWorld(ref.fromId), W, H, false), b = planetOrbitPos(findWorld(ref.toId), W, H, false);
      const dx = b.ux - a.ux, dy = b.uy - a.uy, d2 = dx * dx + dy * dy || 1;
      ref.t = Math.max(0, Math.min(0.98, ((ref.manualPos.ux - a.ux) * dx + (ref.manualPos.uy - a.uy) * dy) / d2));
    }
    ref.manualPos = null; ref.possOffset = null;
  }
  possession = null;
  possKeys.clear();
  const chip = document.getElementById("possessionChip");
  if (chip) chip.hidden = true;
  const touch = document.getElementById("possTouch");
  if (touch) touch.hidden = true;
}
function setPossessionMode(mode) {
  if (!possession) return null;
  possession.mode = mode;
  possession.mission = null;
  if (mode === "mission") {
    const ms = availableMissions(possession.kind, possession.ref);
    if (!ms.length) {
      showToast("No mission offers itself to this one right now.");
      possession.mode = "resume";
      const sel = document.getElementById("possModeSel");
      if (sel) sel.value = "resume";
      renderPossessionChip();
      return possession;
    }
    startMission(ms[0]);
  }
  renderPossessionChip();
  return possession;
}
/* Mission templates: at least two per class, offered only when
   their preconditions honestly exist. Rewards are modest and
   paid to the right ledger: evolution points for cells,
   satiety and standing for creatures, the shelter's tallies
   for sentients, compliance for a ship's civilization. */
function availableMissions(kind, ref) {
  const out = [];
  if (kind === "cell") {
    if (cellFood.length >= 3) out.push({ id: "cell-bloom", title: "Reach the nutrient bloom before it dissipates" });
    const pred = cells.find(c => c !== ref && (c.org && (c.org.jaw || 0) >= 1) && c.mass >= ref.mass * 0.7);
    if (pred) out.push({ id: "cell-outswim", title: "Outswim the marked predator until it gives up" });
  }
  if (kind === "creature") {
    if (creatures.some(c => c !== ref && !c.sentient)) out.push({ id: "creature-hunt", title: "Hunt the marked prey" });
    const hostile = creatures.some(c => c !== ref && (c.niche === "apex" || (c.genome && c.genome.aggression > 0.55)));
    if (hostile && bodies.some(b => b.mat === "water")) out.push({ id: "creature-riskrun", title: "Reach water and drink while a predator is near" });
  }
  if (kind === "sentient") {
    if (lifeShelter) out.push({ id: "sentient-carry", title: "Carry food back to the shelter stores" });
    if (creatures.some(c => c !== ref && !c.sentient && (c.niche === "apex" || (c.genome && c.genome.aggression > 0.5))))
      out.push({ id: "sentient-driveoff", title: "Drive off the marked hostile creature" });
  }
  if (kind === "ship") {
    if (ref.mission === "trade" && ref.routeKey) out.push({ id: "ship-cargo", title: "Fly this cargo leg against the deadline" });
    if (anomalies.some(a => a.integrity > 0)) out.push({ id: "ship-scrub", title: "Scrub the anomaly threatening the lane" });
    if (comets.length) out.push({ id: "ship-comet", title: "Intercept the comet" });
  }
  return out;
}
function startMission(tpl) {
  const ref = possession.ref, kind = possession.kind;
  const m = { id: tpl.id, title: tpl.title, tLeft: 0, done: false };
  if (tpl.id === "cell-bloom") {
    const near = [...cellFood].sort((a, b) => Math.hypot(a.x - ref.x, a.y - ref.y) - Math.hypot(b.x - ref.x, b.y - ref.y)).slice(0, 3);
    m.target = { x: near.reduce((s, f) => s + f.x, 0) / near.length, y: near.reduce((s, f) => s + f.y, 0) / near.length };
    m.tLeft = 45 * 60;
  }
  if (tpl.id === "cell-outswim") {
    m.predator = cells.filter(c => c !== ref && (c.org && (c.org.jaw || 0) >= 1)).sort((a, b) => Math.hypot(a.x - ref.x, a.y - ref.y) - Math.hypot(b.x - ref.x, b.y - ref.y))[0];
    m.tLeft = 25 * 60;
  }
  if (tpl.id === "creature-hunt") {
    m.prey = creatures.filter(c => c !== ref && !c.sentient).sort((a, b) => Math.hypot(a.x - ref.x, a.y - ref.y) - Math.hypot(b.x - ref.x, b.y - ref.y))[0];
    m.lastDist = 1e9;
  }
  if (tpl.id === "creature-riskrun") {
    const w = bodies.filter(b => b.mat === "water").sort((a, b) => Math.hypot(a.x - ref.x, a.y - ref.y) - Math.hypot(b.x - ref.x, b.y - ref.y))[0];
    m.target = { x: w.x, y: w.y };
  }
  if (tpl.id === "sentient-carry") { ref.carrying = "food"; m.target = { x: lifeShelter.x, y: ref.y }; }
  if (tpl.id === "sentient-driveoff") {
    m.hostile = creatures.filter(c => c !== ref && !c.sentient && (c.niche === "apex" || (c.genome && c.genome.aggression > 0.5)))
      .sort((a, b) => Math.hypot(a.x - ref.x, a.y - ref.y) - Math.hypot(b.x - ref.x, b.y - ref.y))[0];
  }
  if (tpl.id === "ship-cargo") {
    m.startFrom = ref.fromId;
    const ts = parseFloat(ui.timescale.value) || 1;
    m.tLeft = Math.ceil(((1 - ref.t) / (0.0011 * ref.speed * ts)) * 1.6);
    possession.features.routeHold = false;
  }
  if (tpl.id === "ship-scrub") {
    m.anomaly = anomalies.filter(a => a.integrity > 0).sort((a, b) => Math.hypot(a.ux - ref.ux, a.uy - ref.uy) - Math.hypot(b.ux - ref.ux, b.uy - ref.uy))[0];
    possession.features.routeHold = true;
  }
  if (tpl.id === "ship-comet") {
    m.comet = comets[0];
    possession.features.routeHold = true;
  }
  possession.mission = m;
  showToast("Mission: " + m.title);
  return m;
}
function completeMission() {
  const m = possession.mission, ref = possession.ref, kind = possession.kind;
  if (!m) return;
  possession.mission = null;
  if (m.id === "cell-bloom" || m.id === "cell-outswim") {
    cellMeta.evo += m.id === "cell-bloom" ? 15 : 20;
    showToast("Mission complete. +" + (m.id === "cell-bloom" ? 15 : 20) + " evolution points.");
  } else if (m.id === "creature-hunt") {
    ref.food = 100; ref.energy = Math.min(100, ref.energy + 40);
    const pup = spawnCreature(ref.x + 24, ref.species, mixGenomes(ref.genome, ref.genome));
    if (pup) pup.ageSec = 0;
    showToast("Mission complete. The hunt feeds you, and the pack grows.");
  } else if (m.id === "creature-riskrun") {
    ref.water = 100; ref.food = Math.min(100, ref.food + 25);
    showToast("Mission complete. You drank, with death watching.");
  } else if (m.id === "sentient-carry") {
    ref.carrying = null; ref.food = 100; sentience.cultivated++; sentience.tended++;
    showToast("Mission complete. The shelter stores grow.");
  } else if (m.id === "sentient-driveoff") {
    sentience.tended++;
    showToast("Mission complete. The hostile is driven off.");
  } else if (m.id === "ship-cargo" || m.id === "ship-scrub" || m.id === "ship-comet") {
    const civ = civs.find(c => c.id === ref.civId);
    if (civ) { civ.compliance = Math.min(100, (civ.compliance || 0) + (m.id === "ship-cargo" ? 3 : 2)); persistCivs(); }
    showToast("Mission complete. " + (civ ? civ.name + " notes the good work." : ""));
  }
  renderPossessionChip();
}
function failMission(why) {
  if (!possession || !possession.mission) return;
  possession.mission = null;
  showToast("Mission abandoned: " + why + ". No penalty; the sea forgets.");
  renderPossessionChip();
}
function missionTick(dt) {
  const m = possession.mission, ref = possession.ref;
  if (!m) return;
  if (m.tLeft > 0) { m.tLeft -= dt; if (m.tLeft <= 0) {
    if (m.id === "cell-outswim") return completeMission();
    return failMission("the moment passed");
  } }
  if (m.id === "cell-bloom") {
    if (Math.hypot(ref.x - m.target.x, ref.y - m.target.y) < 36) completeMission();
  } else if (m.id === "cell-outswim") {
    if (!cells.includes(m.predator)) completeMission();
    else if (Math.hypot(ref.x - m.predator.x, ref.y - m.predator.y) > 520) completeMission();
  } else if (m.id === "creature-hunt") {
    if (!creatures.includes(m.prey)) { if (m.lastDist < 220) completeMission(); else failMission("the prey was lost to another fate"); }
    else {
      m.lastDist = Math.hypot(ref.x - m.prey.x, ref.y - m.prey.y);
      if (m.lastDist < ref.r + m.prey.r + 6) {
        const off = ref.genome && ref.genome.gen ? statsFromGen2(ref.genome.gen).offense : 2;
        m.prey.health -= Math.max(0.4, off) * dt * 0.5;
      }
    }
  } else if (m.id === "creature-riskrun") {
    if (Math.hypot(ref.x - m.target.x, ref.y - m.target.y) < 36) completeMission();
  } else if (m.id === "sentient-carry") {
    if (Math.abs(ref.x - m.target.x) < 30) completeMission();
  } else if (m.id === "sentient-driveoff") {
    if (!creatures.includes(m.hostile)) completeMission();
    else {
      const d = Math.hypot(ref.x - m.hostile.x, ref.y - m.hostile.y);
      if (d > 300) completeMission();
      else if (d < ref.r + m.hostile.r + 6) m.hostile.health -= 1.2 * dt;
    }
  } else if (m.id === "ship-cargo") {
    if (ref.fromId !== m.startFrom) completeMission();
  } else if (m.id === "ship-scrub") {
    if (!anomalies.includes(m.anomaly)) completeMission();
    else {
      const p = shipPos(ref);
      if (Math.hypot(p.ux - m.anomaly.ux, p.uy - m.anomaly.uy) < m.anomaly.r + 6) {
        m.anomaly.integrity -= dt * 2.2;
        if (m.anomaly.integrity <= 0) { anomalies.splice(anomalies.indexOf(m.anomaly), 1); life.anomaliesScrubbed++; persistDrake(); completeMission(); }
      }
    }
  } else if (m.id === "ship-comet") {
    if (!comets.includes(m.comet)) completeMission();
    else {
      const p = shipPos(ref);
      if (Math.hypot(p.ux - m.comet.ux, p.uy - m.comet.uy) < 14) {
        comets.splice(comets.indexOf(m.comet), 1); life.cometsStopped++; persistDrake(); completeMission();
      }
    }
  }
}
function possAction() {
  if (!possession) return;
  const { kind, ref } = possession;
  if (kind === "cell") {
    if (ref.mass >= CELL_RULES.divideMass && ref.energy >= CELL_RULES.divideEnergy && ref.divideCool <= 0) {
      if (storyMode && story.phase === 4 && !(story.cellular && story.cellular.complete) && ref.mass >= CELL_RULES.multiMass) bindDaughters(ref);
      else divideCell(ref);
    }
  } else if (kind === "creature") {
    ref.mateCool = 0;
    for (const o of creatures) if (o !== ref && o.species === ref.species && !o.sentient) { o.state = "seekmate"; o.target = ref; o.thinkT = 30; }
    showToast("You call. Somewhere, your kind answers.");
  } else if (kind === "sentient") {
    const order = ["tend", "build", "defend", "rest"];
    possession.features.task = order[(order.indexOf(possession.features.task) + 1) % order.length];
    renderPossessionChip();
  } else if (kind === "ship") {
    possession.features.engineMode = possession.features.engineMode === "full" ? "cruise" : "full";
    renderPossessionChip();
  }
}
let possAchClock = 0;
function possessionTick(dt) {
  genSeedTick(dt);
  possAchClock -= dt;
  if (possAchClock <= 0) { possAchClock = 60; instanceAchTick(); }
  if (!possession) return;
  const { kind, ref } = possession;
  const alive = kind === "cell" ? cells.includes(ref) : kind === "ship" ? ships.includes(ref) : creatures.includes(ref);
  if (!alive) { releasePossession(); return; }
  const iv = possInputVec();
  if (kind === "creature" || kind === "sentient") {
    if (!ref.burrowed && (iv.x || iv.y)) {
      const spd = kind === "sentient" ? 1.5 : Math.max(0.5, (ref.genome.speed || 1)) * 1.5;
      ref.x += iv.x * spd * dt;
      if (iv.x) ref.dir = iv.x < 0 ? -1 : 1;
      ref.walk = (ref.walk || 0) + Math.abs(iv.x) * 0.35 * dt + Math.abs(iv.y) * 0.1 * dt;
    }
    if (kind === "creature" && possession.features.stance === "attack") {
      const off = ref.genome && ref.genome.gen ? statsFromGen2(ref.genome.gen).offense : (ref.genome.aggression || 0.3) * 3;
      for (const o of creatures) if (o !== ref && Math.hypot(o.x - ref.x, o.y - ref.y) < ref.r + o.r + 8) o.health -= Math.max(0.3, off) * dt * 0.4;
    }
    if (kind === "sentient" && possession.features.task === "rest") ref.energy = Math.min(100, ref.energy + 0.3 * dt);
    // Soft camera follow on the plane.
    const cam = camOf("macro"), s = cam.scale || 1;
    const target = ref.x - (W / 2) / s;
    macroScrollX += (target - macroScrollX) * 0.08;
    clampMacroScroll();
  }
  if (kind === "cell") {
    const cam = camOf("cellular");
    cam.fx = cam.fx === null || cam.fx === undefined ? ref.x : cam.fx + (ref.x - cam.fx) * 0.1;
    cam.fy = cam.fy === null || cam.fy === undefined ? ref.y : cam.fy + (ref.y - cam.fy) * 0.1;
  }
  if (kind === "ship") {
    const f = possession.features;
    const engineMul = f.engineMode === "full" ? 1.8 : 1;
    if (f.routeHold) {
      if (!ref.manualPos) { const p = shipPos(ref); ref.manualPos = { ux: p.ux, uy: p.uy, x: p.x, y: p.y }; }
      if (iv.x || iv.y) {
        const spd = 2.4 * engineMul;
        const nx = ref.manualPos.x + iv.x * spd * dt, ny = ref.manualPos.y + iv.y * spd * dt;
        const u = stageToUnits(nx, ny);
        ref.manualPos = { ux: u.x, uy: u.y, x: nx, y: ny };
        ref.ux = u.x; ref.uy = u.y;
      }
    } else if (ref.mission !== "patrol" && ref.fromId && ref.toId) {
      const ts = parseFloat(ui.timescale.value) || 1;
      ref.t += dt * ts * 0.0011 * ref.speed * engineMul;
      delete ref.manualPos;
      const base = shipPos(ref);
      ref.possOffset = ref.possOffset || { x: 0, y: 0 };
      if (iv.x || iv.y) { ref.possOffset.x += iv.x * 1.6 * dt; ref.possOffset.y += iv.y * 1.6 * dt; }
      ref.possOffset.x *= 0.995; ref.possOffset.y *= 0.995;
      ref.manualPos = { ux: base.ux, uy: base.uy, x: base.x + ref.possOffset.x, y: base.y + ref.possOffset.y };
      ref.ux = ref.manualPos.ux; ref.uy = ref.manualPos.uy;
      if (ref.t >= 1) { arriveShip(ref); ref.manualPos = null; ref.possOffset = { x: 0, y: 0 }; }
    }
    const cam = camOf("planetary");
    const p = shipPos(ref);
    cam.fx = cam.fx === null || cam.fx === undefined ? p.x : cam.fx + (p.x - cam.fx) * 0.1;
    cam.fy = cam.fy === null || cam.fy === undefined ? p.y : cam.fy + (p.y - cam.fy) * 0.1;
  }
  if (possession.mode === "mission") missionTick(dt);
  if ((frame & 7) === 0) renderPossessionChip();
}
function renderPossessionChip() {
  if (!possession) return;
  const name = document.getElementById("possName");
  if (name) name.textContent = "You are " + entityDisplayName(possession.kind, possession.ref);
  const modeSel = document.getElementById("possModeSel");
  if (modeSel && modeSel.value !== possession.mode) modeSel.value = possession.mode;
  const feat = document.getElementById("possFeatures");
  if (feat) {
    const f = possession.features, k = possession.kind;
    let h = "";
    if (k === "cell") {
      h = "<label><input type='checkbox' id='pfCilia' " + (f.cilia ? "checked" : "") + "> cilia current</label>" +
          "<label><input type='checkbox' id='pfSpike' " + (f.spikeReady ? "checked" : "") + "> spikes ready</label>" +
          "<button type='button' id='pfDivide'>Divide</button>";
    } else if (k === "creature") {
      h = "<label><input type='checkbox' id='pfBurrow' " + (f.burrow ? "checked" : "") + "> burrow</label>" +
          "<label>Stance <select id='pfStance'><option value='calm'>Calm</option><option value='flee'>Flee</option><option value='attack'>Attack</option></select></label>" +
          "<button type='button' id='pfMate'>Mate call</button>";
    } else if (k === "sentient") {
      h = "<label>Task <select id='pfTask'><option value='tend'>Tend</option><option value='build'>Build</option><option value='defend'>Defend</option><option value='rest'>Rest</option></select></label>";
    } else if (k === "ship") {
      h = "<label>Engine <select id='pfEngine'><option value='cruise'>Cruise</option><option value='full'>Full thrust</option></select></label>" +
          "<label><input type='checkbox' id='pfFire' " + (f.freeFire ? "checked" : "") + "> weapons free</label>" +
          "<label><input type='checkbox' id='pfHold' " + (f.routeHold ? "checked" : "") + "> route held</label>";
    }
    feat.innerHTML = h;
    const wire = (id, ev, fn) => { const e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
    wire("pfCilia", "change", e => { possession.features.cilia = e.target.checked; });
    wire("pfSpike", "change", e => { possession.features.spikeReady = e.target.checked; });
    wire("pfDivide", "click", () => possAction());
    wire("pfBurrow", "change", e => { possession.features.burrow = e.target.checked; possession.ref.burrowed = e.target.checked; });
    wire("pfStance", "change", e => { possession.features.stance = e.target.value; });
    wire("pfMate", "click", () => possAction());
    wire("pfTask", "change", e => { possession.features.task = e.target.value; possession.ref.possTask = e.target.value; });
    wire("pfEngine", "change", e => { possession.features.engineMode = e.target.value; });
    wire("pfFire", "change", e => { possession.features.freeFire = e.target.checked; });
    wire("pfHold", "change", e => { possession.features.routeHold = e.target.checked; if (!e.target.checked) possession.ref.manualPos = null; });
    const st = document.getElementById("pfStance"); if (st) st.value = f.stance || "calm";
    const tk = document.getElementById("pfTask"); if (tk) tk.value = f.task || "tend";
    const en = document.getElementById("pfEngine"); if (en) en.value = f.engineMode || "cruise";
  }
  const line = document.getElementById("possMissionLine");
  if (line) {
    if (possession.mode === "mission" && possession.mission) {
      const m = possession.mission;
      line.textContent = "Mission: " + m.title + (m.tLeft > 0 ? " (" + Math.ceil(m.tLeft / 60) + "s)" : "");
    } else if (possession.mode === "mission") line.textContent = "Mission complete. Release, or pick a mode.";
    else if (possession.mode === "free") line.textContent = "Free play. Stay as long as you like.";
    else line.textContent = "Resume: its task stays live while you drive.";
  }
}

/* ---------- v22 wiring ---------- */
(function wireV22() {
  const on = (id, ev, fn) => { const e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
  on("possTakeBtn", "click", () => takePossession());
  on("possReleaseBtn", "click", () => releasePossession());
  on("possModeSel", "change", e => setPossessionMode(e.target.value));
  on("possActionBtn", "click", () => possAction());
  on("menuGuide", "click", () => {
    for (const p of ["journeyPanel", "profilePanel", "explorerPanel"]) document.getElementById(p).classList.remove("open");
    renderGuide();
    document.getElementById("guidePanel").classList.toggle("open");
  });
  on("menuExplorer", "click", () => {
    for (const p of ["journeyPanel", "profilePanel", "guidePanel"]) document.getElementById(p).classList.remove("open");
    instanceAchTick();
    renderExplorer();
    document.getElementById("explorerPanel").classList.toggle("open");
  });
  on("guideKingdomSel", "change", () => renderGuide());
  on("guideWorldSel", "change", () => renderGuide());
  on("explorerLayerSel", "change", () => renderExplorer());
  on("explorerFilterSel", "change", () => renderExplorer());
  on("studioBtn", "click", () => openStudio());
  on("studioExit", "click", () => document.getElementById("studioOverlay").classList.remove("open"));
  on("studioApplyBtn", "click", () => applyStudioPaint());
  on("studioCivSel", "change", e => {
    studioCivId = e.target.value;
    const civ = civs.find(c => c.id === studioCivId);
    if (civ) {
      const p = civPaint(civ);
      document.getElementById("studioStyleSel").value = p.style;
      document.getElementById("studioSchemeSel").value = p.scheme;
      document.getElementById("studioSurfaceSel").value = p.surface;
      document.getElementById("studioMaterialSel").value = p.material;
    }
    renderStudioPreview();
  });
  // Possession keys: WASD and arrows steer, P takes or releases,
  // Esc releases, F is the context action.
  document.addEventListener("keydown", e => {
    const tag = (e.target && e.target.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    const k = e.key.toLowerCase();
    if (possession && ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      possKeys.add(k);
      if (k.startsWith("arrow")) e.preventDefault();
    }
    if (k === "p") {
      if (possession) releasePossession();
      else if (selectedEntity) takePossession();
    }
    if (k === "escape") {
      if (possession) releasePossession();
      else if (selectedEntity) { selectedEntity = null; const c = document.getElementById("possSelectChip"); if (c) c.hidden = true; }
    }
    if (k === "f" && possession) possAction();
  });
  document.addEventListener("keyup", e => { possKeys.delete(e.key.toLowerCase()); });
  // The touch joystick: drag inside the ring to steer.
  const joy = document.getElementById("possJoy");
  if (joy) {
    const setFromEvent = e => {
      const r = joy.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      const dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const d = Math.hypot(dx, dy);
      possJoyVec = d > 1 ? { x: dx / d, y: dy / d } : { x: dx, y: dy };
    };
    joy.addEventListener("touchstart", setFromEvent, { passive: true });
    joy.addEventListener("touchmove", setFromEvent, { passive: true });
    joy.addEventListener("touchend", () => { possJoyVec = { x: 0, y: 0 }; });
    joy.addEventListener("pointerdown", setFromEvent);
    joy.addEventListener("pointerup", () => { possJoyVec = { x: 0, y: 0 }; });
  }
})();

/* Node smoke-test exports (no effect in the browser). */
if (typeof module !== "undefined" && module.exports) {
  module.exports = { TYPES, ATOMS, MATERIALS, BANK, BANK_CATS, MILESTONES, WORLDS,
    CELL_RULES, ORGANELLES, ORGANELLE_BY_ID, ORG_CAP, freshCellMeta, cellRand, cellFlowAt,
    freshOrg, makeCell, spawnCell, playerCell, cellStats, cellDiet, cellOrgTotal, cellRadius,
    spawnCellFood, spawnCellToxin, seedCellPond, seedStoryPool, resetCellForTest,
    stepCellBody, solveCellMembrane, stepOneCell, stepCellular, steerPlayerCell,
    gainCellMass, cellConsumeFood, cellBite, divideCell, bindDaughters, killCell, gustCellular,
    getCells: () => cells, getCellFood: () => cellFood, getCellToxins: () => cellToxins,
    getCellMeta: () => cellMeta, getCellPointer: () => cellPointer,
    openCellEditor, closeCellEditor, addOrganelle, removeOrganelle, cellEditorHTML, renderCellEditor, syncCellUI,
    evalCellularGoal, completeCellularPhase, cellularLegacy, cellularLegacyPhoto, nicheBiasFor, storyPhaseView,
    TOOL_DEFS, toolsForView, activeTool, setTool, cycleTool, syncToolUI, getToolByView: () => toolByView,
    grabRadius, grabPull, grabFling, removeToolAt, GRAB_BODY_MASS, gustToolAt,
    planetaryGrabStart, planetaryGrabMove, planetaryGrabRelease,
    panBy, navPanState, panFling, navVelocity, stepNavInertia, clearPan,
    isPanPointer, setSpaceHeld, getSpaceHeld, syncNavCursor, camEffFocus,
    formulaFor, sigFor, detectMolecules, macroFloorHit, serverCounters,
    spawnAtom, spawnBody, stepMolecular, stepMacro,
    MACRO_RULES, FORM_LABELS, makeMacroBody, macroWeightedCount,
    planWaterMerge, applyWaterMerge, mergedWaterBody, planSplash, splashBodies,
    planRockFuse, fuseRocks, planFracture, fractureBodies, gustAt, eraseAt,
    QCOMPONENTS, QPRODUCTS, findCombine, applyCombine, makeQProduct,
    spawnQ, stepQuantum,
    makeWelcome, drawWelcome, sampleTextPoints, pointsFromAlpha, sampleFromAlpha, WELCOME_MAX,
    enterGame, loadProfileAndEnter, getWelcomeAnim: () => welcomeAnim,
    setSessionForTest: x => { session = x; },
    TREE_NODES, treeStates, computeStackHeight,
    storyMarkBuilt, reachCheckpoint, evalAtomStability, evalWorldGoal, evalLifeGoal, evalChainGoal, storyMoleculeBuilt,
    CHAIN_RULES, NICHES, NICHE_BY_ID, NICHE_PROFILES, NICHE_BEHAVIORS,
    nicheWorldState, nicheHolder, nicheStateOf, chainAllFilled, nicheAnchor,
    claimNiche, noteNicheBehavior, stepNiches, chainListHTML, renderChainPanel,
    FRUIT_RULES, PLANT_NICHES, PLANT_NICHE_BY_ID, PLANT_EVAL_ORDER,
    plantContextAt, plantContextGlobal, plantTriggerFor, plantHolder, plantNicheStateOf,
    gardenAllFilled, fruitListHTML, renderFruitPanel, stepPlants, latchMutate, isMutateActive,
    onPlantMutated, findCactus, evalGardenGoal,
    getMutateActive: () => mutateActive, getEcoTreeEaten: () => ecoTreeEaten,
    findFood, findWater, completeEpilogue, derivePlanetFromMacro,
    getNicheHold: () => nicheHold, isChainFullLatched: () => chainFullLatch,
    getStory: () => story, getStorySaves: () => storySaves,
    setStoryMode: v => { storyMode = !!v; },
    startStory, exitStory, renderStoryScreen, renderSaves,
    resetStoryForTest,
    LIFE_RULES, LOG_LEN, logAngleNorm, detectShelter,
    poolIsStagnant, poolIsFresh, makeTree, treeEnv, treeStageFor, growTree, plantSeed, uprootTree, uprootAt,
    randomGenome, mixGenomes, buildParts, makeCreature, spawnCreature, collapseParts, killCreature,
    drinkFromPool, thinkCreature, stepCreatures, stepLife, runAnomaly, spawnAnomalyCreature,
    getTrees: () => trees, getCreatures: () => creatures, getLifeShelter: () => lifeShelter,
    resetEcoForTest,
    getState: () => ({ atoms, bonds, bodies, life, trees, creatures, sentience }),
    getQ: () => qparts,
    spawnParticle: spawn, getParticles: () => particles, clearParticles: () => { particles = []; holes = []; },
    stepParticle, getStats: () => stats,
    countersShape: () => serverCounters(),
    ZOOM_BANDS, ZOOM_LABELS, zoomBandForValue, zoomViewForValue, zoomValueForView,
    PLANET_MAX, PLANET_PROPS, PLANET_DEFAULTS, COSMIC_STEP, PLANETS_KEY,
    makePlanetRecord, planetPropSummary, planetGroundTint, hexLerp, hexRgb, clamp01,
    applyCosmicTool, applyCosmicStamp, isTerraform, planetLayout, hash01,
    createPlanet, removePlanet, selectPlanet, setMacroPlanet, goToView, stepZoom,
    switchView, updateZoomUI, syncZoomBar, planetaryPointer,
    macroSceneKey, serializeMacroBodies, deserializeMacroBodies,
    persistPlanets, loadPlanets, persistMacroScene, loadPersistedMacroScene,
    getPlanets: () => planets, getSelectedPlanetId: () => selectedPlanetId,
    getCurrentMacroPlanetId: () => currentMacroPlanetId, currentPlanet, currentMacroPlanet,
    // Orbital Mechanics + Planet Seeds v12 exports
    ORBIT_RULES, ORBITS_KEY, orbitScale, orbitCircularSpeed, formationBand,
    ensureOrbit, planetOrbitPos, planetVelocityUnits, planetDisplayR, orbitAccel, orbitStepBody,
    dropSeed, getSeeds: () => seeds, stepOrbits, formPlanetFromCluster,
    getMoons: () => moons, moonsOf, moonScreenPos, findWorld,
    persistOrbits, loadOrbits, restoreOrbits, restorePlanets,
    planetWorldMult, macroWorldW, getWorldMult: () => worldMult,
    setWorldMultForTest: v => { worldMult = v; },
    getView: () => view, isStoryMode: () => storyMode, resetPlanetsForTest,
    SOL_KEY, getSol, setSol, solLocked, solFactor, updateSolUI,
    WEATHER_RULES, PHENOMENA, PHENOMENON_BY_ID, WEATHER_EVENT_DUR,
    freshWeather, getWeather: () => weather, resetWeatherForTest,
    evaporationApplies, looseEvaporationApplies, spawnVapor, evaporatePoolUnit,
    stepEvaporation, stepVapor, formCloud, currentConditions, phenomenonReady,
    weatherStateOf, weatherListHTML, renderWeatherPanel, witnessWeather,
    weatherDanger, creatureSheltered, startWeatherEvent, maybeStartWeather,
    addRainWater, lightningStrike, spawnHail, stepWeather, stepWeatherEvent,
    solExtremeState, solarFlare, snowSpeedFactor, moveToward,
    starLayout, applyStarTool, getStarSelected: () => starSelected,
    setStarSelectedForTest: v => { starSelected = !!v; },
    // Terrain, Climate, Pattern Weather + Achievement Weather v10 exports
    TERRAIN_RULES, CLIMATES, CLIMATE_ZONES, freshTerrain, normalizeTerrain,
    getTerrain: () => terrain,
    setTerrainForTest: t => { terrain = t ? normalizeTerrain(t) : freshTerrain(); },
    groundY, groundOffsetAt, groundSlope, altitudeAt, localTempAt, editTerrain,
    precipKindAt, altitudeGrowthFactor, zoneIndexAt, deriveZoneClimate,
    zoneFactors, deriveClimates, refreshClimates, climateAt, climateFactorAt, sceneWetness,
    WEATHER_DAY_LEN, DAY_PHASES, dayPhaseAt, PATTERN_NAMES,
    getPattern: () => weather.pattern, stepPattern,
    CELEBRATION_WEIGHTS, pickCelebrationKind, celebrationEligible,
    fireCelebration, celebrate, getCelebrationPending: () => celebrationPending,
    homeMacroScene, unlock, applyServerJourney,
    getAch: () => ach, setSolValueForTest: v => { solValue = v; },
    // Quantum Phenomena + Atomic discovery gate v11 exports
    DISCOVERIES_KEY, getDiscoveries: () => ({ proton: discoveries.proton, neutron: discoveries.neutron, hydrogen: discoveries.hydrogen }),
    atomicUnlocked, noteDiscovery, resetDiscoveriesForTest, onQuantumProduct, ATOMIC_LOCK_MSG,
    QP_DEFS, QP_LINES, qpFieldEnergy, qpFire, qpTunnel, qpVirtualPair, qpEntangle,
    qpSuperpose, qpDecay, qpFluctuate, qpWormholePair, stepQuantumPhenomena,
    qpListHTML, renderQPPanel, resetQPForTest, resetQPTransient,
    getQPLinks: () => qpLinks, getQPGhosts: () => qpGhosts,
    getQPWormhole: () => qpWormhole, getQPWitnessed: () => [...qpWitnessed],
    // Sentience v13 exports
    SENTIENCE_RULES, SENTIENCE_CONDITIONS, LOCKED_REASON, freshSentience,
    getSentience: () => sentience, setSentienceForTest: s => { sentience = s; },
    sceneForPlanet, sentientCount, climateSetOf, sentienceConditions, sentienceReady,
    sentienceStage, lockEcosphere, getLockConfirmId: () => lockConfirmId,
    macroLockedNow, macroLockReason, refuseLocked,
    maybeDawn, dawnSentience, stepSentience, stepSentiencePlanetary, stepSentienceRoll,
    sentientGenome, mixSentientGenomes, buildSentientParts, makeSentient, spawnSentient,
    reproduceSentient, killSentient, thinkSentient, actSentient, stepSentients,
    bareSoilFor, sentiencePanelHTML, renderSentiencePanel, evalSentGoal,
    drawSentient, noteSentientBorn,
    DENSITY_VIEWS, getDensity, setDensity, densityRank, densityGhosted, syncDensityUI,
    getViewDensity: () => viewDensity,
    ENERGY_RULES, INFRA_ITEMS, ensureInfra, infraCapacity, infraUsed, infraSurfaceUsed,
    energyBankCap, energyClassLabel, planetEnergy, governorBuild, settleEnergy, transferInfra, energyLineHTML,
    // States of Matter, Wind, Weight, Heat v16 exports
    MATTER_STATES, matterStateFor, refreshMatterState, matterFlowSpeed,
    computeMatterClusters, floodFillClusters, poolClusters, poolRepresentatives, poolClusterFor,
    poolBodyCount, poolFreshAge, setPoolFreshAge, adjustPoolFreshAge,
    updateMatterClusters, applyMatterSprings, tearMatterCluster, growPoolUnit,
    SETTLE_RULES, clusterMassOf, settleThresholdFor, clusterSettles, setClusterSettled, breakSettle,
    clusterImpulseResponse, applyClusterImpulse, bodyMobility, computePressures,
    COMPACT_RULES, stepCompaction, compressionFactorFor, bodyDensity, stepCompression,
    FRICTION_PAIRS, frictionBetween, frictionHeat,
    HEAT_RULES, CONDUCTIVITY, conductivityOf, ambientTempAt, bodyTemp, conductPair, depositHeat, stepHeat,
    FLUID_RULES, bodyImmersed, stepBuoyancy, patternValueAt, patternPhaseFor,
    WIND_RULES, ensureWindState, windSpeedOf, windDirXOf, windPeakOf, windAltitudeFactor,
    windDirectionWord, windStrengthWord, evaporationWindFactor, precipOffsetX, stepWind, windLineHTML,
    // Navigation + Welcome v15 exports
    CAM_MIN, CAM_MAX, cameras, camOf, getCamScale, setCamScale, resetCamera,
    screenToWorld, worldToScreen, beginCamera, endCamera, updateCamUI,
    eraseRadius, gustRadius, brushRadiusFor, brushRingStyleFor, brushRingState, drawBrushRing, setBrushForTest, currentItem,
    getMacroScrollX: () => macroScrollX,
    setMacroScrollX: v => { macroScrollX = v; clampMacroScroll(); },
    macroViewportW, macroMaxScroll, clampMacroScroll, wrapWorldX, syncPlaneSlider,
    TOAST_HOLD_MS, TOAST_QUEUE_MAX, showToast, toastAdvance, toastState, resetToastForTest,
    BATTLE_RULES, beginBattle, activeBattle, stepBattle, resolveBattle, battlePress, battleWithdraw,
    setBattleInfluence, setBattlePresentation, battleFleetFor, formationSlot, battleProjected, battleOpts,
    conquestStrengths, swarmStrengths, getSpaceDebris: () => spaceDebris, stepSpaceDebris,
    ecosphereReport, ecosphereCardHTML, STRIP_MATRIX, applyStripMatrix, updateModeTag, updateToolReadout,
    showManualSection, renderBattlePanel, syncPlanetOpenSel,
    WELCOME_STAGES, WELCOME_MACRO_COLORS, welcomeLAnchor, drawWelcomeCraft,
    // Drake's Equation v14 exports
    DRAKE_RULES, DRAKE_STAGE_NAMES, WAR_TIERS, CIVS_KEY, DRAKE_KEY,
    getCivs: () => civs, getShips: () => ships, getAnomalies: () => anomalies,
    getComets: () => comets, getDrakeEvents: () => drakeEvents, getDrakeNow: () => drakeNow,
    setDrakeRng, drakeSeededRng, drakeEvent, hslHex,
    generateCivIdentity, freshCiv, foundCivilization, civForHome, civForPlanet,
    onPlanetRevolution, currentRev, worldName,
    planetResources, civResources, habitability, totalPop, securityPop,
    settleCivRevolution, civExtinction, advanceStage, progressStage, attemptLaunch,
    routesFor, routeValue, routeDistance, routeKey, colonyTradeShare,
    generateDesignLanguage, rollClassDesign, generateDesigns, applyRefits,
    makeShip, removeShip, destroyShip, stepShips, shipPos, arriveShip,
    bestColonyTarget, launchScout, launchColonyShip, resolveColonyArrival,
    foundColonyHere, resolveFirstContact, maybeGoRogue, maybeRejoin,
    checkWeapons, maybeLaunchConquest, resolveConquest,
    phenomenaActive, defenseEffectScale, spawnAnomaly, spawnComet, stepPhenomena,
    scrubAnomalyAt, explodeComet, deflectComet, drakePointerDown, drakePointerDrag,
    applyAnomalyPassThrough, applyCometImpact, ensureHaulers, civMissionTick, stepDrake,
    raiseBanner, bannerGlyph, bannerMarkerFor, drawBannerGlyph, drawFlagRaise, drawDrakeSpace,
    drakeFactorsHTML, drakePanelHTML, renderDrakePanel, evalDrakeGoal, resetDrakeForTest,
    // Badges + features (v17)
    BADGES, BADGE_BY_ID, hasBadge, awardBadge, noteAttemptFailed, noteDiplomacy,
    noteStormImpact, checkLaserFocus, checkCivBadges, normalizeCiv,
    FEATURE_RULES, civManages, featureState, shipyardActive, xenoActive,
    toggleShipyard, toggleXeno, attemptContact,
    LASER_RULES, laserStateFor, laserCapacityFor, laserPlatformFor, laserRangeFor,
    laserFireAt, stepLaser, planetAtPoint,
    HIDDEN_PARTICLES, HIDDEN_BY_ID, ACCEL_PARTICLES, hiddenForPair, revealHidden,
    unitsToStage, stageToUnits, storyBankItems,
    hiddenBankItems, enterAccelerator, exitAccelerator, acceleratorFire,
    stepAccelerator, drawAccelerator, backgroundSpec, paintBackground,
    badgeRowHTML, featureLinesHTML, renderFeatureButtons, seedOpeningScene, OPENING_SCENES,
    // Tech Levels, the Workshop, and the Cov'Tech Bank (v18)
    TECH_LEVEL_NAMES, TECH_BADGES, TECH_STEPS, WORKSHOP_ITEMS, TECH_RULES,
    freshTech, techOf, techForPlanet, techScoreOf, techStepBanked, techStepOpen,
    techProductionFactor, techAutoEnabled, advanceTechLevel, awardTechBadge,
    bankTechResult, bankIntoTech, bankedComposition, colonyLaunchBlock,
    wsLinks, wsAdjacency, wsComponents, enclosureOf,
    evalWheelAssembly, evalEngineAssembly, evalPowerAssembly, evalHullAssembly,
    evalLifeSupportAssembly, evalTechStep, autoAssemble, autoBankStep, autoManageTech,
    workshopToolbox, techLineHTML, evalTechGoal,
    enterWorkshop, exitWorkshop, runWorkshopTest, bankWorkshopBuild,
    // The Dyson Accord, Chaos & Order, the rogue lifecycle,
    // and the Density wash (v19)
    ENERGY_TIERS, DYSON_RULES, ORDER_RULES, BREAKAWAY_RULES, DYSON_KEY,
    getDyson: () => dyson, freshDyson, resetDysonState, persistDysonState,
    energyTierName, energyGenMult, checkEnergyTier,
    orderGenMult, orderSecMult, orderTradeMult, orderFortitudeAdjust,
    deriveOrder, activateOrder, flipOrder, meanPlanetFortitude, checkOrderReform, noteWar,
    dysonCooperation, dysonShareWeight, settleDyson, dysonCompensated, effectiveSol,
    dysonDimFactor, dysonStarLine, resolveSwarmWar, maybeSwarmWar,
    breakawayStable, generateSovereignIdentity, claimSovereignty,
    breakawayJoinCandidate, joinBreakaway, goQuiet, stepBreakaway,
    dysonLineHTML, drawDysonSwarm, drawMacroIndustry, drawMacroRuins, evalDysonGoal,
    densityWash, densityBgColor,
    get wsSession() { return wsSession; },
    get hiddenUnlocked() { return hiddenUnlocked; },
    get accelStock() { return accelStock; },
    get accelSession() { return accelSession; },
    get laserArm() { return laserArm; },
    get laserBeams() { return laserBeams; },
    // The Generator Build (v22): seeded foundation, creature and
    // vegetation generators, ship baking and the Design Studio,
    // the Field Guide, the Achievement Explorer, possession.
    genAlea, genNoise2D, genLSystemRun, genPick, genHashStr, speciesNameFor,
    registerSpecies, get speciesRegistry() { return speciesRegistry; },
    generateGen2, statsFromGen2, nicheQualifies, legacyFromGen2, genCanonical, genDistance,
    ensureCreatureGen, ensureSentientGen, inheritGen2, genSummary,
    basePlantTraits, plantRuleRecord, plantFormFor, plantDistance, inheritPlantTraits,
    plantNicheQualifies, germinationFit, assignPlantSpecies, genSeedTick,
    biodiversityFactor,
    BAKE_STAGES, PAINT_STYLES, PAINT_SURFACES, PAINT_MATERIALS, PAINT_SCHEMES,
    defaultPaint, civPaint, bakeSeedFor, bakeShipSprite, bakeHash, bakeForDesign,
    bakeCellColor, shadeHex, drawBakeGrid, openStudio, renderStudioPreview, applyStudioPaint,
    get studioCivId() { return studioCivId; },
    guideEntries, guideHTML, guideDetailHTML, renderGuide,
    STORY_ACH, isStoryAch, instanceEarnedSet, profileEarnedSet, noteInstanceEarn,
    instanceAchTick, explorerCounts, explorerHTML, renderExplorer,
    get serverJourneySeen() { return serverJourneySeen; },
    isPossessed, possInputVec, possKeys, pickEntityAt, selectEntity, takePossession,
    releasePossession, setPossessionMode, availableMissions, startMission,
    completeMission, failMission, missionTick, possAction, possessionTick,
    renderPossessionChip, entityDisplayName, defaultFeaturesFor,
    get possession() { return possession; },
    get selectedEntity() { return selectedEntity; },
    refreshViewOptions };
}

refreshViewOptions(); buildBankCats(); updateReadout();
syncLabels(); renderJourney(); resize(); requestAnimationFrame(loop);
