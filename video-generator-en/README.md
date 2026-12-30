# Cube tutorial video generator (English)

Replaces the English part of `../video-generator`, which is kept for the Malayalam version.

Remotion videos for Cube Console, narrated with Qwen3-TTS. The cube uses the website's coordinates and camera: yellow up, white down, right face visible. Every color stays visible; the pieces to watch get a bright outline.

| Lesson | Output |
|---|---|
| `cube-full` | 1920x1080 complete YouTube tutorial: all seven steps, with the "if yours looks different" cases |
| `linkedin-clip` | 1080x1350 clip for beginners: the seven steps, key moves only |
| `cube-basics` | 1920x1080 introduction: pieces, hold, reading moves (its scenes are reused in `cube-full`) |

## Setup

```bash
npm ci
bash scripts/setup-tts.sh    # or set TTS_PYTHON to a Python that already has qwen-tts
export CUBE_SITE=../../cube-tutorial    # the website project; examples are built from its steps
```

`node_modules` is specific to the operating system: run `npm ci` again after moving between Windows and Linux.

## Render

```bash
npm run render -- cube-full
npx remotion still thumbnail out/thumbnail.png
```

A build also writes `out/<id>.srt` (subtitles) and, for `cube-full`, `out/cube-full.chapters.txt`. If the chapter times change, update `video-details/youtube.md`.

## Editing

Edit `lessons/<id>.yaml`; the notes at the top of each file explain the fields. Each line is recorded separately and measured, so turns always start with the line they belong to. Only changed lines are recorded again.

## Checks

- `node scripts/check-lesson.mjs <id>` replays the lesson: every example is what the voice says it is, every pattern is the website's own, and every outlined piece can be seen. Run it after each edit.
- `node scripts/check-voice.mjs <id>` transcribes the voice (needs whisper.cpp) and lists lines that differ from the script.
- `node scripts/stills.mjs <id> <folder>` takes one picture per beat; `scripts/fade-sheet.mjs` shows every fade.
- `node scripts/make-solve.mjs <path-to-cube-tutorial>` rebuilds the example solve. Run it after changing a formula on the website.
