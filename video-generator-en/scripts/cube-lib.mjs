// Cube positions and checks shared by the full lesson's build and check scripts.
// Positions start from the website's own stage results, so they stay in step with it.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {buildSync} from 'esbuild';

fs.mkdirSync('node_modules/.cache', {recursive: true});
buildSync({stdin: {contents: "export * from './src/cube'; export * from './src/outputs';", resolveDir: '.'}, bundle: true, format: 'esm', platform: 'node', outfile: 'node_modules/.cache/cube-lib.mjs'});
export const {makeCube, applyMoves, isOutput, camera, rotate} = await import(new URL('../node_modules/.cache/cube-lib.mjs', import.meta.url));

// Folder of the website project (cube-tutorial).
export const SITE = process.env.CUBE_SITE ?? '../../cube-tutorial';
const site = createRequire(import.meta.url)(fs.realpathSync(SITE) + '/cube-engine.js');
export const STAGES = site.STAGES;
export const split = (moves = '') => moves.split(' ').filter(Boolean);
export const inverse = (m) => m.includes('2') ? m : m.includes("'") ? m[0] : m + "'";
export const undo = (moves) => split(moves).reverse().map(inverse);
// Moves from a solved cube to "step n is done" (0 = solved), as on the website.
export const doneMoves = (n) => n === 0 || n === 7 ? [] : [...STAGES[n - 1].before, ...site.stageMoves(STAGES[n - 1])];
// {done, undo, then}: step `done` finished, with the moves in `undo` still to be made.
export const setupMoves = ({done = 0, undo: left = '', then = ''}) => [...doneMoves(done), ...undo(left), ...split(then)];

const key = (v) => v.join();
export const at = (cube, pos) => cube.find((c) => key(c.pos) === pos);
export const colorAt = (cube, pos, normal) => at(cube, pos)?.stickers.find((s) => key(s.normal) === normal)?.color;
export const center = (cube, normal) => at(cube, key(normal)).stickers[0].color;
export const colors = (c) => c.stickers.map((s) => s.color);
export const homed = (cube, c) => c.stickers.every((s) => s.color === center(cube, s.normal));
export const placed = (cube, c) => c.stickers.map((s) => center(cube, s.normal)).sort().join() === colors(c).sort().join();
const kind = (n, color) => (c) => c.stickers.length === n && colors(c).includes(color);
export const finished = {
  0: (q) => petals(q) === 4,
  1: (q) => q.filter(kind(2, 'white')).every((c) => homed(q, c)),
  2: (q) => finished[1](q) && q.filter(kind(3, 'white')).every((c) => homed(q, c)),
  3: (q) => q.filter((c) => !colors(c).includes('yellow')).every((c) => homed(q, c)),
  4: (q) => finished[3](q) && shape(q) === 'cross',
  5: (q) => finished[3](q) && q.filter(kind(2, 'yellow')).every((c) => homed(q, c)),
  6: (q) => finished[5](q) && q.filter(kind(3, 'yellow')).every((c) => placed(q, c)),
  7: (q) => q.every((c) => homed(q, c)),
};
const SIDES = {front: ['0,1,1', '0,0,1'], right: ['1,1,0', '1,0,0'], back: ['0,1,-1', '0,0,-1'], left: ['-1,1,0', '-1,0,0']};
export const petals = (q) => Object.values(SIDES).filter(([pos]) => colorAt(q, pos, '0,1,0') === 'white').length;
export const shape = (q) => {
  const up = Object.keys(SIDES).filter((s) => colorAt(q, SIDES[s][0], '0,1,0') === 'yellow').sort().join('+');
  return {'': 'dot', 'back+front+left+right': 'cross', 'left+right': 'line', 'back+left': 'L'}[up] ?? up;
};
// Which top edges match the center on their side, e.g. "back+right".
export const matching = (q) => Object.keys(SIDES).filter((s) => colorAt(q, ...SIDES[s]) === colorAt(q, SIDES[s][1], SIDES[s][1])).sort().join('+') || 'none';
const CORNERS = {'front-left': '-1,1,1', 'front-right': '1,1,1', 'back-left': '-1,1,-1', 'back-right': '1,1,-1'};
export const placedCorners = (q) => Object.keys(CORNERS).filter((c) => placed(q, at(q, CORNERS[c]))).join('+') || 'none';
export const cubeFrom = (setup) => applyMoves(makeCube(), setupMoves(setup));
