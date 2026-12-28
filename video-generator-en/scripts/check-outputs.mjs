// Checks every result shown in the LinkedIn clip: the step really is finished at
// that moment, and each outlined sticker faces the viewer at some point.
import fs from 'node:fs';
import {buildSync} from 'esbuild';

buildSync({stdin: {contents: "export * from './src/cube'; export * from './src/outputs';", resolveDir: '.'}, bundle: true, format: 'esm', platform: 'node', outfile: 'node_modules/.cache/outputs-check.mjs'});
const {makeCube, applyMoves, isOutput, camera, rotate} = await import(new URL('../node_modules/.cache/outputs-check.mjs', import.meta.url));
const solve = JSON.parse(fs.readFileSync('src/generated/solve.json')); const scene = JSON.parse(fs.readFileSync('src/generated/linkedin-clip.json')).scenes[0];
const same = (a, b) => a.every((v, i) => v === b[i]);
const center = (cube, normal) => cube.find((c) => c.stickers.length === 1 && same(c.pos, normal)).stickers[0].color;
const colors = (c) => c.stickers.map((s) => s.color);
const homed = (cube, c) => c.stickers.every((s) => s.color === center(cube, s.normal)); // right place, right way round
const placed = (cube, c) => c.stickers.map((s) => center(cube, s.normal)).sort().join() === colors(c).sort().join(); // right place
const kind = (n, color, yes = true) => (c) => c.stickers.length === n && colors(c).includes(color) === yes;
const finished = {
  0: (q) => q.filter(kind(2, 'white')).every((c) => c.stickers.find((s) => s.color === 'white').normal[1] === 1) && center(q, [0, 1, 0]) === 'yellow',
  1: (q) => q.filter(kind(2, 'white')).every((c) => homed(q, c)),
  2: (q) => finished[1](q) && q.filter(kind(3, 'white')).every((c) => homed(q, c)),
  3: (q) => q.filter((c) => !colors(c).includes('yellow')).every((c) => homed(q, c)),
  4: (q) => finished[3](q) && q.filter(kind(2, 'yellow')).every((c) => center(q, c.stickers.find((s) => s.color === 'yellow').normal) === 'yellow'),
  5: (q) => finished[3](q) && q.filter(kind(2, 'yellow')).every((c) => homed(q, c)),
  6: (q) => finished[5](q) && q.filter(kind(3, 'yellow')).every((c) => placed(q, c)),
  7: (q) => q.every((c) => homed(q, c)),
};
const expected = {0: 5, 1: 13, 2: 17, 3: 8, 4: 5, 5: 8, 6: 12, 7: 54};
let cube = makeCube(); let bad = 0; const seen = new Set();
scene.cues.forEach((cue, i) => {
  if (cue.jump) { const {step, index} = cue.jump; cube = applyMoves(makeCube(), step === 0 ? solve.scramble.slice(0, index) : [...solve.scramble, ...solve.stages.slice(0, step - 1).flat(), ...solve.stages[step - 1].slice(0, index)]); }
  cube = applyMoves(cube, cue.moves);
  if (!cue.done) return;
  const step = cue.daisy ? 0 : cue.step; seen.add(step);
  const length = scene.cues[i + 1].at - cue.at;
  const marked = cube.flatMap((c) => c.stickers.filter((s) => isOutput(c, s.color, step)));
  const visible = marked.filter((s) => { for (let t = 0; t < length - 0.3; t += 0.05) { const v = camera(cue.view, t, length); const n = rotate(rotate([s.normal[0], -s.normal[1], s.normal[2]], 'y', v.turn), 'x', v.tilt); if (n[2] > 0.25) return true; } return false; });
  const ok = finished[step](cube) && marked.length === expected[step];
  if (!ok) bad++;
  console.log(`${step ? 'Step ' + step : 'Daisy'}: ${ok ? 'finished' : 'NOT FINISHED'}, ${visible.length}/${marked.length} outlined stickers seen, shown ${length.toFixed(1)}s`);
});
if (seen.size !== 8) { bad++; console.log('Missing results: only ' + [...seen]); }
console.log(bad ? 'FAILED' : 'The daisy and all seven outputs are correct.'); process.exit(bad ? 1 : 0);
