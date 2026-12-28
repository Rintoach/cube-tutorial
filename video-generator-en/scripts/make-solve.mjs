// Writes src/generated/solve.json: one scramble plus its full solution, found by
// following the website's written steps (the "robot beginner" in the website's
// tests/engine.test.js). So the video can never show a different method.
//   node scripts/make-solve.mjs <path-to-cube-tutorial>
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

const site = path.resolve(process.argv[2] ?? '../../cube-tutorial');
const require = createRequire(import.meta.url);
const engine = require(path.join(site, 'cube-engine.js'));
const source = fs.readFileSync(path.join(site, 'tests', 'engine.test.js'), 'utf8').replaceAll('\r\n', '\n');
const cut = (from, to) => { const a = source.indexOf(from); const b = source.indexOf(to, a); if (a < 0 || b < 0) throw new Error(`Not found in engine.test.js: ${from}`); return source.slice(a, b); };
const robot = cut('function keyOf(pos)', 'const STAGE_GOALS') + cut('const SIDES =', "test('Stage 7 solves all 27");

let log = [];
const applyMoveLogic = (cubies, move) => { log.push(move); engine.applyMoveLogic(cubies, move); };
const flipX = (cubies) => { log.push('x2'); cubies.forEach((c) => { c.pos = engine.rotVec(c.pos, 'x', 180); c.stickers = c.stickers.map((s) => ({normal: engine.rotVec(s.normal, 'x', 180), color: s.color})); }); };
// Whole-cube turns call rotVec on every piece; log them as one "y".
const body = robot.replace('function turnCube(cubies){', "function turnCube(cubies){ log('y');");
const stages = new Function('assert', 'STAGES', 'rotVec', 'applyMoveLogic', 'flipX', 'log', `${body}; return [stage1, stage2, stage3, stage4, stage5, stage6, stage7];`)(
  require('node:assert'), engine.STAGES, engine.rotVec, applyMoveLogic, flipX, (m) => log.push(m));

// U U U -> U', y y -> y2, and so on.
const turns = (m) => (m.includes('2') ? 2 : m.includes("'") ? 3 : 1);
const merge = (moves) => { const out = []; for (const m of moves) { const last = out.at(-1); if (last && last.face === m[0]) { last.n = (last.n + turns(m)) % 4; if (!last.n) out.pop(); } else out.push({face: m[0], n: turns(m)}); } return out.map(({face, n}) => face + ['', '', '2', "'"][n]); };

let seed = 7; const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
let best = null;
for (let k = 0; k < 4000; k++) {
  const scramble = []; while (scramble.length < 18) { const f = 'UDLRFB'[rand(6)]; if (scramble.at(-1)?.[0] !== f) scramble.push(f + ['', "'", '2'][rand(3)]); }
  const cubies = engine.makeCubies(); scramble.forEach((m) => engine.applyMoveLogic(cubies, m));
  const parts = stages.map((stage) => { log = []; stage(cubies); return merge(log); });
  const total = parts.flat().length;
  if (parts.every((p) => p.length >= 6) && (!best || total < best.total)) best = {total, scramble, stages: parts};
}
// Replay from scratch to prove the shortened moves still solve the cube.
const check = engine.makeCubies(); const whole = (axis, deg) => check.forEach((c) => { c.pos = engine.rotVec(c.pos, axis, deg); c.stickers = c.stickers.map((s) => ({normal: engine.rotVec(s.normal, axis, deg), color: s.color})); });
for (const m of [...best.scramble, ...best.stages.flat()]) { if (m[0] === 'y') whole('y', -90 * turns(m)); else if (m === 'x2') whole('x', 180); else engine.applyMoveLogic(check, m); }
const faces = {}; for (const c of check) for (const s of c.stickers) (faces[s.normal.map(Math.round).join()] ??= new Set()).add(s.color);
if (!Object.values(faces).every((f) => f.size === 1)) throw new Error('Replay did not end solved.');
fs.mkdirSync('src/generated', {recursive: true});
fs.writeFileSync('src/generated/solve.json', JSON.stringify(best, null, 1));
console.log(`Solved in ${best.total} moves; per stage: ${best.stages.map((s) => s.length).join(', ')}; scramble: ${best.scramble.join(' ')}`);
