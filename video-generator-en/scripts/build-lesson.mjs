// Turns lessons/<id>.yaml into src/generated/<id>.json plus one narration track,
// subtitles and YouTube chapters (out/<id>.srt, out/<id>.chapters.txt).
// Speech is made one line at a time and measured, so every turn starts exactly
// when its line says it does. Lines already spoken are reused; change a line
// and only that line is recorded again.
//   node scripts/build-lesson.mjs <lesson-id>
// Set TTS_PYTHON to a Python that has qwen-tts installed (default .venv-qwen), and
// CUBE_SITE to the website project (default ../../cube-tutorial).
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {parse} from 'yaml';
import {applyMoves, at, colors, makeCube, setupMoves, split, undo} from './cube-lib.mjs';

const id = process.argv[2];
if (!id) throw new Error('Usage: node scripts/build-lesson.mjs <lesson-id>');
const load = (name) => {
  let text = fs.readFileSync(path.resolve('lessons', `${name}.yaml`), 'utf8');
  for (const [key, value] of Object.entries(parse(text).patterns ?? {})) text = text.replaceAll(`$${key}`, value);
  return parse(text);
};
const lesson = load(id);
const solve = JSON.parse(fs.readFileSync('src/generated/solve.json', 'utf8'));
const TURN = 1.1; // seconds per normal turn
const GAP = 0.35; // breath between beats
const WORDS = {R: 'Right side up', "R'": 'Right side down', L: 'Left side down', "L'": 'Left side up', U: 'Top to the left', "U'": 'Top to the right', U2: 'Top, twice', F: 'Front, clockwise', "F'": 'Front, counter-clockwise'};

// `include: x` reuses a scene of the basics lesson; `teach` becomes one beat per turn.
const shared = lesson.scenes.some((s) => s.include) ? load('cube-basics').scenes : [];
const expand = (beat) => {
  const {teach, run, times = 1, ...rest} = beat;
  if (teach) return split(teach).map((m, i) => ({say: `${WORDS[m]}.`, turn: m.includes('2') ? `${m[0]} ${m[0]}` : m, fast: m.includes('2') ? 0.9 : 1.25, alg: teach, light: i, line: `${m} = ${WORDS[m].toLowerCase()}`, ...rest, ...(i && rest.mark ? {mark: 'same'} : {})}));
  if (run) return [{turn: Array(times).fill(run).join(' '), alg: run, ...rest}];
  return [beat];
};
const source = lesson.scenes.map((s) => {
  const scene = s.include ? {...shared.find((x) => x.id === s.include), chapter: s.chapter} : s;
  return {...scene, beats: scene.beats.flatMap(expand)};
});

const hash = (text) => `${crypto.createHash('sha1').update(JSON.stringify([text, lesson.voice])).digest('hex').slice(0, 12)}.wav`;
const folders = [path.resolve('public', 'audio', id), ...fs.readdirSync('public/audio').map((d) => path.resolve('public', 'audio', d))];
const lineFile = (text) => { const name = hash(text); return path.join(folders.find((d) => fs.existsSync(path.join(d, name))) ?? folders[0], name); };
const jobs = [...new Set(source.flatMap((s) => s.beats).map((b) => b.say).filter(Boolean))].filter((say) => !fs.existsSync(lineFile(say)))
  .map((say) => ({text: say, output: lineFile(say), speaker: lesson.voice.speaker, language: lesson.voice.language, instruction: lesson.voice.instruction}));
if (jobs.length) {
  const list = path.resolve('public', 'audio', id, 'jobs.json');
  fs.mkdirSync(path.dirname(list), {recursive: true});
  fs.writeFileSync(list, JSON.stringify(jobs));
  execFileSync(process.env.TTS_PYTHON ?? '.venv-qwen/bin/python', ['scripts/tts.py', '--jobs', list], {stdio: 'inherit'});
}
const seconds = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {encoding: 'utf8'}));

// A place such as "top-front-right" or "center-left" names the piece that is there
// now; it is stored by its colors, so the outline follows the piece as it moves.
const AXES = {top: [0, 1, 0], bottom: [0, -1, 0], front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0]};
const GROUPS = ['white-edges', 'white-corners', 'middle-edges', 'yellow-edges', 'yellow-corners', 'yellow-up'];
const pieceAt = (cube, place) => {
  const pos = place.replace('center-', '').split('-').map((p) => { if (!AXES[p]) throw new Error(`Unknown place: ${place}`); return AXES[p]; }).reduce((a, b) => a.map((v, i) => v + b[i]), [0, 0, 0]);
  return colors(at(cube, pos.join())).sort().join('+');
};
const fullSolve = (step, index) => [...solve.scramble.slice(0, step ? undefined : index), ...(step ? [...solve.stages.slice(0, step - 1).flat(), ...solve.stages[step - 1].slice(0, index)] : [])];

const speech = []; const chapters = [];
let clock = 0;
const scenes = source.map((scene) => {
  const from = clock; let t = 0.5; const cues = []; let marks = [];
  let cube = applyMoves(makeCube(), [...(scene.start === 'scrambled' ? solve.scramble : []), ...(scene.setup ?? [])]); const opening = cube;
  if (scene.chapter) chapters.push([from, scene.chapter]);
  for (const beat of scene.beats) {
    const {say, turn, fast, pause = 0, hold = 0, solve: step, part, play, setup, mark, follow, ...show} = beat;
    const all = step === 0 ? solve.scramble : solve.stages[step - 1];
    const moves = step === undefined ? split(turn) : play ? split(play) : part ? all.slice(...part) : all;
    // `start`: the cube fades to this position. `play` writes out turns the solve merged.
    if (setup) show.start = setup.solve === 0 ? solve.scramble : setupMoves(setup);
    if (part && !follow) show.start = [...fullSolve(step, part[0]), ...(play ? [...all.slice(...part), ...undo(play)] : [])];
    if (show.start) cube = applyMoves(makeCube(), show.start);
    if (beat.reset) cube = opening;
    if (mark !== 'same') marks = split((mark ?? '').replaceAll(',', ' ')).map((m) => GROUPS.includes(m) ? m : pieceAt(cube, m));
    if (marks.length) show.marks = marks;
    const lead = show.start && moves.length && t > 1 ? 0.6 : 0; // let the fade finish before turning
    const each = fast ?? TURN; const spoken = say ? seconds(lineFile(say)) : 0;
    cues.push({at: t, each, moves, lead, ...show});
    cube = applyMoves(cube, moves);
    if (say) speech.push({file: lineFile(say), at: from + t, end: from + t + spoken, text: say});
    t += Math.max(spoken, lead + moves.length * each, hold) + pause + (say || moves.length || hold ? GAP : 0);
  }
  const duration = t + 0.35; clock += duration;
  const {beats, ...rest} = scene;
  return {...rest, from, duration, cues};
});

// One track per part keeps ffmpeg's command short on long lessons.
const track = `audio/${id}/narration.wav`; const PART = 40; const parts = [];
for (let p = 0; p < speech.length; p += PART) {
  const lines = speech.slice(p, p + PART); const file = path.resolve('public', 'audio', id, `part-${p / PART}.wav`); parts.push(file);
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...lines.flatMap((s) => ['-i', s.file]), '-filter_complex',
    `${lines.map((s, i) => `[${i}]aresample=48000,adelay=${Math.round(s.at * 1000)}[a${i}]`).join(';')};${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${lines.length}:normalize=0,apad,atrim=0:${clock.toFixed(3)}[out]`,
    '-map', '[out]', '-c:a', 'pcm_f32le', file], {stdio: 'inherit'});
}
execFileSync('ffmpeg', ['-v', 'error', '-y', ...parts.flatMap((f) => ['-i', f]), '-filter_complex',
  `${parts.map((_, i) => `[${i}]`).join('')}amix=inputs=${parts.length}:normalize=0,loudnorm=I=-15:TP=-1.5:LRA=8,aresample=48000[out]`,
  '-map', '[out]', '-ac', '2', path.resolve('public', track)], {stdio: 'inherit'});
parts.forEach((f) => fs.unlinkSync(f));

const stamp = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ',');
const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
fs.mkdirSync('out', {recursive: true});
fs.writeFileSync(`out/${id}.srt`, speech.map((s, i) => `${i + 1}\n${stamp(s.at)} --> ${stamp(Math.min(s.end + 0.3, speech[i + 1]?.at ?? Infinity))}\n${s.text}\n`).join('\n'));
if (chapters.length) fs.writeFileSync(`out/${id}.chapters.txt`, chapters.map(([s, name]) => `${clockText(s)} ${name}`).join('\n') + '\n');
const {voice, scenes: _, patterns, ...meta} = lesson;
fs.writeFileSync(`src/generated/${id}.json`, JSON.stringify({...meta, track, duration: clock, scenes}, null, 1));
console.log(`${id}: ${clockText(clock)}, ${scenes.length} scenes, ${speech.length} lines, ${jobs.length} newly recorded.`);
