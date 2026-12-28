// node scripts/render-lesson.mjs <lesson-id>   (cube-basics | linkedin-clip)
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {parse} from 'yaml';

const id = process.argv[2];
if (!id) throw new Error('Usage: npm run render -- <lesson-id>');
const lesson = parse(fs.readFileSync(path.resolve('lessons', `${id}.yaml`), 'utf8'));
execFileSync('node', ['scripts/build-lesson.mjs', id], {stdio: 'inherit'});
fs.mkdirSync('out', {recursive: true});
execFileSync('npx', ['remotion', 'render', id, path.resolve('out', lesson.output), '--codec=h264', '--crf=18', '--color-space=bt709'], {stdio: 'inherit', shell: process.platform === 'win32'});
