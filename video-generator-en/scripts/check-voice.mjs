// Transcribes every recorded line and lists the ones that do not match the script.
//   WHISPER=<whisper-cli> WHISPER_MODEL=<ggml model> node scripts/check-voice.mjs <lesson-id>
// Numbers and punctuation are ignored. Read the list: short lines are often misheard.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';

const id = process.argv[2]; const srt = fs.readFileSync(`out/${id}.srt`, 'utf8');
const lines = srt.trim().split('\n\n').map((b) => b.split('\n')).map(([, time, text]) => ({text, from: time.split(' --> ')[0], to: time.split(' --> ')[1]}));
const sec = (s) => { const [h, m, r] = s.replace(',', '.').split(':').map(Number); return h * 3600 + m * 60 + r; };
const NUM = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight'};
const clean = (s) => s.toLowerCase().replace(/\d/g, (d) => ` ${NUM[d] ?? d} `).replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean);
const seen = new Set(); const work = lines.filter((l) => !seen.has(l.text) && seen.add(l.text)); const dir = 'node_modules/.cache/voice'; fs.mkdirSync(dir, {recursive: true});
const files = work.map((l, i) => { const f = `${dir}/${String(i).padStart(3, '0')}.wav`; execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(sec(l.from)), '-t', String(sec(l.to) - sec(l.from)), '-i', `public/audio/${id}/narration.wav`, '-af', 'apad=pad_dur=1', '-ac', '1', '-ar', '16000', f]); return f; });
const out = execFileSync(process.env.WHISPER, ['-m', process.env.WHISPER_MODEL, '-np', '-nt', '-otxt', ...files.flatMap((f) => ['-f', f])], {encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore']});
let odd = 0;
work.forEach((l, i) => {
  const heard = fs.readFileSync(`${files[i]}.txt`, 'utf8').trim(); const want = clean(l.text); const got = clean(heard);
  const missing = want.filter((w) => !got.includes(w)); const extra = got.filter((w) => !want.includes(w));
  if (missing.length + extra.length) { odd++; console.log(`${l.from.slice(3, 8)} said: ${l.text}\n      heard: ${heard.replace(/\s+/g, ' ')}`); }
});
console.log(`${work.length} different lines, ${odd} to look at.`);
