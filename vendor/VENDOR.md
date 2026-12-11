# HWGame Vendor Manifest

Third-party code enters HWGame only under the standing rule from
JS-GAME-CODE-SURVEY.md Part 4: license verified from the upstream
repository's own LICENSE file (MIT, Apache-2.0, BSD, or ISC), a
manifest entry, a stub-able adapter between the game and the
vendored file, and a determinism check in the test suites.
License texts live in vendor/licenses/. The vendored files are
byte-identical to their published builds: alea.js carries its
author's copyright comment, simplex-noise.js carries its author
header, and the lindenmayer dist build ships without an in-file
header, which is why its LICENSE rides alongside in
vendor/licenses/ rather than inside the file.

## Adopted in 1.21 (the generator build)

### alea 1.0.1
- Project: alea, a seeded random number generator by Johannes Baagoe.
- Source: npm package alea@1.0.1 (file alea.js, 2499 bytes), fetched
  from the jsDelivr CDN mirror of the npm registry.
- License: MIT (vendor/licenses/alea-LICENSE).
- File: vendor/alea.js, unmodified, UMD (browser global `alea`,
  Node module.exports).
- Used by: the generator foundation adapter in game.js
  (genAlea). NEW generator code (creature genomes, vegetation
  traits, ship bakes) seeds from alea streams. Existing systems
  keep their own seeded streams (the Drake mulberry, the cell
  FNV stream) for suite stability; the manifest records that
  split deliberately.

### simplex-noise 4.0.3
- Project: simplex-noise by Jonas Wagner.
- Source: npm package simplex-noise@4.0.3 (dist/cjs/simplex-noise.js,
  19068 bytes), fetched from the jsDelivr CDN mirror.
- License: MIT (vendor/licenses/simplex-noise-LICENSE).
- File: vendor/simplex-noise.js, unmodified CommonJS build. In
  the browser it loads behind a one-line `exports` shim in
  index.html and is captured as window.SimplexNoiseLib; in Node
  the adapter requires it directly.
- Used by: the generator foundation adapter (genNoise2D), for
  seeded 2D simplex fields in genome and trait generation.

### lindenmayer 1.0.0
- Project: lindenmayer, an L-system engine by Tom Brewe (nylki).
- Source: npm package lindenmayer@1.0.0 (dist/lindenmayer.js,
  13752 bytes), fetched from the jsDelivr CDN mirror.
- License: MIT (vendor/licenses/lindenmayer-LICENSE).
- File: vendor/lindenmayer.js, unmodified. Browser global
  `LSystem`; Node module.exports.
- Used by: the vegetation generator adapter (genLSystemRun).
  HWGame production functions consult our alea stream to choose
  among alternatives, so a species' growth string is a pure
  function of its seed. Determinism is proven in build-v22
  before any plant consumes it.

## Adapted, not vendored: pixelship
- Project: pixelship by stmn (code MIT, generated output CC0,
  per the survey's verification of the repo LICENSE file).
- The lab pipeline stages (shape, mounts, shading, palette,
  bank) are adapted behind the shipBake adapter in game.js.
  No upstream files were copied into this repository: the
  upstream clone failed an execution-risk check in our tooling,
  so the pipeline was reimplemented as original HWGame code
  following the same stage order and data shapes the survey
  documented. The Field Manual Credits name the debt.

## Deliberate skip: verlet-js
- Shortlisted by the survey for Cellular and the Workshop.
  NOT adopted in this build: Cellular shipped its own XPBD
  membrane solver in 1.19, in the same Jakobsen relaxation
  family, and it is green across the suites. Vendoring a second
  solver for the same job would buy risk, not capability. The
  Workshop remains a future candidate if its solver ever wants
  replacing on the merits.

## Not part of this build
- Fuse.js (Apache-2.0) is credited in the Field Manual from the
  1.20 GUI tranche for the Particle Bank search; its vendoring
  belongs to the build that ships that search, not this one.

## Adopted in 1.25 (the HD build)

### tween.js Easing (@tweenjs/tween.js 23.1.2)
- Project: tween.js, the original property tweening engine.
- Source: npm package @tweenjs/tween.js@23.1.2
  (dist/tween.umd.js), fetched from the jsDelivr CDN mirror.
- License: MIT (vendor/licenses/tweenjs-LICENSE). The LICENSE
  file carries a dual copyright header (the Tween.js authors,
  plus Robert Penner's separate copyright on the easing
  equations); the file itself is MIT, per JS-SURVEY-2's
  verification from the license text as distributed.
- File: vendor/tween.js, an EXTRACT, stated plainly: it carries
  the dist build's Easing module (the Penner easing families
  plus generatePow), which JS-SURVEY-2 marked as the separable,
  guaranteed keep. The Tween and Group runner classes are not
  vendored; the cinematic zoom drives the easing functions
  through HWGame's own retargeting runner (game.js, the zoom
  section), which the v26 tween benchmark compares against a
  naive restart runner on interruption and reversal.
- Used by: the Macro to Planetary cinematic zoom (and its
  reverse) in game.js. Browser global `TweenEasing`; Node
  module.exports.

### chroma.js (ADOPT verdict, adapter shipped, file not vendored)
- Project: chroma.js by Gregor Aisch. License: BSD-3-Clause for
  the code, Apache-2.0 for the bundled ColorBrewer data, both
  verified from the LICENSE file by JS-SURVEY-2 (Part 3.7).
- Status, stated plainly: the adoption DESIGN is in the game,
  the library FILE is not. Capturing the published build
  verbatim through this workspace's fetch tooling proved
  unreliable (the minified distribution comes back with elided
  tokens, and a corrupted vendor copy is worse than none).
  game.js therefore ships the texChroma adapter: it speaks the
  subset of the chroma API the texture system uses
  (scale(colors).mode("lch") ramps, mix, luminance grading),
  prefers a real `chroma` global the moment a faithful vendor
  file lands at vendor/chroma.js, and otherwise runs a local
  LCH interpolation implemented in game.js itself. Every
  palette the HD build generates (material ramps, disc class
  palettes, civ channel ramps, texture grading) flows through
  the adapter, so swapping in the true library later is a
  one-file change with no call-site edits. The Field Manual
  Credits carry the adoption with this note attached.

## Adopted in 1.26 (the Filling Pass)

### Fuse.js 7.0.0
- Project: Fuse.js, light-weight fuzzy search, by Kiro Risk.
- Source: npm package fuse@7.0.0 (dist/fuse.basic.min.js,
  45,964 bytes), fetched from the jsDelivr CDN mirror of the
  npm registry.
- License: Apache-2.0 (vendor/licenses/fuse-LICENSE).
- File: vendor/fuse.js, unmodified basic build (browser
  global `Fuse`, Node module.exports).
- Used by: the Particle Bank search adapter in game.js
  (bankSearch). The wrapper ranks exact symbol matches
  first, then Fuse order, and falls back to a scored
  substring matcher when the global is absent, so a failed
  load changes search quality, never availability. The
  survey's benchmark gate (GUI-PASS Part 5.3: ten typo
  queries in the top three, keystroke-to-results under
  16 ms on a 300-item bank) is enforced by build-v27.

### EasyStar.js 0.4.4
- Project: EasyStar.js, asynchronous grid pathfinding, by
  Bryce Neal (prettymuchbryce/easystarjs).
- Source: npm package easystarjs@0.4.4 (bin/easystar-0.4.4.min.js,
  25,142 bytes), fetched from the jsDelivr CDN mirror.
- License: MIT (vendor/licenses/easystar-LICENSE).
- File: vendor/easystar.js, unmodified (browser global
  `EasyStar`). It loads as a classic script only; module
  sandboxes without proper globals cannot see it, which is
  why the suites load it by global eval, exactly as the
  shell's script tag does.
- Used by: the creature routing adapter in game.js
  (creatureRoute), behind ROUTE_RULES. Adopted on the
  JS-SURVEY-2 Part 3.1 benchmark (build-v27/bench-physics.cjs):
  a full Macro plane grid (240 x 45 = 10,800 cells at
  worldMult 3) builds in 0.711 ms, and twelve worst-case
  full-plane searches resolve in 64.811 ms total (about
  5.4 ms each), with the iterations-per-calculation budget
  bounding the per-frame cost in asynchronous play.
- Benchmarked and NOT adopted in the same pass: Matter.js
  0.20.0 and Planck.js 1.5.1, run through the
  JS-REFERENCE-PASS Part 4.2 Workshop gate. Both were
  slower than the custom XPBD solver (1.432 ms and 2.0 ms
  median step against 0.114 ms) with HIGHER link error
  (3.706 and 3.983 against 3.47), failing gate condition
  (a) on both halves. Their files live only in
  build-v27/bench/ as harness inputs; they are not
  vendored and never ship.


## 1.28: ZzFX and ZzFXM, attempted, both stopped on corrupted captures

The Sound Pass (JS-SURVEY-2 Part 1.9) called for adopting
two MIT audio engines. Both were attempted from their
canonical sources and BOTH captures came back elided through
the available fetch path, so per the standing chroma rule
neither file was reconstructed from memory and no upstream
code ships. The formats, which are documented in the
projects' own READMEs, are what the game implements against.

### ZzFX (attempted, not vendored)
- Project: ZzFX, a tiny sound effect synthesizer, by Frank
  Force (KilledByAPixel/ZzFX). License: MIT, verified from
  the repository.
- Canonical source: ZzFX.js (v1.4.0) at commit
  ac5a4727a44e5506a12f7340087e0b889cfd69dc, fetched via the
  jsDelivr GitHub mirror.
- Why it stopped: the capture is corrupted with elided and
  mangled tokens (evidence: line 146 reads
  `source.connect(pannerNode).connect(gainNode);, source.start();,`
  with doubled punctuation; lines 150-152 show
  `buildSamples: function, (, volume = 1,, randomness =.05,,`
  with doubled commas; lines 282-284 truncate the
  delay/pitchJump expression mid-statement; line 330 reads
  `export class ZZFXSound, {`). The file is also an ES module
  (export statements, unusable as a classic script without a
  transform) and constructs an AudioContext at object
  definition time, against the game's first-gesture unlock
  discipline.
- The ZzFXMicro build was considered and rejected on the
  merits: it plays straight to its own auto-created context
  and offers no sample rendering, so it cannot feed the
  voice-managed gain graph the Sound Pass requires.

### ZzFXM (attempted, not vendored)
- Project: ZzFXM, a music renderer for ZzFX-format songs,
  by Keith Clark (keithclark/ZzFXM). License: MIT, verified
  from the repository LICENSE and the renderer header
  ("ZzFXM (v2.0.3) | (C) Keith Clark | MIT").
- Canonical source: zzfxm.js at commit
  cb07fa9ca36aefd67a0c8c656d2958b62f8ed9fe, fetched via the
  same mirror.
- Why it stopped: the capture's tail is garbled (line 183
  reads `outSampleOffset = nextSampleOffset;,});,}`),
  punctuation is elided throughout (`;,` artifacts), and the
  note-read statement survives only as a comment (line 109).
  The file cannot be certified byte-faithful.

### The fallback that ships
An original minimal WebAudio synth inside game.js, in the
SoundBank section, written to the two documented formats:
ZzFX-style 21-parameter recipe arrays for effects
(zzfxRenderSample) and ZzFXM-style song data
([instruments, patterns, sequence, BPM], note values 1..36
with the fractional part as attenuation, 0 hold, -1 release)
for beds and stingers (zzfxRenderSong). The song format
spec was read complete from the ZzFXM README on the repo
page. No new vendor files and no new license files exist
for this build, because no upstream code ships. The Field
Manual Credits carry the honest version of this story.

## Adopted in 1.74 (the Voxel Skin build)

### three 0.187.0
- Project: three.js, by the three.js authors (mrdoob/three.js).
- Source: npm package three@0.187.0 (build/three.module.js,
  658900 bytes, and its sibling build/three.core.js, 1474799
  bytes, which the module build imports), taken from the
  research mockup's installed package after the license was
  verified from the package's own LICENSE file.
- License: MIT (vendor/licenses/three-LICENSE, the package's
  LICENSE file byte-identical). Verified from the LICENSE
  file itself, never a README, per the license law.
- Files: vendor/three.module.js and vendor/three.core.js,
  byte-identical to the published builds (md5
  ae4c053a1933941f597ee608c348e358 and
  811340fb3cff993a2da58dfba5f0e526).
- Used by: the Voxel Skin adapter in game.js (the v75
  section), which loads the module lazily by dynamic import
  the first time the skin is switched on, and never at boot.
  The game logic never touches THREE directly outside that
  adapter: the voxel field and mesh builders are pure data,
  so the skin can fall back to the Canvas 2D renderer with
  the simulation untouched.

## Adopted in 1.94 (the Ship Asset Pipeline build)

### three addons: GLTFLoader 0.187.0
- Project: three.js examples modules (the addons tree), by
  the three.js authors (mrdoob/three.js).
- Source: npm package three@0.187.0, the same installed
  package the core builds above came from:
  examples/jsm/loaders/GLTFLoader.js (119861 bytes),
  examples/jsm/utils/BufferGeometryUtils.js (39153 bytes),
  and examples/jsm/utils/SkeletonUtils.js (11535 bytes),
  the two utilities the loader imports.
- License: MIT (vendor/licenses/three-LICENSE, the
  package's LICENSE file, already on record for the core
  builds and re-verified byte-identical in this pass).
- Files: vendor/addons/loaders/GLTFLoader.js,
  vendor/addons/utils/BufferGeometryUtils.js, and
  vendor/addons/utils/SkeletonUtils.js, byte-identical to
  the published package files (md5
  86ccea22ff94d48ea9a0435c20945f6f,
  adcc536fde1507cc71de9efb230eded8, and
  81536ba470144a5b550b4de70eeeac6d, each verified against
  the source package at vendor time).
- Used by: the Ship Model adapter in game.js (the v96
  section), which loads the loader lazily by dynamic
  import behind the import map in index.html ("three"
  resolves to vendor/three.module.js, "three/addons/" to
  vendor/addons/), only when an authored ship model is
  first wanted, and never at boot. The loader reads the
  component models under assets/ships/; when it cannot
  load, or a model is missing, the ship bake stands in,
  named as the fallback it is.
