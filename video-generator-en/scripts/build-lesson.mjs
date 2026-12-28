// Turns lessons/<id>.yaml into src/generated/<id>.json plus one narration track.
// Speech is made one line at a time and measured, so every turn starts exactly
// when its line says it does. Lines already spoken are reused; change a line
// and only that line is recorded again.
//   node scripts/build-lesson.mjs <lesson-id>
// Set TTS_PYTHON to a Python that has qwen-tts installed (default .venv-qwen).
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {parse} from 'yaml';

const id = process.argv[2];
if (!id) throw new Error('Usage: node scripts/build-lesson.mjs <lesson-id>');
const lesson = parse(fs.readFileSync(path.resolve('lessons', `${id}.yaml`), 'utf8'));
const solve = JSON.parse(fs.readFileSync('src/generated/solve.json', 'utf8'));
const TURN = 1.1; // seconds per normal turn
const GAP = 0.35; // breath between beats

const lineFile = (text) => path.resolve('public', 'audio', id, `${crypto.createHash('sha1').update(JSON.stringify([text, lesson.voice])).digest('hex').slice(0, 12)}.wav`);
const jobs = lesson.scenes.flatMap((s) => s.beats).filter((b) => b.say && !fs.existsSync(lineFile(b.say)))
  .map((b) => ({text: b.say, output: lineFile(b.say), speaker: lesson.voice.speaker, language: lesson.voice.language, instruction: lesson.voice.instruction}));
if (jobs.length) {
  const list = path.resolve('public', 'audio', id, 'jobs.json');
  fs.mkdirSync(path.dirname(list), {recursive: true});
  fs.writeFileSync(list, JSON.stringify(jobs));
  execFileSync(process.env.TTS_PYTHON ?? '.venv-qwen/bin/python', ['scripts/tts.py', '--jobs', list], {stdio: 'inherit'});
}
const seconds = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {encoding: 'utf8'}));

const speech = [];
let clock = 0;
const scenes = lesson.scenes.map((scene) => {
  const from = clock; let t = 0.5; const cues = [];
  for (const beat of scene.beats) {
    const {say, turn, fast, pause = 0, hold = 0, solve: step, part, ...show} = beat;
    const all = step === 0 ? solve.scramble : solve.stages[step - 1];
    const moves = step === undefined ? (turn ?? '').split(' ').filter(Boolean) : part ? all.slice(...part) : all;
    const lead = part && !beat.follow && t > 1 ? 0.6 : 0; // let the fade finish before turning
    if (part && !beat.follow) show.jump = {step, index: part[0]}; // where in the real solve this part begins
    const each = fast ?? TURN; const spoken = say ? seconds(lineFile(say)) : 0;
    cues.push({at: t, each, moves, lead, ...show});
    if (say) speech.push({file: lineFile(say), at: from + t});
    t += Math.max(spoken, lead + moves.length * each, hold) + pause + (say || moves.length ? GAP : 0);
  }
  const duration = t + 0.35; clock += duration;
  const {beats, ...rest} = scene;
  return {...rest, from, duration, cues};
});

const track = `audio/${id}/narration.wav`;
const inputs = speech.flatMap((s) => ['-i', s.file]);
const delays = speech.map((s, i) => `[${i}]aresample=48000,adelay=${Math.round(s.at * 1000)}[a${i}]`).join(';');
execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex',
  `${delays};${speech.map((_, i) => `[a${i}]`).join('')}amix=inputs=${speech.length}:normalize=0,apad,atrim=0:${clock.toFixed(3)},loudnorm=I=-15:TP=-1.5:LRA=8,aresample=48000[out]`,
  '-map', '[out]', '-ac', '2', path.resolve('public', track)], {stdio: 'inherit'});

const {voice, scenes: _, ...meta} = lesson;
fs.writeFileSync(`src/generated/${id}.json`, JSON.stringify({...meta, track, duration: clock, scenes}, null, 1));
console.log(`${id}: ${clock.toFixed(1)}s, ${scenes.length} scenes, ${jobs.length} new lines recorded.`);
