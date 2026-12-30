// One picture with a frame from the middle of every fade, to spot a broken cube.
//   node scripts/fade-sheet.mjs <lesson-id> <video> <out.jpg>
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';

const [id, video, out] = process.argv.slice(2);
const {scenes} = JSON.parse(fs.readFileSync(`src/generated/${id}.json`));
const times = scenes.flatMap((s) => s.cues.filter((c) => c.start && c.at > 1).flatMap((c) => [s.from + c.at - 0.15, s.from + c.at + 0.2]));
const dir = fs.mkdtempSync('node_modules/.cache/fades-');
times.forEach((t, i) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', t.toFixed(2), '-i', video, '-frames:v', '1', '-vf', 'scale=300:-1', `${dir}/${String(i).padStart(3, '0')}.jpg`]));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/%03d.jpg`, '-vf', `tile=8x${Math.ceil(times.length / 8)}`, '-frames:v', '1', out]);
console.log(`${times.length} fade frames`);
