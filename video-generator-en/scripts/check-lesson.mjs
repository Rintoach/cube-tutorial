// Replays a built lesson and checks what it claims:
//  - every `expect` is true at that moment, and every "Done" result really is done
//  - every pattern on screen is the website's own, and is what the cube is turning
//  - every outlined place is visible to the viewer at some point
//   node scripts/check-lesson.mjs <lesson-id>
import fs from 'node:fs';
import {STAGES, applyMoves, camera, colors, finished, isOutput, makeCube, matching, petals, placedCorners, rotate, shape, split} from './cube-lib.mjs';

const id = process.argv[2]; const lesson = JSON.parse(fs.readFileSync(`src/generated/${id}.json`)); const solve = JSON.parse(fs.readFileSync('src/generated/solve.json'));
const patterns = STAGES.flatMap((s) => [s.alg, ...(s.variants ?? []).map((v) => v.alg)]);
let checks = 0; const problems = []; const say = (ok, text) => { checks++; if (!ok) problems.push(text); };
const truth = (cube, claim) => { const [what, value] = claim.split(' '); return {done: () => finished[value](cube), petals: () => petals(cube) === Number(value), shape: () => shape(cube) === value, match: () => matching(cube) === value, corners: () => placedCorners(cube) === value}[what](); };
for (const scene of lesson.scenes) {
  let cube = applyMoves(makeCube(), [...(scene.start === 'scrambled' ? solve.scramble : []), ...(scene.setup ?? [])]);
  scene.cues.forEach((cue, i) => {
    const where = `${scene.id} beat ${i + 1}`; const length = (scene.cues[i + 1]?.at ?? scene.duration) - cue.at; const step = cue.step ?? scene.step;
    if (cue.start) cube = applyMoves(makeCube(), cue.start);
    if (cue.expect) say(truth(cube, cue.expect), `${where}: expected "${cue.expect}" (petals ${petals(cube)}, shape ${shape(cube)}, matching ${matching(cube)}, corners ${placedCorners(cube)})`);
    if (cue.alg) {
      say(patterns.includes(cue.alg), `${where}: "${cue.alg}" is not a website pattern`);
      const list = split(cue.alg);
      if (cue.light !== undefined) say(cue.moves.every((m) => m[0] === list[cue.light][0] && m.includes("'") === list[cue.light].includes("'")) && cue.moves.length === (list[cue.light].includes('2') ? 2 : 1), `${where}: lit letter is not the turn`);
      else if (cue.moves.length) { const rest = cue.moves.join(' ').split(cue.alg).join('').trim(); say(split(rest).every((m) => m[0] === 'D'), `${where}: turns do not follow the pattern (${rest})`); }
    }
    cube = applyMoves(cube, cue.moves);
    if (cue.done) say(finished[cue.daisy ? 0 : step](cube), `${where}: step ${step} is not done`);
    if (cue.done || (cue.marks && !cue.moves.length)) {
      const shown = cue.done ? cube.flatMap((c) => c.stickers.filter((s) => isOutput(c, s.color, cue.daisy ? 0 : step))) : cube.flatMap((c) => cue.marks.includes([...colors(c)].sort().join('+')) ? [c.stickers] : []);
      const seen = (s) => { for (let t = 0; t < length - 0.3; t += 0.05) { const v = camera(cue.view, scene.cues[i - 1] && !cue.start ? scene.cues[i - 1].view : undefined, t, length); const n = rotate(rotate([s.normal[0], -s.normal[1], s.normal[2]], 'y', v.turn), 'x', v.tilt); if (n[2] > 0.2) return true; } return false; };
      if (cue.done) say(shown.filter(seen).length / shown.length > 0.6, `${where}: result is mostly out of sight`);
      else shown.forEach((piece) => say(piece.some(seen), `${where}: outlined piece ${piece.map((s) => s.color)} is never visible`));
    }
  });
}
problems.forEach((p) => console.log('WRONG', p));
console.log(problems.length ? `FAILED: ${problems.length} of ${checks}` : `${id}: all ${checks} checks passed.`);
process.exit(problems.length ? 1 : 0);
