// Quick visual check: one still per beat, bundled once.
//   node scripts/stills.mjs <lesson-id> <out-dir>
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition} from '@remotion/renderer';
import {enableTailwind} from '@remotion/tailwind-v4';
import fs from 'node:fs';
import path from 'node:path';

const [id, out] = process.argv.slice(2);
const lesson = JSON.parse(fs.readFileSync(`src/generated/${id}.json`, 'utf8'));
const serveUrl = await bundle({entryPoint: path.resolve('src/index.ts'), webpackOverride: enableTailwind});
const composition = await selectComposition({serveUrl, id});
fs.mkdirSync(out, {recursive: true});
const shots = lesson.scenes.flatMap((s) => s.cues.map((c, i) => ({name: `${s.id}-${String(i).padStart(2, '0')}`, t: s.from + c.at + (c.moves.length ? c.each * (Math.min(c.moves.length, 9) - 0.5) : 0.5)})));
const work = [...shots.entries()];
await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(async () => { while (work.length) { const [n, s] = work.shift(); await renderStill({serveUrl, composition, frame: Math.min(composition.durationInFrames - 1, Math.round(s.t * 30)), output: path.join(out, `${String(n).padStart(3, '0')}-${s.name}.jpeg`), imageFormat: 'jpeg', scale: 0.3}); } }));
console.log(`${shots.length} stills`);
process.exit(0);
