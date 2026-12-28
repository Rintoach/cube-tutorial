# Cube tutorial video generator (English)

Replaces the English part of `../video-generator`, which is kept for the Malayalam version.

Remotion videos for Cube Console, narrated with Qwen3-TTS (English). The cube uses the website's coordinates and camera: yellow up, white down, right face visible.

| Lesson | Output |
|---|---|
| `cube-basics` | 1920x1080 introduction: pieces, hold, reading moves, the seven steps |
| `linkedin-clip` | 1080x1350 clip for beginners: the seven steps, key moves only (`linkedin-clip-slow.mp4`) |

## Setup

```bash
npm ci
bash scripts/setup-tts.sh    # or set TTS_PYTHON to a Python that already has qwen-tts
```

`node_modules` is specific to the operating system: run `npm ci` again after moving between Windows and Linux.

## Render

```bash
npm run render -- cube-basics
npm run render -- linkedin-clip
```

## Editing

Edit `lessons/<id>.yaml`. A scene is a list of beats: a spoken line, a turn, or a pause. Each line is recorded separately and measured, so turns always start with the line they belong to. Only changed lines are recorded again.

`node scripts/make-solve.mjs <path-to-cube-tutorial>` rebuilds the example solve from the website's own written steps. Run it after changing a formula on the website.

`node scripts/check-outputs.mjs` checks that every "Done" result in the LinkedIn clip is really finished at that moment. Run it after editing that lesson.
