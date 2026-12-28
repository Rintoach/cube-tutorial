/* =====================================================================
   CUBE ENGINE + STAGE DATA + STAGE CONTROLLER (shared across every page)
   This file has no page-specific DOM mounting — it only defines reusable
   building blocks. Each HTML page loads this first, then its own small
   mounting script (script.js for the main tutorial, finger-training.js for
   the full-screen practice trainer) wires these into that page's elements.
   ===================================================================== */
/* =====================================================================
   CUBE ENGINE — coordinates: x right(+1), y up(+1), z front(+1)
   Verified with an independent unit-test suite (four quarter turns and
   turn+inverse both return to solved; algorithm periods match known
   cubing facts) before being wired up to any animation.
   ===================================================================== */
const PALETTE = { white:'var(--c-white)', yellow:'var(--c-yellow)', green:'var(--c-green)', blue:'var(--c-blue)', red:'var(--c-red)', orange:'var(--c-orange)', core:'var(--c-core)' };
const SLOTS = { front:[0,0,1], back:[0,0,-1], right:[1,0,0], left:[-1,0,0], top:[0,1,0], bottom:[0,-1,0] };
const FACE_AXIS   = { R:'x', L:'x', U:'y', D:'y', F:'z', B:'z' };
const FACE_ANGLE  = { R:-90, L:90, U:-90, D:90, F:-90, B:90 };
const FACE_LAYER  = { R:1, L:-1, U:1, D:-1, F:1, B:-1 };

function rotVec(v, axis, deg){
  const r = deg*Math.PI/180, c = Math.round(Math.cos(r)), s = Math.round(Math.sin(r));
  let [x,y,z] = v;
  if(axis==='x') return [x, y*c - z*s, y*s + z*c];
  if(axis==='y') return [x*c + z*s, y, -x*s + z*c];
  return [x*c - y*s, x*s + y*c, z];
}
function parseMove(move){
  const face = move[0], prime = move.includes("'"), dbl = move.includes('2');
  let angle = FACE_ANGLE[face];
  if(dbl) angle = 180; else if(prime) angle = -angle;
  return { face, axis:FACE_AXIS[face], layer:FACE_LAYER[face], angle };
}
function cssAngleFor(axis, angle){ return axis==='y' ? angle : -angle; }

function makeCubies(){
  const cubies = [];
  for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++){
    const stickers = [];
    if(x=== 1) stickers.push({normal:[1,0,0],  color:'red'});
    if(x===-1) stickers.push({normal:[-1,0,0], color:'orange'});
    if(y=== 1) stickers.push({normal:[0,1,0],  color:'yellow'});
    if(y===-1) stickers.push({normal:[0,-1,0], color:'white'});
    if(z=== 1) stickers.push({normal:[0,0,1],  color:'blue'});
    if(z===-1) stickers.push({normal:[0,0,-1], color:'green'});
    cubies.push({ pos:[x,y,z], stickers });
  }
  return cubies;
}
function applyMoveLogic(cubies, move){
  const { axis, layer, angle } = parseMove(move);
  const idx = {x:0,y:1,z:2}[axis];
  cubies.forEach(c=>{
    if(c.pos[idx]!==layer) return;
    c.pos = rotVec(c.pos, axis, angle);
    c.stickers = c.stickers.map(s=>({ normal: rotVec(s.normal, axis, angle), color:s.color }));
  });
}

/* ---------- DOM rendering ---------- */
function buildCubeDOM(sceneEl){
  sceneEl.classList.remove('show-result', 'view-under');
  sceneEl.innerHTML = '<div class="cubie-layer"></div>';
  const layer = sceneEl.querySelector('.cubie-layer');
  const cubies = makeCubies();
  cubies.forEach(c=>{
    const el = document.createElement('div');
    el.className = 'cubie';
    Object.keys(SLOTS).forEach(slot=>{
      const s = document.createElement('i');
      s.className = 'sticker ' + slot;
      el.appendChild(s);
    });
    c.el = el;
    layer.appendChild(el);
    positionCubie(c);
    renderCubie(c);
  });
  return cubies;
}
function positionCubie(c){
  c.el.style.setProperty('--x', c.pos[0]);
  c.el.style.setProperty('--y', -c.pos[1]);
  c.el.style.setProperty('--z', c.pos[2]);
}
function renderCubie(c){
  Object.entries(SLOTS).forEach(([slot, n])=>{
    const hit = c.stickers.find(s => s.normal[0]===n[0] && s.normal[1]===n[1] && s.normal[2]===n[2]);
    const color = hit ? hit.color : 'core';
    c.el.querySelector('.'+slot).style.background = PALETTE[color];
  });
}
// The pieces a stage has just finished, as [cubie, sticker] tests. For Stage 1
// that includes the side centers: the cross only counts when they match it.
function isStageOutput(stageIndex, cubie, color){
  const kind = cubie.stickers.length;
  const white = cubie.stickers.some(s => s.color==='white'), yellow = cubie.stickers.some(s => s.color==='yellow');
  switch(stageIndex){
    case 0: return (kind===2 && white) || (kind===1 && !yellow);
    case 1: return white && (kind===3 || color==='white');
    case 2: return kind===2 && !white && !yellow;
    case 3: return color==='yellow' && kind<3;
    case 4: return kind===2 && yellow;
    case 5: return kind===3 && yellow;
    default: return true;
  }
}
// End of a demo: outline what the stage finished and dim the rest. Stages 1 and 2
// also tip the cube, because their result is on the bottom. Cleared by buildCubeDOM().
function showStageResult(sceneEl, cubies, stageIndex){
  cubies.forEach(c => Object.entries(SLOTS).forEach(([slot, n]) => {
    const hit = c.stickers.find(s => s.normal.every((v, i) => v===n[i]));
    const el = c.el.querySelector('.'+slot);
    el.classList.toggle('core', !hit); // inner faces: hidden, or they cut into the outlined ones
    el.classList.toggle('out', !!hit && isStageOutput(stageIndex, c, hit.color));
  }));
  sceneEl.classList.add('show-result');
  sceneEl.classList.toggle('view-under', stageIndex < 2);
}
function resetCube(sceneEl, existing){
  return buildCubeDOM(sceneEl);
}

/* ---------- animate a single move ---------- */
// Every turn plays in three phases so the moving layer stays legible rather
// than snapping straight into an edge-on silhouette: it lifts a few pixels
// off the cube (LIFT_MS), spins through the turn while lifted (durationMs),
// then settles back flush (SETTLE_MS). Logical state only updates at the end.
const LIFT_MS = 120, SETTLE_MS = 150;

// True when the OS/browser has "reduce motion" turned on. Read fresh on every
// call (not cached at load) so toggling the OS setting mid-session takes
// effect on the very next move — matchMedia() itself is cheap to create.
// Guarded for non-browser contexts (e.g. if this file is ever required
// somewhere without a `window`) even though animateMove() itself is always
// DOM-only and never runs there.
function prefersReducedMotion(){
  return typeof window !== 'undefined' && !!window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Single source of truth for a move's three phase-durations, shared by
// animateMove() and totalMoveMs() so autoplay's scheduling (moveTotalMs in
// StageController) never drifts out of sync with what animateMove() actually
// does. Under reduced motion the lift/settle phases (the part that's purely
// decorative flourish) collapse to 0, and the turn itself is capped short —
// still a real, awaited transition (so onDone timing stays correct), just
// too brief to read as a "spin."
function motionTimings(durationMs){
  if(prefersReducedMotion()) return { lift:0, settle:0, spin: Math.min(durationMs, 60) };
  return { lift:LIFT_MS, settle:SETTLE_MS, spin: durationMs };
}

function animateMove(sceneEl, cubies, move, durationMs, onDone){
  const { axis, layer, angle } = parseMove(move);
  const idx = {x:0,y:1,z:2}[axis];
  const layerEl = sceneEl.querySelector('.cubie-layer');
  const moving = cubies.filter(c => c.pos[idx]===layer);

  const group = document.createElement('div');
  group.className = 'turn-group';
  layerEl.appendChild(group);
  moving.forEach(c => group.appendChild(c.el));

  const { lift: LIFT_T, settle: SETTLE_T, spin: SPIN_T } = motionTimings(durationMs);
  const cssAngle = cssAngleFor(axis, angle);
  const LIFT = 13;
  const liftSign = axis==='y' ? -layer : layer;
  const liftPart = { x:0, y:0, z:0 };
  liftPart[axis] = liftSign * LIFT;
  const liftT = `translate3d(${liftPart.x}px,${liftPart.y}px,${liftPart.z}px)`;
  const flatT = `translate3d(0px,0px,0px)`;
  const AX = axis.toUpperCase();

  // phase 1: lift off the cube face
  group.style.transition = `transform ${LIFT_T}ms cubic-bezier(.2,.8,.3,1)`;
  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      group.style.transform = `${liftT} rotate${AX}(0deg) scale(1.05)`;
    });
  });

  // phase 2: spin the turn while lifted
  setTimeout(()=>{
    group.style.transition = `transform ${SPIN_T}ms cubic-bezier(.45,.05,.55,.95)`;
    group.style.transform = `${liftT} rotate${AX}(${cssAngle}deg) scale(1.05)`;
  }, LIFT_T);

  // phase 3: settle flush again
  setTimeout(()=>{
    group.style.transition = `transform ${SETTLE_T}ms cubic-bezier(.3,.1,.25,1)`;
    group.style.transform = `${flatT} rotate${AX}(${cssAngle}deg) scale(1)`;
  }, LIFT_T + SPIN_T);

  setTimeout(()=>{
    moving.forEach(c=>{
      c.pos = rotVec(c.pos, axis, angle);
      c.stickers = c.stickers.map(s=>({ normal: rotVec(s.normal, axis, angle), color:s.color }));
      positionCubie(c);
      renderCubie(c);
      layerEl.appendChild(c.el);
    });
    group.remove();
    if(onDone) onDone();
  }, LIFT_T + SPIN_T + SETTLE_T + 20);
}
function totalMoveMs(durationMs){
  const { lift, settle, spin } = motionTimings(durationMs);
  return lift + spin + settle;
}

/* =====================================================================
   MOVE VISUAL METADATA (arrows + plain-language hints)
   ===================================================================== */
const MOVE_VISUAL = {
  "R":  { pos:'right',  icon:'up',   plain:"Right layer: front edge slides up" },
  "R'": { pos:'right',  icon:'down', plain:"Right layer: top edge slides down to front" },
  "R2": { pos:'right',  icon:'up',   plain:"Right layer: double (180°) turn", tag:'180°' },
  "L":  { pos:'left',   icon:'down', plain:"Left layer: front edge slides down" },
  "L'": { pos:'left',   icon:'up',   plain:"Left layer: bottom edge slides up to front" },
  "L2": { pos:'left',   icon:'down', plain:"Left layer: double (180°) turn", tag:'180°' },
  "U":  { pos:'top',    icon:'left', plain:"Top layer: front edge slides left" },
  "U'": { pos:'top',    icon:'right',plain:"Top layer: front edge slides right" },
  "U2": { pos:'top',    icon:'left', plain:"Top layer: double (180°) turn", tag:'180°' },
  "D":  { pos:'bottom', icon:'right',plain:"Bottom layer: front edge slides right" },
  "D'": { pos:'bottom', icon:'left', plain:"Bottom layer: front edge slides left" },
  "D2": { pos:'bottom', icon:'right',plain:"Bottom layer: double (180°) turn", tag:'180°' },
  "F":  { pos:'center', icon:'cw',   plain:"Front face: spins clockwise" },
  "F'": { pos:'center', icon:'ccw',  plain:"Front face: spins counter-clockwise" },
  "F2": { pos:'center', icon:'cw',   plain:"Front face: double (180°) turn", tag:'180°' },
};
const ICON_GLYPH = { up:'&#8593;', down:'&#8595;', left:'&#8592;', right:'&#8594;', cw:'&#8635;', ccw:'&#8634;' };

const FACE_INFO = [
  {k:'F', name:'Front', color:'blue',   sub:'faces you'},
  {k:'B', name:'Back',  color:'green',  sub:'faces away'},
  {k:'U', name:'Up',    color:'yellow', sub:'top layer'},
  {k:'D', name:'Down',  color:'white',  sub:'bottom layer'},
  {k:'L', name:'Left',  color:'orange', sub:'left layer'},
  {k:'R', name:'Right', color:'red',    sub:'right layer'},
];

// A few claims below were computationally verified against this engine rather
// than assumed (full method + results in commit history / session notes) —
// stripped from the learner-facing copy since "(Verified: ...)" reads as
// developer scaffolding, not a teaching aid, but noted here for maintainers:
//   Stage 3 "insert to the left": the mirror algorithm was simulated and does
//     return the cube to solved from its own matching setup, same as the
//     right-hand version.
//   Stage 4 (Yellow Cross): simulated running the formula from a mirrored-L
//     or front-back line — confirmed it does NOT make progress, so getting
//     the shape right but the rotation wrong really is a dead end, not just
//     slow, and needs a re-diagnose rather than a repeat.
//   Stage 5 (Match Top Edges): over the four rotations of the top layer there
//     is always one with 2 or 4 matching edges, so "no match" only ever means
//     "keep turning". From two opposite matches, one run of the formula always
//     leaves an adjacent pair after another turn of the top.
//   Stage 6 (Position Top Corners) "no correct corners": verified by
//     permutation-group analysis (and cross-checked against this engine) that
//     the only "zero correctly placed" states reachable at this point in a
//     legal solve are double-transpositions, and running the formula once
//     from any of them always yields exactly one correctly-placed corner —
//     never zero, never more than one.
//   Stage 7 (Orient Top Corners): with the cube upside down the formula must be
//     R U R' U'. Its even repetitions change nothing in the bottom layer except
//     the working corner, which is what makes turning D between corners safe.
//     (R' D' R D, used here originally, disturbs the rest of the bottom layer
//     and solves only the already-solved case out of 27. It is the right
//     formula only for the version that does NOT flip the cube.)
//     tests/engine.test.js checks all 27 corner cases.
// Small top-view schematic for Stage 5's three diagnosis branches (adjacent /
// opposite / no matching pair). Deliberately color-agnostic — a learner's own
// cube can have any color arrangement, so "matched" is shown as a checkmark,
// never a specific color, matching the "trust the centers, not the colors
// shown here" rule from Cube Basics. `matched` is a Set of 'front'|'back'|
// 'left'|'right' — whichever positions currently show a side color matching
// the center below them.
function edgeMatchDiagram(matched, caption){
  // All coordinates kept within the 0..120 x 0..130 viewBox, including label
  // text — an earlier version anchored LEFT/RIGHT labels past the edge of
  // the canvas and got silently clipped to a single letter.
  const tabs = {
    back:  { x:45, y:12, w:30, h:20, lx:60, ly:7   },
    front: { x:45, y:92, w:30, h:20, lx:60, ly:126 },
    left:  { x:10, y:47, w:20, h:30, lx:20, ly:42  },
    right: { x:90, y:47, w:20, h:30, lx:100,ly:42  },
  };
  const tabSvg = Object.entries(tabs).map(([side, t]) => {
    const ok = matched.has(side);
    const fill = ok ? 'var(--good-soft)' : 'var(--surface-2)';
    const stroke = ok ? 'var(--good)' : 'var(--border-soft)';
    const glyphColor = ok ? 'var(--good)' : 'var(--text-faint)';
    const glyph = ok ? '&#10003;' : '?';
    const cx = t.x + t.w/2, cy = t.y + t.h/2;
    return `
      <rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>
      <text x="${cx}" y="${cy+4}" text-anchor="middle" font-size="13" font-weight="700" fill="${glyphColor}">${glyph}</text>
      <text x="${t.lx}" y="${t.ly}" text-anchor="middle" font-size="8" letter-spacing=".05em" fill="var(--text-faint)" font-family="var(--font-mono)">${side.toUpperCase()}</text>`;
  }).join('');
  return `
    <figure class="edge-diagram">
      <svg viewBox="0 0 120 132" role="img" aria-label="${caption.replace(/"/g,'&quot;')}">
        <rect x="30" y="32" width="60" height="60" rx="6" fill="var(--c-core)" stroke="var(--border)" stroke-width="1.5"/>
        ${tabSvg}
      </svg>
      <figcaption>${caption}</figcaption>
    </figure>`;
}
const STAGE5_DIAGRAMS = `
  <div class="edge-diagram-row">
    ${edgeMatchDiagram(new Set(['back','right']), 'Adjacent match — hold these two at back + right, then run the formula')}
    ${edgeMatchDiagram(new Set(['front','back']), 'Opposite match — run the formula once, then turn the top and look again')}
    ${edgeMatchDiagram(new Set([]), 'No match, or only one — just keep turning the top layer')}
  </div>`;

// Stage 7's bottom-view hold diagram: the underside of the cube as you see it
// when you tip the front edge up towards you. FRONT is therefore at the top of
// the picture and right stays on the right. The front-right corner is the only
// "working slot".
const STAGE7_DIAGRAM = `
  <div class="edge-diagram-row">
    <figure class="edge-diagram">
      <svg viewBox="-8 0 148 132" role="img" aria-label="Bottom view, front edge at the top of the picture: work on the front-right corner">
        <rect x="26" y="32" width="80" height="80" rx="6" fill="var(--c-core)" stroke="var(--border)" stroke-width="1.5"/>
        <line x1="66" y1="32" x2="66" y2="112" stroke="var(--border)" stroke-width="1.5"/>
        <line x1="26" y1="72" x2="106" y2="72" stroke="var(--border)" stroke-width="1.5"/>
        <rect x="66" y="32" width="40" height="40" rx="4" fill="var(--good-soft)" stroke="var(--good)" stroke-width="2"/>
        <text x="86" y="56" text-anchor="middle" font-size="11" font-weight="700" fill="var(--good)">HOLD</text>
        <text x="66" y="24" text-anchor="middle" font-size="8" letter-spacing=".05em" fill="var(--text-faint)" font-family="var(--font-mono)">FRONT</text>
        <text x="66" y="126" text-anchor="middle" font-size="8" letter-spacing=".05em" fill="var(--text-faint)" font-family="var(--font-mono)">BACK</text>
        <text x="8" y="76" text-anchor="middle" font-size="8" letter-spacing=".05em" fill="var(--text-faint)" font-family="var(--font-mono)">LEFT</text>
        <text x="124" y="76" text-anchor="middle" font-size="8" letter-spacing=".05em" fill="var(--text-faint)" font-family="var(--font-mono)">RIGHT</text>
      </svg>
      <figcaption>The bottom (yellow) layer, seen by tipping the front of the cube up. Always work on the front-right corner.</figcaption>
    </figure>
    <figure class="edge-diagram">
      <svg viewBox="0 0 132 132" role="img" aria-label="Between corners, turn only the bottom layer — never spin the whole cube">
        <rect x="26" y="32" width="80" height="80" rx="6" fill="none" stroke="var(--border-soft)" stroke-width="1.5" stroke-dasharray="3 3"/>
        <rect x="26" y="72" width="80" height="40" rx="6" fill="var(--surface-2)" stroke="var(--accent)" stroke-width="2"/>
        <path d="M 36 92 A 30 30 0 1 1 40 104" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
        <path d="M 40 104 l -8 -2 l 3 -8 z" fill="var(--accent)"/>
        <text x="66" y="96" text-anchor="middle" font-size="12" font-weight="700" fill="var(--accent)">D</text>
      </svg>
      <figcaption>Between corners, turn only the bottom (D) layer — never rotate the whole cube.</figcaption>
    </figure>
  </div>`;

// Shared label for the numbered per-corner workflow box (Stage 7) — kept as
// one constant, not duplicated between cube-engine.js's render() and
// finger-training.js's stage-load code, so it only needs translating once
// whenever this site adds languages.
const WORKFLOW_HEAD_LABEL = "Repeat for each corner:";

// Stage 1's daisy-method target diagram, reusing the same top-view tab
// layout as Stage 5's edgeMatchDiagram — here each tab marks "this edge is
// up in the top layer, white facing up" (a completed petal) rather than
// "this edge matches its center." The recurring beginner failure isn't the
// freeing move, it's not knowing what a finished daisy is actually supposed
// to look like, so showing an in-progress vs. complete pair matters more
// here than for any other stage.
// The side view that decides whether a petal may go down: its side color
// against the center right below it.
function petalMatchDiagram(petal, center, ok, caption){
  const cell = (x, y, fill, extra='') => `<rect x="${x}" y="${y}" width="26" height="26" rx="4" fill="${fill}" ${extra}/>`;
  const mark = ok ? 'var(--good)' : 'var(--warn)';
  const blank = [[19,38],[75,38],[19,66],[75,66],[19,94],[47,94],[75,94]].map(([x,y]) => cell(x, y, 'var(--surface)')).join('');
  return `
    <figure class="edge-diagram petal-match">
      <svg viewBox="0 0 120 132" role="img" aria-label="${caption.replace(/"/g,'&quot;')}">
        <rect x="15" y="34" width="90" height="90" rx="7" fill="var(--c-core)" stroke="var(--border)" stroke-width="1.5"/>
        ${blank}
        <rect x="47" y="22" width="26" height="11" rx="3" fill="var(--c-white)"/>
        <text x="60" y="15" text-anchor="middle" font-size="8" letter-spacing=".05em" fill="var(--text-faint)" font-family="var(--font-mono)">PETAL</text>
        ${cell(47, 38, `var(--c-${petal})`, `stroke="${mark}" stroke-width="2.5"`)}
        ${cell(47, 66, `var(--c-${center})`, `stroke="${mark}" stroke-width="2.5"`)}
        <circle cx="98" cy="65" r="11" fill="${mark}"/>
        <text x="98" y="69.5" text-anchor="middle" font-size="13" font-weight="800" fill="#001820">${ok ? '&#10003;' : '&#10007;'}</text>
      </svg>
      <figcaption>${caption}</figcaption>
    </figure>`;
}
const STAGE1_DIAGRAMS = `
  <div class="edge-diagram-row">
    ${edgeMatchDiagram(new Set(['back','right']), 'Daisy in progress — two petals placed, two white edges still buried or facing sideways')}
    ${edgeMatchDiagram(new Set(['front','back','left','right']), 'Complete daisy — all four white edges up in the top layer, petals facing straight up around yellow')}
    ${petalMatchDiagram('orange', 'red', false, 'No match — the petal\'s side color is different from the center below. Keep turning the top')}
    ${petalMatchDiagram('red', 'red', true, 'Match — same color as the center below. Now turn this face twice')}
  </div>`;

// Reverses a move list (last move first, each turn undone). Used to work out a
// demo's opening position from the moves it is about to play.
function invertMoves(moves){
  return moves.slice().reverse().map(m => m.includes('2') ? m : m.includes("'") ? m[0] : m + "'");
}

// Stage 7 plays the whole routine on two corners, not one lone repetition: the
// first corner needs 2 rounds, the second needs 4. It opens on a position a
// learner can really have here (first two layers solved, two corners twisted).
const RIGHTY = "R U R' U'";
const STAGE7_DEMO = [
  { label:"Corner 1 — round 1 of 2", moves:RIGHTY.split(' ') },
  { label:"Corner 1 — round 2 of 2", moves:RIGHTY.split(' ') },
  { label:"Corner 1 is done — bring in the next corner", moves:["D"] },
  { label:"Corner 2 — round 1 of 4", moves:RIGHTY.split(' ') },
  { label:"Corner 2 — round 2 of 4", moves:RIGHTY.split(' ') },
  { label:"Corner 2 — round 3 of 4", moves:RIGHTY.split(' ') },
  { label:"Corner 2 — round 4 of 4", moves:RIGHTY.split(' ') },
  { label:"Line up the bottom layer", moves:["D'"] },
];

// Optional fields:
//   demo      — labelled groups of moves to play instead of `alg` played once
//   view      — 'left' turns the camera to show the left face (default: right)
//   sheetAlg / sheetNote — wording for the one-page print reference
// Stage 1 shows the part beginners miss: turn the top until the petal's side
// color matches the center below it, and only then turn that face twice.
const STAGE1_DEMO = [
  { label:"Petal 1 — turn the top until its side color matches the front center", moves:["U"] },
  { label:"It matches: turn the front twice", moves:["F2"] },
  { label:"Petal 2 — turn the top until its side color matches the right center", moves:["U"] },
  { label:"It matches: turn the right side twice", moves:["R2"] },
];

// `result` is shown when a stage's demo ends, next to the outlined pieces.
const STAGES = [
  { title:"White Cross", result:'white cross on the bottom, and all four side colors match their centers.', desc:"Put the four white edges around the white center, each one matching its side center.",
    alg:"U F2 U R2", demo:STAGE1_DEMO,
    before:"R U R' U' L' U' L U F U2 F'".split(' ').concat(invertMoves(STAGE1_DEMO.flatMap(g => g.moves))),
    goalFlow:["Build the Daisy", "Match each petal's side color to its side center", "Turn that face 180°", "Check the white cross"],
    algNote:"An example, not a fixed formula: two petals being matched and turned down.",
    sheetAlg:"Daisy, match the side center, then F2",
    sheetNote:"White edges around the yellow center first. Match each petal's side color to its center, then turn that face twice.",
    hold:"White center on the bottom, yellow center on top. Keep this hold until Stage 7.",
    diagramHTML: STAGE1_DIAGRAMS,
    tip:'<strong>1. Build a daisy:</strong> bring all four white edges to the top layer, white facing up, around the yellow center. <strong>2. Turn each petal down:</strong> turn the top (<code>U</code>) until the petal\'s side color <strong>matches the side center right below it</strong>, then turn that face twice. Do this for all four. A white cross whose sides don\'t match the centers is not finished.',
    cases:[
      { title:"Before you bring any edge up", body:"Turn the top layer (<code>U</code>) until the spot you are about to fill has <strong>no petal</strong> in it. Otherwise you will knock a finished petal out." },
      { title:"I have a white cross, but a side color doesn't match its center", body:"That white edge is in the wrong place. Turn its face twice to bring it back up as a petal. Do this for every edge that doesn't match, then turn the top until each one matches its side center and turn it down again." },
      { title:"The white edge is in the middle layer", body:"Hold it at the front-right. White on the <strong>front</strong>: turn <code>R</code>. White on the <strong>right</strong>: turn <code>F'</code>. It lands in the top layer with white facing up." },
      { title:"The white edge is on the bottom, white facing down", body:"Hold it at the front, make sure the front spot on top is empty, and turn <code>F2</code>." },
      { title:"The white edge is in the top or bottom layer, white facing sideways", body:"Hold it at the front. If it is on top, turn <code>F</code>. If it is on the bottom, first make sure the front spot on top is empty, then turn <code>F'</code>. The edge is now at the front-right with white on the front. Clear the right spot on top with <code>U</code>, then turn <code>R</code>." },
    ],
    checklist:["The bottom shows a white plus sign", "Go around all four sides: each white edge's side color matches the center above it", "The yellow center is still on top"] },
  { title:"White Corners (First Layer)", result:'the whole first layer is done, and the bottom row matches every side center.', desc:"Put in the four white corners to finish the first layer.",
    alg:RIGHTY, before:"U R U' R' U R U' L' U R' U' L".split(' '),
    sheetAlg:"R U R' U' — repeat until solved",
    sheetNote:"Corner above its slot at the front-right. It takes 1, 3 or 5 rounds.",
    hold:"White on the bottom. Hold the empty slot at the front-right, with its corner directly above it.",
    tip:'Find a white corner in the top layer and look at its two other colors. Turn the top until the corner is above the slot <strong>between those two centers</strong>. Repeat <code>R U R\' U\'</code> until the corner is in its slot with <strong>white facing down</strong>, then stop. It takes 1, 3 or 5 rounds. The corner popping in and out along the way is normal.',
    cases:[
      { title:"No white corner in the top layer", body:"One is stuck in the bottom layer in the wrong slot or twisted. Hold it at the front-right and do <code>R U R' U'</code> once. It pops up to the top layer; now put it in as normal." },
      { title:"White is facing straight up", body:"Nothing special to do. Hold the corner above its slot and keep repeating <code>R U R' U'</code>. This one takes 3 rounds." },
    ],
    checklist:["The whole bottom face is white", "On all four sides, the bottom row matches the center above it"] },
  { title:"Second Layer Edges", result:'the bottom two layers are done, all the way around.', desc:"Put four edges into the middle layer.",
    alg:"U R U' R' U' F' U F", before:"F' U' F U R U R' U' R U' L' U R' U' L U".split(' '),
    sheetAlg:"Right: U R U' R' U' F' U F\nLeft: U' L' U L U F U' F'",
    sheetNote:"Match the edge's side color to the front center. Its top color tells you whether it goes right or left.",
    hold:"White on the bottom. Hold the edge at the top-front. Its slot is at the front-right.",
    tip:'Find a top edge with no yellow. Turn the top until its <strong>side color</strong> matches the center below, and face that side. Now look at its <strong>top color</strong>: it matches the right center, so the edge goes right.',
    variants:[
      { key:'right', label:'Insert right (default)',
        alg:"U R U' R' U' F' U F", before:"F' U' F U R U R' U' R U' L' U R' U' L U".split(' '),
        hold:"White on the bottom. Hold the edge at the top-front. Its slot is at the front-right.",
        tip:'Find a top edge with no yellow. Turn the top until its <strong>side color</strong> matches the center below, and face that side. Now look at its <strong>top color</strong>: it matches the right center, so the edge goes right. If it matches the left center, choose "Insert left".' },
      { key:'left', label:'Insert left', view:'left',
        alg:"U' L' U L U F U' F'", before:"F U F' U' L' U' L U R U' L' U R' U' L U".split(' '),
        hold:"White on the bottom. Hold the edge at the top-front. Its slot is at the front-<strong>left</strong>.",
        tip:'Same start: match the edge\'s <strong>side color</strong> to the front center. This time its <strong>top color</strong> matches the left center, so the edge goes left.' },
    ],
    cases:[
      { title:"The edge needs to go left instead of right", body:'The edge\'s top color matches the left center. Use the mirror moves: <code>U\' L\' U L U F U\' F\'</code>. Choose "Insert left" above to watch it.' },
      { title:"Every top edge has yellow, but the middle layer isn't finished", body:'An edge is in the wrong middle slot, or in the right slot the wrong way round. Hold it at the front-right and do the insert-right moves once. It comes up to the top; now put it in as normal.' },
    ],
    checklist:["The white face is still complete", "On all four sides, the bottom two rows match the center"] },
  { title:"Yellow Cross", result:'a yellow cross on top. The corners don\'t matter yet.', desc:"Make a yellow cross on top.",
    alg:"F R U R' U' F'", before:"F U R U' R' F' U2".split(' '),
    sheetAlg:"F R U R' U' F'",
    sheetNote:"Line held left-to-right: once. L held at back and left: twice. Dot: once, then treat it as an L.",
    hold:"Yellow center on top. Turn the top layer to line up your shape first.",
    tip:'Look only at the yellow edges on top. <strong>Line:</strong> hold it left-to-right and do the moves <strong>once</strong>. <strong>L-shape:</strong> hold it at the back and left and do the moves <strong>twice</strong>. <strong>Dot</strong> (no yellow edges): do the moves once, which gives you an L, then follow the L step. If you get stuck, check the direction of your shape.',
    checklist:["The top shows a yellow plus sign (the corners don't matter yet)", "The bottom two layers are still solved"] },
  { title:"Match Top Edges", result:'all four top edges match their side centers.', desc:"Make each yellow edge match its side center.",
    alg:"R U R' U R U2 R' U", before:"U' R U2 R' U' R U' R' R U' L' U R' U' L U".split(' '),
    sheetNote:"Turn the top until two or more edges match. Hold two neighbors at back and right. If they are opposite, do it once and look again.",
    hold:"Yellow on top. Turn the top until at least two edges match their centers. Hold the two matching ones at the <strong>back</strong> and <strong>right</strong>.",
    diagramHTML: STAGE5_DIAGRAMS,
    tip:'There is <strong>always</strong> a position of the top layer where two or four edges match, so keep turning until you find it. All four match? Go to Stage 6. Two neighbors match? Hold them at the back and right and do the moves once.',
    cases:[
      { title:"No adjacent matching pair", body:"Your two matching edges are opposite each other. Do the moves once from any side. Then turn the top again: this time you will find two matching neighbors. Hold them at the back and right and do the moves once more." },
    ],
    checklist:["The yellow cross is still there", "All four top edges match the center on their side", "The bottom two layers are still solved"] },
  { title:"Position Top Corners", result:'every top corner is in its place. Twisted is fine.', desc:"Move each top corner to its correct place. It may still be twisted.",
    alg:"R U' L' U R' U' L U", before:"R U' L' U R' U' L U' L' U R U' L U R' U L' U R U' L U R' U' U' L' U R U' L U R'".split(' '),
    sheetNote:"Correct corner at the front-left. Do it once or twice. No correct corner: do it once, then look again.",
    hold:"Yellow on top. Find a corner that is already in the right place and hold it at the <strong>front-left</strong>.",
    tip:'A corner is in the right place when its three colors match the three centers around it, <strong>even if it is twisted</strong>. Keep that corner at the front-left. Do the moves once and check. If the others are not in place yet, do them once more.',
    cases:[
      { title:"No correct corners", body:"Do the moves once from any side. Exactly one corner will then be in the right place. Hold it at the front-left and continue." },
    ],
    checklist:["Each top corner has the same three colors as the centers around it (twisted is fine)", "The four top edges still match"] },
  { title:"Orient Top Corners & Finish", result:'the cube is solved!', desc:"Turn the cube upside down and twist the last corners until yellow faces down.",
    alg:RIGHTY, demo:STAGE7_DEMO, before:invertMoves(STAGE7_DEMO.flatMap(g => g.moves)), flip:true,
    algNote:"The same moves as Stage 2. Do them 2 or 4 times per corner.",
    sheetAlg:"R U R' U' — 2 or 4 times per corner",
    sheetNote:"Cube upside down, white on top. Twisted corner at front-right-bottom. Turn only D to bring in the next corner. Finish by lining up the bottom layer.",
    hold:"Turn the whole cube upside down: white on top, yellow on the bottom. Hold a twisted corner at the front-right-<em>bottom</em>.",
    diagramHTML: STAGE7_DIAGRAM,
    workflow:[
      "Hold a corner whose yellow is <strong>not</strong> facing down at the front-right-bottom.",
      "Do <code>R U R' U'</code> <strong>2 times</strong>. Is yellow facing down now? If not, do it 2 more times. Always 2 or 4, never an odd number.",
      "Turn <strong>only the bottom layer</strong> (<code>D</code>) to bring the next twisted corner to the front-right-bottom.",
      "Repeat steps 2 and 3 until yellow faces down on all four corners.",
      "Turn the bottom layer until its sides match the centers.",
      "Turn the cube back over. It is solved!",
    ],
    tip:'<strong>The cube will look scrambled between corners. That is normal, so don\'t stop.</strong> Finish all four <code>R U R\' U\'</code> moves every round, and don\'t turn the whole cube until the end. The other layers come back when the last corner is done.',
    checklist:["Yellow faces down on all four corners", "The bottom layer is lined up with the centers", "All six faces are one solid color"] },
];

/* =====================================================================
   STAGE CONTROLLER
   ===================================================================== */
// Quarter-turn duration per speed. Slow sits at ~1.3s/turn (the 1.2–1.4s
// range that actually reads as "slow enough to follow"). A double ("2") move
// is played as two separate quarter-turns with a distinct pause between them
// (DOUBLE_PAUSE_MS) rather than one continuous 180° sweep, so it reads as
// "turn, then turn again" instead of a single hard-to-follow blur.
// "verySlow" is only offered as a button on the full-screen finger-training
// page (the main tutorial keeps its original 3-speed picker) — kept here so
// both pages share one source of truth for timing.
const SPEED_MS = { verySlow:2000, slow:1300, medium:650, fast:340 };
const GAP_MS = { verySlow:700, slow:450, medium:260, fast:150 }; // pause after each move during auto-play
const DOUBLE_PAUSE_MS = { verySlow:900, slow:600, medium:380, fast:220 }; // pause between the two halves of a "2" move
let GLOBAL_SPEED = 'slow';

// These are common starting-point grips, not the only correct way to hold a
// turn — comfortable technique varies from cuber to cuber. The standard "home"
// grip is index fingers resting near the U layer with middle/ring fingers
// supporting from below; treat every cue here as a suggestion to try first.
const FINGER_TRICKS = {
  "R":  { hand:'Right hand', finger:'Middle finger', cue:'One common approach: push the front-right edge straight up, pivoting off the middle finger — thumb and index stay put.' },
  "R'": { hand:'Right hand', finger:'Index finger',  cue:'Hook the same edge with your index finger and pull it back down to the front.' },
  "L":  { hand:'Left hand',  finger:'Index finger',  cue:'Push the front-left edge straight down.' },
  "L'": { hand:'Left hand',  finger:'Ring finger',   cue:'Push the same edge back up to the front.' },
  "U":  { hand:'Right hand', finger:'Index / thumb', cue:'Sweep the top layer left — keep the left hand still and low on the cube.' },
  "U'": { hand:'Right hand', finger:'Index / thumb', cue:'Sweep the top layer right with the same steady left hand.' },
  "D":  { hand:'Right hand', finger:'Thumb',         cue:'A workable option: roll the bottom-front edge right without turning the whole cube over. Less universal than the other grips here — many cubers turn D with whichever hand is free instead.' },
  "D'": { hand:'Left hand',  finger:'Thumb',         cue:'Same idea, other direction: roll the bottom-front edge left. Feel free to swap hands if that\'s more natural for you.' },
  "F":  { hand:'Both hands', finger:'Thumbs',        cue:'A beginner-friendly way to start: spin the front face clockwise like a small steering wheel. As you speed up, most cubers switch to a quicker one-hand push instead.' },
  "F'": { hand:'Both hands', finger:'Thumbs',        cue:'Same steering-wheel motion in reverse, counter-clockwise — again, a good starting point rather than the fastest long-term technique.' },
};

// The moves a stage's demo plays: its labelled `demo` groups when it has them,
// otherwise its formula once through.
function stageMoves(data){
  return data.demo ? data.demo.flatMap(g => g.moves) : data.alg.split(' ');
}
// Which demo group starts at move `i` (null if none does).
function demoLabelAt(data, i){
  let start = 0;
  for(const g of (data.demo || [])){
    if(start === i) return g.label;
    start += g.moves.length;
  }
  return null;
}

class StageController{
  constructor(stageEl, data, index){
    this.el = stageEl;
    this.data = data;
    this.index = index;
    this.variantIdx = 0;
    this.moves = this.activeMoves();
    this.idx = 0;
    this.playing = false;
    this.animating = false;
    this.speed = GLOBAL_SPEED;
    this.done = false;
    this.timer = null;
    this.halfTimer = null;
    this.render();
    this.wire();
  }

  // A stage with a `variants` list (e.g. Stage 3's insert-right/insert-left)
  // can be demoed as more than one starting case — these three helpers pick
  // whichever is currently selected (falling back to the stage's own
  // top-level alg/before/hold for a stage with no variants at all) so the
  // rest of the class never has to branch on "does this stage have variants".
  activeVariant(){ return (this.data.variants && this.data.variants[this.variantIdx]) || null; }
  activeAlg(){ return (this.activeVariant() || this.data).alg; }
  activeDemo(){ return (this.activeVariant() || this.data).demo; }
  activeMoves(){ return stageMoves(this.activeVariant() || this.data); }
  activeView(){ return (this.activeVariant() || this.data).view; }
  activeBefore(){ return (this.activeVariant() || this.data).before; }
  activeHold(){ return (this.activeVariant() || this.data).hold; }
  activeTip(){ return (this.activeVariant() || this.data).tip; }
  activeDiagram(){ return (this.activeVariant() || this.data).diagramHTML; }
  activeWorkflow(){ return (this.activeVariant() || this.data).workflow; }

  // Switches which starting case this stage's demo plays, then fully rebuilds
  // the cube/movelist/labels from scratch — same as a fresh mount, just with
  // a different variant selected. Used by the "Starting case" picker below.
  selectVariant(vi){
    if(vi === this.variantIdx) return;
    this.playing = false; clearTimeout(this.timer); clearTimeout(this.halfTimer);
    this.variantIdx = vi;
    this.moves = this.activeMoves();
    this.idx = 0; this.animating = false;
    this.render();
    this.wire();
  }

  render(){
    this.el.innerHTML = `
      <div class="stage-head">
        <div class="stage-num" id="num-${this.index}"><span class="check">&#10003;</span>${String(this.index+1).padStart(2,'0')}</div>
        <div class="stage-title">
          <h2>${this.data.title}</h2>
          <p>${this.data.desc}</p>
        </div>
        <div class="stage-pill-col">
          <div class="stage-alg-pill">${this.activeAlg()}</div>
          ${this.data.algNote ? `<div class="alg-note">${this.data.algNote}</div>` : ''}
        </div>
      </div>
      ${this.data.goalFlow && this.data.goalFlow.length ? `
      <div class="goal-flow" aria-label="Overall goal for this stage">
        ${this.data.goalFlow.map((step, gi) => `${gi>0 ? '<span class="goal-flow-arrow">&#8594;</span>' : ''}<span class="goal-flow-step">${step}</span>`).join('')}
      </div>` : ''}
      ${this.data.variants && this.data.variants.length>1 ? `
      <div class="variant-picker" role="group" aria-label="Starting case for this demo">
        <span class="variant-picker-label">Starting case:</span>
        <div class="variant-opts">
          ${this.data.variants.map((v,vi)=>`<button type="button" class="variant-opt${vi===this.variantIdx?' active':''}" data-variant="${vi}">${v.label}</button>`).join('')}
        </div>
      </div>` : ''}
      ${this.activeHold() ? `<div class="hold-tip"><strong>&#9995; Hold it like this:</strong> ${this.activeHold()}</div>` : ''}
      <div class="console">
        <div class="cube-col">
          <div class="orient-badge${this.data.flip ? ' flip' : ''}">
            ${this.data.flip
              ? '<strong>&#9888; Now flip the whole cube</strong><span>White centre: TOP &middot; Yellow centre: BOTTOM</span>'
              : '<span>White centre: BOTTOM &middot; Yellow centre: TOP</span>'}
          </div>
          <div class="cube-viewport">
            <div class="cube-scene${this.activeView()==='left' ? ' view-left' : ''}"></div>
            <div class="move-arrow pos-top"><span class="arrow-glyph"></span><span class="move-badge"></span></div>
            <div class="move-arrow pos-bottom"><span class="arrow-glyph"></span><span class="move-badge"></span></div>
            <div class="move-arrow pos-left"><span class="arrow-glyph"></span><span class="move-badge"></span></div>
            <div class="move-arrow pos-right"><span class="arrow-glyph"></span><span class="move-badge"></span></div>
            <div class="move-arrow pos-center"><span class="arrow-glyph"></span><span class="move-badge"></span></div>
          </div>
          <div class="transport">
            <div class="transport-row">
              <button class="tbtn icon" data-act="reset" title="Reset" aria-label="Reset stage">&#8635;</button>
              <button class="tbtn icon" data-act="prev" title="Previous move (←)" aria-label="Previous move">&#8676;</button>
              <button class="tbtn play" data-act="play" title="Play/pause (space)">&#9654; Play</button>
              <button class="tbtn icon" data-act="next" title="Next move (→)" aria-label="Next move">&#8677;</button>
            </div>
            <div class="status-line" aria-live="polite">Ready</div>
          </div>
        </div>
        <div class="movelist-col">
          <div class="movelist-head"><span class="lbl">Move Sequence</span><span class="lbl">${this.moves.length} moves</span></div>
          <div class="movelist${this.moves.length>10 ? ' long' : ''}"></div>
          <a class="ft-pill practice-link" href="finger-training.html?stage=${this.index+1}">&#9995; Practice this algorithm full-screen</a>
        </div>
      </div>
      ${this.activeDiagram() || ''}
      ${this.activeWorkflow() && this.activeWorkflow().length ? `
      <div class="workflow-box">
        <div class="workflow-head">${WORKFLOW_HEAD_LABEL}</div>
        <ol class="workflow-list">
          ${this.activeWorkflow().map(step => `<li>${step}</li>`).join('')}
        </ol>
      </div>` : ''}
      <div class="guide-tip"><strong>How to do it:</strong> ${this.activeTip()}</div>
      ${this.data.cases && this.data.cases.length ? `
      <details class="cases-box">
        <summary>My cube doesn't look like the example — other starting cases</summary>
        <div class="cases-list">
          ${this.data.cases.map(c => `<div class="case-item"><div class="case-title">${c.title}</div><div class="case-body">${c.body}</div></div>`).join('')}
        </div>
      </details>` : ''}
      ${this.data.checklist && this.data.checklist.length ? `
      <div class="checklist-box">
        <div class="checklist-head">Before continuing, check:</div>
        <ul class="checklist-list">
          ${this.data.checklist.map(item => `<li>${item}</li>`).join('')}
        </ul>
        <label class="confirm-row">
          <input type="checkbox" class="confirm-check" ${this.done ? 'checked' : ''}>
          <span>My cube matches this goal — mark Stage ${this.index+1} complete</span>
        </label>
      </div>` : ''}
    `;

    this.sceneEl = this.el.querySelector('.cube-scene');
    this.playBtn = this.el.querySelector('[data-act="play"]');
    this.statusEl = this.el.querySelector('.status-line');
    this.numEl = this.el.querySelector('.stage-num');
    this.confirmCheckEl = this.el.querySelector('.confirm-check');
    this.arrows = {
      top: this.el.querySelector('.move-arrow.pos-top'),
      bottom: this.el.querySelector('.move-arrow.pos-bottom'),
      left: this.el.querySelector('.move-arrow.pos-left'),
      right: this.el.querySelector('.move-arrow.pos-right'),
      center: this.el.querySelector('.move-arrow.pos-center'),
    };
    this.movelistEl = this.el.querySelector('.movelist');
    this.moves.forEach((m,i)=>{
      const label = demoLabelAt(this.activeVariant() || this.data, i);
      if(label){
        const head = document.createElement('div');
        head.className = 'move-group';
        head.textContent = label;
        this.movelistEl.appendChild(head);
      }
      const v = MOVE_VISUAL[m];
      const row = document.createElement('div');
      row.className = 'move-row';
      row.dataset.i = i;
      row.innerHTML = `<span class="idx">${i+1}</span><span class="row-icon">${ICON_GLYPH[v.icon]}</span><span class="row-move">${m}</span><span class="row-plain">${v.plain}</span>`;
      this.movelistEl.appendChild(row);
    });

    this.cubies = this.initCube();
    // this.done survives a variant switch (it's a plain JS flag, not part of
    // the DOM render() just rebuilt) but the freshly-rendered .stage-num
    // element doesn't know that yet — reapply the checkmark so switching a
    // starting case never visually "un-completes" an already-finished stage.
    if(this.done) this.numEl.classList.add('done');
  }

  // Builds a fresh solved cube, then (a) physically flips it 180° if this
  // stage's algorithm is taught in a flipped hand orientation, and (b) plays
  // a silent "before" setup sequence so the demo opens on a realistic
  // pre-solve state instead of an already-solved cube.
  initCube(){
    const cubies = buildCubeDOM(this.sceneEl);
    if(this.data.flip){
      cubies.forEach(c=>{
        c.pos = rotVec(c.pos, 'x', 180);
        c.stickers = c.stickers.map(s=>({ normal: rotVec(s.normal, 'x', 180), color:s.color }));
      });
    }
    (this.activeBefore()||[]).forEach(m => applyMoveLogic(cubies, m));
    cubies.forEach(c=>{ positionCubie(c); renderCubie(c); });
    return cubies;
  }

  wire(){
    this.el.querySelectorAll('.tbtn[data-act]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const act = btn.dataset.act;
        if(act==='play') this.togglePlay();
        if(act==='reset') this.reset();
        if(act==='next') this.stepForward(true);
        if(act==='prev') this.stepBack();
      });
    });
    this.movelistEl.querySelectorAll('.move-row').forEach(row=>{
      row.addEventListener('click', ()=>{
        const target = parseInt(row.dataset.i,10);
        this.jumpTo(target+1);
      });
    });
    this.el.querySelectorAll('.variant-opt').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        this.selectVariant(parseInt(btn.dataset.variant,10));
      });
    });
    if(this.confirmCheckEl){
      this.confirmCheckEl.addEventListener('change', ()=>{
        if(this.confirmCheckEl.checked) this.markComplete();
        else this.unmarkComplete();
      });
    }
  }

  // Every quarter-turn (half of a "2" move included) plays at the same
  // per-speed duration — see playMove() for how a "2" move is split in two.
  duration(move){
    return SPEED_MS[this.speed];
  }

  // Total wall-clock time a move takes to finish playing, including the
  // pause between the two halves of a double ("2") move. Used to schedule
  // the next autoplay tick.
  moveTotalMs(move){
    const q = this.duration(move);
    return (move && move.includes('2'))
      ? totalMoveMs(q) * 2 + DOUBLE_PAUSE_MS[this.speed]
      : totalMoveMs(q);
  }

  // Plays one listed move. A "2" move (e.g. R2) is played as two separate
  // quarter-turns of the same face with a visible pause between them, so
  // beginners can actually see it turn twice instead of one fast 180° blur.
  // Uses its own halfTimer (not this.timer, which autoStep() uses to
  // schedule the *next* move) so the two timers never clobber each other.
  playMove(move, dur, onDone){
    clearTimeout(this.halfTimer);
    if(move && move.includes('2')){
      const face = move[0];
      animateMove(this.sceneEl, this.cubies, face, dur, ()=>{
        this.halfTimer = setTimeout(()=>{
          animateMove(this.sceneEl, this.cubies, face, dur, onDone);
        }, DOUBLE_PAUSE_MS[this.speed]);
      });
    } else {
      animateMove(this.sceneEl, this.cubies, move, dur, onDone);
    }
  }

  setSpeed(speed){
    this.speed = speed;
    // The next autoStep() tick reads this.speed fresh, so a running autoplay
    // picks up the new pacing on its very next move without needing a reset.
  }

  markComplete(){
    if(this.done) return;
    this.done = true;
    this.numEl.classList.add('done');
    if(this.confirmCheckEl) this.confirmCheckEl.checked = true;
    updateProgress();
  }

  // The other half of the manual confirmation: unchecking "My cube matches
  // this goal" un-marks the stage, in case it was checked by mistake.
  unmarkComplete(){
    if(!this.done) return;
    this.done = false;
    this.numEl.classList.remove('done');
    if(this.confirmCheckEl) this.confirmCheckEl.checked = false;
    updateProgress();
  }

  showArrow(move){
    Object.values(this.arrows).forEach(a=>a.classList.remove('show'));
    const v = MOVE_VISUAL[move];
    const a = this.arrows[v.pos];
    const glyph = a.querySelector('.arrow-glyph');
    glyph.innerHTML = ICON_GLYPH[v.icon];
    glyph.className = 'arrow-glyph' + (v.icon==='cw' ? ' spin-cw' : v.icon==='ccw' ? ' spin-ccw' : '');
    const badge = a.querySelector('.move-badge');
    badge.textContent = move + (v.tag ? ' · ' + v.tag : '');
    a.classList.add('show');
  }
  hideArrows(){ Object.values(this.arrows).forEach(a=>a.classList.remove('show')); }

  highlightRow(i){
    this.movelistEl.querySelectorAll('.move-row').forEach((row,k)=>{
      row.classList.toggle('active', k===i);
      row.classList.toggle('played', k<i);
    });
    // A long list scrolls inside its own box; keep the current move in sight
    // without moving the page itself.
    const row = this.movelistEl.querySelectorAll('.move-row')[Math.max(0, i)];
    if(row && this.movelistEl.classList.contains('long')){
      this.movelistEl.scrollTop = i < 0 ? 0 : row.offsetTop - this.movelistEl.clientHeight/2;
    }
  }

  reset(){
    this.playing = false; clearTimeout(this.timer); clearTimeout(this.halfTimer);
    this.idx = 0; this.animating = false;
    this.cubies = this.initCube();
    this.hideArrows();
    this.highlightRow(-1);
    this.setPlayBtn('idle');
    this.statusEl.innerHTML = 'Ready';
  }

  setPlayBtn(state){
    this.playBtn.classList.remove('playing','done');
    if(state==='playing'){ this.playBtn.classList.add('playing'); this.playBtn.innerHTML = '&#10074;&#10074; Pause'; }
    else if(state==='done'){ this.playBtn.classList.add('done'); this.playBtn.innerHTML = '&#8635; Replay'; }
    else { this.playBtn.innerHTML = '&#9654; Play'; }
  }

  togglePlay(){
    if(this.idx >= this.moves.length){ this.reset(); this.playing = true; this.setPlayBtn('playing'); this.autoStep(); return; }
    // Note: only this.timer (the "trigger next move" timer) is cleared here.
    // this.halfTimer, if a double ("2") move is mid-pause between its two
    // quarter-turns, is deliberately left to finish in the background — same
    // as pausing mid-animation on any single move already does — so
    // animating/idx bookkeeping always completes and never gets stuck.
    if(this.playing){ this.playing=false; clearTimeout(this.timer); this.setPlayBtn('idle'); this.statusEl.innerHTML = 'Paused'; return; }
    this.playing = true; this.setPlayBtn('playing');
    this.autoStep();
  }

  // Autoplay is driven by a chain of setTimeout calls (not a fixed setInterval)
  // because quarter-turns and double-turns run for different lengths of time —
  // each tick schedules the next one based on the move it just played.
  autoStep(){
    if(this.animating) return;
    if(this.idx >= this.moves.length){
      this.playing=false; clearTimeout(this.timer);
      this.setPlayBtn('done'); this.hideArrows(); this.showResult();
      // Finishing the demo does NOT mark the stage complete on its own — it
      // only proves the animation reached the goal, not that the learner's
      // own physical cube did. Completion is confirmed manually via the
      // "My cube matches this goal" checkbox in the checklist box below.
      return;
    }
    const move = this.moves[this.idx];
    this.stepForward(false);
    if(this.playing){
      clearTimeout(this.timer);
      this.timer = setTimeout(()=>{ if(this.playing) this.autoStep(); }, this.moveTotalMs(move) + GAP_MS[this.speed]);
    }
  }

  stepForward(manual){
    if(this.animating || this.idx>=this.moves.length) return;
    const move = this.moves[this.idx];
    const dur = this.duration(move);
    this.showArrow(move);
    this.highlightRow(this.idx);
    this.statusEl.innerHTML = `Move <b>${this.idx+1}/${this.moves.length}</b> — <b>${move}</b>`;
    this.animating = true;
    this.playMove(move, dur, ()=>{
      this.animating = false;
      this.idx++;
      if(this.idx>=this.moves.length){
        this.hideArrows(); this.highlightRow(this.idx);
        this.showResult();
        this.setPlayBtn('done'); this.playing=false; clearTimeout(this.timer);
        // See autoStep() above — the demo finishing doesn't mark the stage
        // done; only the manual "My cube matches this goal" checkbox does.
      } else if(manual){
        this.hideArrows();
      }
    });
  }

  showResult(){
    this.statusEl.innerHTML = `<b>Sequence complete</b> — <span class="result-text">${this.data.result}</span>`;
    showStageResult(this.sceneEl, this.cubies, this.index);
  }

  stepBack(){
    if(this.animating || this.idx<=0) return;
    this.playing=false; clearTimeout(this.timer); clearTimeout(this.halfTimer); this.setPlayBtn('idle');
    const target = this.idx-1;
    this.jumpTo(target);
  }

  jumpTo(target){
    if(this.animating) return;
    this.playing=false; clearTimeout(this.timer); clearTimeout(this.halfTimer); this.setPlayBtn('idle');
    this.cubies = this.initCube();
    this.idx = 0;
    for(let i=0;i<target;i++){ applyMoveLogic(this.cubies, this.moves[i]); }
    this.cubies.forEach(c=>{ positionCubie(c); renderCubie(c); });
    this.idx = target;
    this.hideArrows();
    this.highlightRow(target-1);
    if(target>=this.moves.length){ this.showResult(); this.setPlayBtn('done'); }
    else this.statusEl.innerHTML = `Ready — move <b>${target+1}/${this.moves.length}</b> next`;
  }
}

// Node/CommonJS export for the test harness (tests/engine.test.js). This
// block never runs in the browser — `module` is undefined there — so it has
// zero effect on the live site. Everything above this line is plain browser
// JS with no top-level DOM access, which is what makes this safe to require().
if(typeof module !== 'undefined' && module.exports){
  module.exports = {
    rotVec, parseMove, applyMoveLogic, makeCubies,
    FACE_AXIS, FACE_ANGLE, FACE_LAYER, MOVE_VISUAL, ICON_GLYPH, FACE_INFO,
    STAGES, isStageOutput, stageMoves, demoLabelAt, invertMoves, SPEED_MS, GAP_MS, DOUBLE_PAUSE_MS, FINGER_TRICKS, WORKFLOW_HEAD_LABEL,
    prefersReducedMotion, motionTimings, totalMoveMs,
  };
}
