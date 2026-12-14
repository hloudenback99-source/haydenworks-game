/* sim-fixtures.js - the Simulator Wing's shared fixture module.
   Loaded by every Simulator page before its own shipped blocks.
   The tables and laws in the first half are the shipped game's,
   lifted verbatim from game.js (2.08.0-gui4); the second half is
   the wing's fixture furniture, marked where it stands. */
"use strict";

/* ===== SHIPPED CODE, VERBATIM (game.js): the seeded stream and color doors ===== */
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
function hash01(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}
function hexRgb(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbHex(rgb) {
  return "#" + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
function hexLerp(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b), k = Math.max(0, Math.min(1, t));
  return rgbHex(ca.map((v, i) => v + (cb[i] - v) * k));
}
function clamp01(v) { return Math.max(0, Math.min(1, v)); }


/* ===== SHIPPED CODE, VERBATIM (game.js): the Atomic view's particle table ===== */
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


/* ===== SHIPPED CODE, VERBATIM (game.js): the Quantum view's component and product tables, and the combine law ===== */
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
function applyCombine(list, plan) {
  const rest = list.filter(e => plan.consumed.indexOf(e.id) === -1);
  rest.push(makeQProduct(plan.product, plan.x, plan.y, plan.vx, plan.vy));
  return rest;
}


/* ===== SHIPPED CODE, VERBATIM (game.js): the accelerator's hidden-particle table (the subatomic steps consult it too) ===== */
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


/* ===== SHIPPED CODE, VERBATIM (game.js): the one random door and its seeding ===== */
let drakeRng = Math.random;
function setDrakeRng(fn) { drakeRng = typeof fn === "function" ? fn : Math.random; }


/* ===== SHIPPED CODE, VERBATIM (game.js): the Molecular view's element table, isotopes, and the molecule census ===== */
const ATOMS = {
  H: { sym: "H", name: "Hydrogen", z: 1, cat: "Reactive Nonmetals", color: "#cfd8dc", r: 7, mass: 1, valence: 1 },
  He: { sym: "He", name: "Helium", z: 2, cat: "Noble Gases", color: "#d9ffff", r: 8, mass: 4, valence: 0 },
  Li: { sym: "Li", name: "Lithium", z: 3, cat: "Alkali Metals", color: "#cc80ff", r: 10, mass: 7, valence: 1 },
  Be: { sym: "Be", name: "Beryllium", z: 4, cat: "Alkaline Earth", color: "#c2ff00", r: 9, mass: 9, valence: 2 },
  B: { sym: "B", name: "Boron", z: 5, cat: "Metalloids", color: "#ffb5b5", r: 8, mass: 11, valence: 3 },
  C: { sym: "C", name: "Carbon", z: 6, cat: "Reactive Nonmetals", color: "#909090", r: 8, mass: 12, valence: 4 },
  N: { sym: "N", name: "Nitrogen", z: 7, cat: "Reactive Nonmetals", color: "#3050f8", r: 8, mass: 14, valence: 3 },
  O: { sym: "O", name: "Oxygen", z: 8, cat: "Reactive Nonmetals", color: "#ff0d0d", r: 8, mass: 16, valence: 2 },
  F: { sym: "F", name: "Fluorine", z: 9, cat: "Reactive Nonmetals", color: "#90e050", r: 8, mass: 19, valence: 1 },
  Ne: { sym: "Ne", name: "Neon", z: 10, cat: "Noble Gases", color: "#b3e3f5", r: 8, mass: 20, valence: 0 },
  Na: { sym: "Na", name: "Sodium", z: 11, cat: "Alkali Metals", color: "#ab5cf2", r: 10, mass: 23, valence: 1 },
  Mg: { sym: "Mg", name: "Magnesium", z: 12, cat: "Alkaline Earth", color: "#8aff00", r: 10, mass: 24, valence: 2 },
  Al: { sym: "Al", name: "Aluminium", z: 13, cat: "Post-transition Metals", color: "#bfa6a6", r: 10, mass: 27, valence: 3 },
  Si: { sym: "Si", name: "Silicon", z: 14, cat: "Metalloids", color: "#f0c8a0", r: 9, mass: 28, valence: 4 },
  P: { sym: "P", name: "Phosphorus", z: 15, cat: "Reactive Nonmetals", color: "#ff8000", r: 9, mass: 31, valence: 5 },
  S: { sym: "S", name: "Sulfur", z: 16, cat: "Reactive Nonmetals", color: "#ffff30", r: 9, mass: 32, valence: 6 },
  Cl: { sym: "Cl", name: "Chlorine", z: 17, cat: "Reactive Nonmetals", color: "#1ff01f", r: 10, mass: 35, valence: 1 },
  Ar: { sym: "Ar", name: "Argon", z: 18, cat: "Noble Gases", color: "#80d1e3", r: 9, mass: 40, valence: 0 },
  K: { sym: "K", name: "Potassium", z: 19, cat: "Alkali Metals", color: "#8f40d4", r: 11, mass: 39, valence: 1 },
  Ca: { sym: "Ca", name: "Calcium", z: 20, cat: "Alkaline Earth", color: "#3dff00", r: 10, mass: 40, valence: 2 },
  Sc: { sym: "Sc", name: "Scandium", z: 21, cat: "Transition Metals", color: "#e6e6e6", r: 10, mass: 45, valence: 3 },
  Ti: { sym: "Ti", name: "Titanium", z: 22, cat: "Transition Metals", color: "#bfc2c7", r: 10, mass: 48, valence: 4 },
  V: { sym: "V", name: "Vanadium", z: 23, cat: "Transition Metals", color: "#a6a6ab", r: 10, mass: 51, valence: 3 },
  Cr: { sym: "Cr", name: "Chromium", z: 24, cat: "Transition Metals", color: "#8a99c7", r: 10, mass: 52, valence: 3 },
  Mn: { sym: "Mn", name: "Manganese", z: 25, cat: "Transition Metals", color: "#9c7ac7", r: 10, mass: 55, valence: 2 },
  Fe: { sym: "Fe", name: "Iron", z: 26, cat: "Transition Metals", color: "#e06633", r: 10, mass: 56, valence: 3 },
  Co: { sym: "Co", name: "Cobalt", z: 27, cat: "Transition Metals", color: "#f090a0", r: 10, mass: 59, valence: 2 },
  Ni: { sym: "Ni", name: "Nickel", z: 28, cat: "Transition Metals", color: "#50d050", r: 10, mass: 59, valence: 2 },
  Cu: { sym: "Cu", name: "Copper", z: 29, cat: "Transition Metals", color: "#c88033", r: 10, mass: 64, valence: 2 },
  Zn: { sym: "Zn", name: "Zinc", z: 30, cat: "Transition Metals", color: "#7d80b0", r: 10, mass: 65, valence: 2 },
  Ga: { sym: "Ga", name: "Gallium", z: 31, cat: "Post-transition Metals", color: "#c28f8f", r: 10, mass: 70, valence: 3 },
  Ge: { sym: "Ge", name: "Germanium", z: 32, cat: "Metalloids", color: "#668f8f", r: 10, mass: 73, valence: 4 },
  As: { sym: "As", name: "Arsenic", z: 33, cat: "Metalloids", color: "#bd80e3", r: 10, mass: 75, valence: 3 },
  Se: { sym: "Se", name: "Selenium", z: 34, cat: "Reactive Nonmetals", color: "#ffa100", r: 9, mass: 79, valence: 2 },
  Br: { sym: "Br", name: "Bromine", z: 35, cat: "Reactive Nonmetals", color: "#a62929", r: 10, mass: 80, valence: 1 },
  Kr: { sym: "Kr", name: "Krypton", z: 36, cat: "Noble Gases", color: "#5cb8d1", r: 10, mass: 84, valence: 0 },
  Rb: { sym: "Rb", name: "Rubidium", z: 37, cat: "Alkali Metals", color: "#702eb0", r: 11, mass: 85, valence: 1 },
  Sr: { sym: "Sr", name: "Strontium", z: 38, cat: "Alkaline Earth", color: "#00ff00", r: 11, mass: 88, valence: 2 },
  Y: { sym: "Y", name: "Yttrium", z: 39, cat: "Transition Metals", color: "#94ffff", r: 10, mass: 89, valence: 3 },
  Zr: { sym: "Zr", name: "Zirconium", z: 40, cat: "Transition Metals", color: "#94e0e0", r: 10, mass: 91, valence: 4 },
  Mo: { sym: "Mo", name: "Molybdenum", z: 42, cat: "Transition Metals", color: "#54b5b5", r: 10, mass: 96, valence: 4 },
  Ag: { sym: "Ag", name: "Silver", z: 47, cat: "Transition Metals", color: "#c0c0c0", r: 10, mass: 108, valence: 1 },
  Cd: { sym: "Cd", name: "Cadmium", z: 48, cat: "Transition Metals", color: "#ffd98f", r: 10, mass: 112, valence: 2 },
  In: { sym: "In", name: "Indium", z: 49, cat: "Post-transition Metals", color: "#a67573", r: 10, mass: 115, valence: 3 },
  Sn: { sym: "Sn", name: "Tin", z: 50, cat: "Post-transition Metals", color: "#668080", r: 10, mass: 119, valence: 4 },
  Sb: { sym: "Sb", name: "Antimony", z: 51, cat: "Metalloids", color: "#9e63b5", r: 10, mass: 122, valence: 3 },
  Te: { sym: "Te", name: "Tellurium", z: 52, cat: "Reactive Nonmetals", color: "#d47a00", r: 10, mass: 128, valence: 2 },
  I: { sym: "I", name: "Iodine", z: 53, cat: "Reactive Nonmetals", color: "#940094", r: 10, mass: 127, valence: 1 },
  Xe: { sym: "Xe", name: "Xenon", z: 54, cat: "Noble Gases", color: "#429eb0", r: 10, mass: 131, valence: 0 },
  Cs: { sym: "Cs", name: "Caesium", z: 55, cat: "Alkali Metals", color: "#57178f", r: 11, mass: 133, valence: 1 },
  Ba: { sym: "Ba", name: "Barium", z: 56, cat: "Alkaline Earth", color: "#00c900", r: 11, mass: 137, valence: 2 },
  La: { sym: "La", name: "Lanthanum", z: 57, cat: "Lanthanides", color: "#70d4ff", r: 10, mass: 139, valence: 3 },
  Ce: { sym: "Ce", name: "Cerium", z: 58, cat: "Lanthanides", color: "#ffffc7", r: 10, mass: 140, valence: 3 },
  Nd: { sym: "Nd", name: "Neodymium", z: 60, cat: "Lanthanides", color: "#c7ffc7", r: 10, mass: 144, valence: 3 },
  Gd: { sym: "Gd", name: "Gadolinium", z: 64, cat: "Lanthanides", color: "#a3ffc7", r: 10, mass: 157, valence: 3 },
  Yb: { sym: "Yb", name: "Ytterbium", z: 70, cat: "Lanthanides", color: "#00bf38", r: 10, mass: 173, valence: 2 },
  Lu: { sym: "Lu", name: "Lutetium", z: 71, cat: "Lanthanides", color: "#00ab24", r: 10, mass: 175, valence: 3 },
  Hf: { sym: "Hf", name: "Hafnium", z: 72, cat: "Transition Metals", color: "#4dc2ff", r: 10, mass: 178, valence: 4 },
  Ta: { sym: "Ta", name: "Tantalum", z: 73, cat: "Transition Metals", color: "#4da6ff", r: 10, mass: 181, valence: 5 },
  W: { sym: "W", name: "Tungsten", z: 74, cat: "Transition Metals", color: "#2194d6", r: 10, mass: 184, valence: 4 },
  Pt: { sym: "Pt", name: "Platinum", z: 78, cat: "Transition Metals", color: "#d0d0e0", r: 10, mass: 195, valence: 2 },
  Au: { sym: "Au", name: "Gold", z: 79, cat: "Transition Metals", color: "#ffd123", r: 10, mass: 197, valence: 1 },
  Hg: { sym: "Hg", name: "Mercury", z: 80, cat: "Transition Metals", color: "#b8b8d0", r: 10, mass: 201, valence: 2 },
  Pb: { sym: "Pb", name: "Lead", z: 82, cat: "Post-transition Metals", color: "#575961", r: 10, mass: 207, valence: 2 },
  Bi: { sym: "Bi", name: "Bismuth", z: 83, cat: "Post-transition Metals", color: "#9e4fb5", r: 10, mass: 209, valence: 3 },
  Th: { sym: "Th", name: "Thorium", z: 90, cat: "Actinides", color: "#00baff", r: 10, mass: 232, valence: 4 },
  U: { sym: "U", name: "Uranium", z: 92, cat: "Actinides", color: "#008fff", r: 10, mass: 238, valence: 4 },
  Pu: { sym: "Pu", name: "Plutonium", z: 94, cat: "Actinides", color: "#006bff", r: 10, mass: 244, valence: 4, unstable: true },
};
const MAXA = 500;
const ISOTOPES = {
  "H-2":   { id: "H-2",   elem: "H", name: "Deuterium",    glyph: "D",   mass: 2.0,  life: 0 },
  "H-3":   { id: "H-3",   elem: "H", name: "Tritium",      glyph: "T",   mass: 3.0,  life: 900,  to: "He", byproduct: null },
  "C-14":  { id: "C-14",  elem: "C", name: "Radiocarbon",  glyph: "C+",  mass: 14.0, life: 6000, to: "N",  byproduct: null },
  "U-235": { id: "U-235", elem: "U", name: "Uranium-235",  glyph: "U5",  mass: 235,  life: 4000, to: "Th", byproduct: "He" },
  "U-238": { id: "U-238", elem: "U", name: "Uranium-238",  glyph: "U8",  mass: 238,  life: 20000, to: "Th", byproduct: "He" }
};
function isotopeOf(id) { return ISOTOPES[id] || null; }
function isotopesOfElement(sym) { return Object.keys(ISOTOPES).filter(k => ISOTOPES[k].elem === sym); }
function sigFor(counts) {
  return Object.keys(counts).sort().map(k => k + counts[k]).join("");
}
const KNOWN_MOLECULES = {
  "H2": ["H2", "Hydrogen gas"], "O2": ["O2", "Oxygen gas"], "N2": ["N2", "Nitrogen gas"],
  "H2O1": ["H2O", "Water"], "C1O2": ["CO2", "Carbon dioxide"], "C1H4": ["CH4", "Methane"],
  "Cl1Na1": ["NaCl", "Table salt"], "H3N1": ["NH3", "Ammonia"], "Cl1H1": ["HCl", "Hydrochloric acid"],
  // The Filling Pass library (v27): compounds the widened table
  // can actually close under the valence rules above.
  "C1O1": ["CO", "Carbon monoxide"], "N1O1": ["NO", "Nitric oxide"], "N1O2": ["NO2", "Nitrogen dioxide"],
  "O2S1": ["SO2", "Sulfur dioxide"], "O3S1": ["SO3", "Sulfur trioxide"], "O3": ["O3", "Ozone"],
  "H1Na1O1": ["NaOH", "Caustic soda"], "Ca1O1": ["CaO", "Quicklime"], "C1Ca1O3": ["CaCO3", "Limestone"],
  "Fe2O3": ["Fe2O3", "Hematite"], "O2Si1": ["SiO2", "Quartz"], "H2O4S1": ["H2SO4", "Sulfuric acid"],
  "H1N1O3": ["HNO3", "Nitric acid"], "C2H6": ["C2H6", "Ethane"], "C1H4O1": ["CH4O", "Methanol"],
  "H2O2": ["H2O2", "Hydrogen peroxide"], "C1H1Na1O3": ["NaHCO3", "Baking soda"], "Cl1K1": ["KCl", "Potash"],
  "H2S1": ["H2S", "Hydrogen sulfide"], "N2O1": ["N2O", "Nitrous oxide"], "C1S2": ["CS2", "Carbon disulfide"],
  "P4": ["P4", "White phosphorus"], "S8": ["S8", "Sulfur ring"], "C6H12O6": ["C6H12O6", "Glucose"],
  // Alloys (v55): metals mixed at the atomic scale. An iron
  // atom bonded to a carbon atom is steel in embryo; copper
  // wedded to tin is bronze. Forming one in this view is the
  // knowledge the Build web's advanced tier reads: the
  // foundry path (iron and charcoal at heat) only opens to
  // a world whose Molecular view has married the metals.
  "C1Fe1": ["FeC", "Steel"], "Cu1Sn1": ["CuSn", "Bronze"]
};
function formulaFor(counts) {
  const keys = Object.keys(counts);
  const order = [];
  if (counts.C) order.push("C");
  if (counts.H) order.push("H");
  keys.filter(k => k !== "C" && k !== "H").sort().forEach(k => order.push(k));
  return order.map(k => k + (counts[k] > 1 ? counts[k] : "")).join("");
}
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


/* ===== SHIPPED CODE, VERBATIM (game.js): planet palette, star classes, solar rules, star names, the formation band ===== */
const PLANET_PALETTE = ["#7a6a53", "#8a5a44", "#5f7a52", "#7a5a8c", "#4f6f7a", "#8c7a3a"];
const STAR_CLASSES = {
  blue:   { name: "Blue Giant", tint: "#8fb8ff", min: 80, max: 100 },
  white:  { name: "White Star", tint: "#dfe9ff", min: 64, max: 86 },
  yellow: { name: "Yellow Star", tint: "#ffe9a8", min: 44, max: 66 },
  orange: { name: "Orange Star", tint: "#ffc182", min: 30, max: 50 },
  red:    { name: "Red Dwarf", tint: "#ff9a76", min: 14, max: 34 }
};
const STAR_CLASS_ORDER = ["blue", "white", "yellow", "orange", "red"];
const SOLAR_RULES = {
  neighborCount: 6,      // seeded neighbors around the home system
  fogRange: 2.4,         // galactic units from a controlled system that stay lit in Story
  scoutRange: 3.2,       // the farthest a scout crosses from the nearest lit system
  rangePerUnit: 260,     // route units per galactic unit: interstellar routes read long
  dysonShare: 25,        // sworn shares that count as a standing Dyson structure
  antimatterFactor: 1.5, // revolutions of transit per galactic unit
  genShipFactor: 4,      // generation ships cross the same span far more slowly
  tradeFactor: 2,
  scoutFactor: 1,
  solarRadius: 3.9,      // galactic units across the Solar view
  galaxyRadius: 10.5     // galactic units across the Galaxy view
};
const STAR_NAME_HEAD = ["Vey", "Kor", "Tal", "Mir", "Sel", "Ora", "Nym", "Ash", "Bel", "Dor", "Kel", "Ryn"];
const STAR_NAME_TAIL = ["ra", "ith", "os", "ane", "ur", "is", "eth", "on", "ar", "el"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
function starNameFor(seedStr) {
  const rng = drakeSeededRng("starname:" + seedStr);
  return STAR_NAME_HEAD[Math.floor(rng() * STAR_NAME_HEAD.length)] +
         STAR_NAME_TAIL[Math.floor(rng() * STAR_NAME_TAIL.length)];
}
function formationBand(sol) {
  const s = typeof sol === "number" && isFinite(sol) ? Math.max(0, Math.min(100, sol)) : solValue;
  return { inner: 90 + s * 1.1, outer: 300 + s * 1.6 };
}

/* ===== FIXTURE FURNITURE (new, standalone): the seeded fixtures =====
   Hayden's ruling (2026-12-14): the Simulator Wing runs on seeded
   standalone fixtures, not the living game. One seeded particle
   field feeds the Quantum, Accelerator, Atomic, and Molecular
   pages; a seeded cell population feeds Cellular; one fixture
   planet feeds Planetary; one fixture galaxy feeds Solar/Galaxy.
   Every generator below draws only from drakeSeededRng streams, so
   the same seed rebuilds the same fixture exactly, on every page,
   every time. Records are built in the shipped shapes (the field
   the shipped spawnQ / spawn / spawnAtom doors write), so the
   shipped step and draw functions read them unchanged. */
let solValue = 55;   /* the fixture star's output, read by formationBand and starOutputOf */

function fixtureHashOf(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* The shared particle field: quantum components, atomic particles,
   molecular atoms, and one black hole, all from one seed. */
function particleField(seedStr, W, H) {
  const seed = String(seedStr || "legacy-1");
  const rng = drakeSeededRng("simfield:" + seed);
  const px = () => 20 + rng() * (W - 40), py = () => 20 + rng() * (H - 40);
  const pv = s => (rng() - 0.5) * 2 * s;
  let qSeq = 0, atomSeq = 1;
  const qparts = [];
  const qSpawn = (type, n, speed) => {
    const t = QCOMPONENTS[type];
    for (let i = 0; i < n; i++) qparts.push({ kind: "comp", type, x: px(), y: py(), vx: pv(speed), vy: pv(speed), r: t.r, mass: t.mass, color: t.color, id: "q" + (qSeq++) + "-fx" });
  };
  qSpawn("up", 46, 0.7); qSpawn("down", 46, 0.7); qSpawn("qelectron", 14, 0.9);
  qSpawn("qphoton", 10, 1.4); qSpawn("gluon", 12, 0.7);
  const particles = [];
  const pSpawn = (type, n, speed) => {
    const t = TYPES[type];
    for (let i = 0; i < n; i++) particles.push({ type, x: px(), y: py(), vx: pv(speed), vy: pv(speed), charge: t.charge, mass: t.mass, r: t.r, color: t.color, photon: !!t.photon, born: 0, id: "p" + particles.length + "-fx" });
  };
  pSpawn("proton", 34, 0.8); pSpawn("neutron", 30, 0.8); pSpawn("electron", 30, 1.1);
  pSpawn("photon", 14, 1.6); pSpawn("antiproton", 4, 0.8); pSpawn("antielectron", 4, 1.1);
  pSpawn("strange", 4, 0.8); pSpawn("hydrogen", 6, 0.6);
  const atoms = [], bonds = [];
  const aSpawn = (elem, x, y) => {
    const t = ATOMS[elem];
    const a = { kind: "atom", elem, x, y, vx: pv(0.25), vy: pv(0.25), r: t.r, mass: t.mass, color: t.color, id: atomSeq++ };
    atoms.push(a); return a;
  };
  /* Bond-ready clusters, placed nearly touching at low relative
     speed, so the shipped stepMolecular marries them by its own
     law within the first moments: water and carbon dioxide first,
     as the shipped view teaches them. */
  for (let c = 0; c < 7; c++) {
    const cx = px(), cy = py();
    aSpawn("O", cx, cy); aSpawn("H", cx - 13, cy + 6); aSpawn("H", cx + 13, cy + 6);
  }
  for (let c = 0; c < 4; c++) {
    const cx = px(), cy = py();
    aSpawn("C", cx, cy); aSpawn("O", cx - 15, cy); aSpawn("O", cx + 15, cy);
  }
  const free = [["H", 10], ["O", 7], ["C", 5], ["N", 4], ["He", 3], ["Na", 2], ["Cl", 2], ["Fe", 2], ["S", 2]];
  for (const [elem, n] of free) for (let i = 0; i < n; i++) aSpawn(elem, px(), py());
  const holes = [{ x: W * 0.78, y: H * 0.30, r: 10, mass: 60 }];
  return { seed, qparts, particles, atoms, bonds, holes, qSeq, atomSeq };
}

/* The cell pond's flow seed: freshCellMeta takes a number, and the
   pond's own stream (cellSeedState) hashes it, so the same page
   seed replays the same pond exactly. */
function cellPondFlowSeed(seedStr) { return fixtureHashOf("cellpond:" + String(seedStr || "legacy-1")) % 100000000; }

/* One fixture world in the shipped planet-record shape, derived
   from the seed: the formation band's own exposure formulas (the
   shipped deriveSystemOrbitTerms terms) set heat and ice. */
function fixtureWorld(rng, id, name, starOutput, orbitA) {
  const band = formationBand(starOutput);
  const exp = clamp01((band.outer - orbitA) / Math.max(1, band.outer - band.inner));
  const heat = Math.round(clamp01(0.05 + 0.9 * exp) * 10000) / 10000;
  const ice = Math.round(clamp01((0.3 - exp) * 0.9) * 10000) / 10000;
  return { id, name, hue: PLANET_PALETTE[Math.floor(rng() * PLANET_PALETTE.length)], baseHue: null,
    seedCount: 1 + Math.floor(rng() * 6),
    orbit: { a: orbitA, angle: rng() * Math.PI * 2, ecc: Math.round((0.03 + rng() * 0.12) * 1000) / 1000, peri: rng() * Math.PI * 2, total: 0 },
    water: Math.round(clamp01(0.08 + rng() * 0.6 * (0.4 + exp)) * 1000) / 1000,
    ice, atmosphere: Math.round((0.1 + rng() * 0.7) * 1000) / 1000, heat,
    drift: null };
}

/* The Planetary page's fixture: one temperate world, two moons. */
function fixturePlanet(seedStr) {
  const seed = String(seedStr || "legacy-1");
  const rng = drakeSeededRng("fixture-planet:" + seed);
  const name = starNameFor("planet:" + seed);
  const planet = fixtureWorld(rng, "fixture-planet", name, 55, 215);
  planet.baseHue = planet.hue;
  planet.water = 0.55; planet.ice = 0.16; planet.heat = 0.34; planet.atmosphere = 0.68; planet.seedCount = 4;
  planet.drift = { water: planet.water, ice: planet.ice, heat: planet.heat };
  const moons = [];
  for (let j = 0; j < 2; j++) {
    const m = { id: "fixture-moon-" + (j + 1), name: name + " " + ROMAN[j] + " Moon", moonOf: planet.id,
      hue: planet.hue, baseHue: planet.hue, seedCount: 1,
      moonAngle: rng() * Math.PI * 2, moonDist: 34 + Math.round(rng() * 14),
      water: Math.round(rng() * 0.3 * 1000) / 1000, atmosphere: Math.round(rng() * 0.3 * 1000) / 1000,
      heat: planet.heat, ice: Math.round(clamp01(planet.ice + 0.1) * 1000) / 1000, drift: null };
    m.drift = { water: m.water, ice: m.ice, heat: m.heat };
    moons.push(m);
  }
  return { seed, planet, moons };
}

/* The Solar/Galaxy fixture: a home system and six seeded neighbors,
   placed by the shipped generateSystems placement math (distance
   and angle off the "solar-place:" stream), each neighbor built
   whole: star class and output, worlds, moons. */
function fixtureGalaxy(seedStr) {
  const seed = String(seedStr || "legacy-1");
  const homeName = starNameFor("home:" + seed);
  const homeFix = fixturePlanet(seed);
  const homePlanets = [homeFix.planet];
  {
    const rng = drakeSeededRng("fixture-home-extra:" + seed);
    for (let j = 1; j <= 2; j++) {
      const w = fixtureWorld(rng, "home-p" + (j + 1), homeName + " " + ROMAN[j], 55, 120 + j * 70 + Math.round(rng() * 40));
      w.baseHue = w.hue; w.drift = { water: w.water, ice: w.ice, heat: w.heat };
      homePlanets.push(w);
    }
  }
  const systems = [];
  const rng = drakeSeededRng("solar-place:" + seed);
  for (let i = 0; i < SOLAR_RULES.neighborCount; i++) {
    const dist = 1.3 + rng() * 2.1;
    const ang = i * (Math.PI * 2 / SOLAR_RULES.neighborCount) + rng() * 0.7;
    const srng = drakeSeededRng("fixture-system:" + seed + ":n" + i);
    const cls = STAR_CLASS_ORDER[Math.floor(srng() * STAR_CLASS_ORDER.length)];
    const cdef = STAR_CLASSES[cls];
    const output = Math.round(cdef.min + srng() * (cdef.max - cdef.min));
    const sname = starNameFor(seed + ":n" + i);
    const sys = { id: "sys-" + (i + 1), name: sname + " System", starName: sname,
      star: { cls, output }, gx: Math.cos(ang) * dist, gy: Math.sin(ang) * dist * 0.8,
      scouted: true, playerMade: false, planets: [], moons: [], wildCivIds: [] };
    const count = 2 + Math.floor(srng() * 3);
    for (let j = 0; j < count; j++) {
      const p = fixtureWorld(srng, sys.id + "-p" + (j + 1), sname + " " + ROMAN[j], output, 120 + j * 70 + Math.round(srng() * 40));
      p.baseHue = p.hue; p.drift = { water: p.water, ice: p.ice, heat: p.heat };
      sys.planets.push(p);
      if (srng() < 0.4) {
        const m = { id: sys.id + "-m" + (j + 1), name: sname + " " + ROMAN[j] + " Moon", moonOf: p.id,
          hue: p.hue, baseHue: p.hue, seedCount: 1,
          moonAngle: srng() * Math.PI * 2, moonDist: 34 + Math.round(srng() * 14),
          water: Math.round(srng() * 0.3 * 1000) / 1000, atmosphere: Math.round(srng() * 0.3 * 1000) / 1000,
          heat: p.heat, ice: Math.round(clamp01(p.ice + 0.1) * 1000) / 1000, drift: null };
        m.drift = { water: m.water, ice: m.ice, heat: m.heat };
        sys.moons.push(m);
      }
    }
    systems.push(sys);
  }
  return { seed, homeStarName: homeName, homePlanets, homeMoons: homeFix.moons, systems };
}

const SimFixtures = { particleField, cellPondFlowSeed, fixturePlanet, fixtureGalaxy, fixtureHashOf };
