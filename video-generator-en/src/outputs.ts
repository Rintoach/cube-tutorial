import type {Cubie} from './cube';

const has = (cubie: Cubie, color: string) => cubie.stickers.some((s) => s.color === color);

// The output of a step: the stickers it has just finished. Step 0 is the daisy,
// the first half of step 1.
export const isOutput = (cubie: Cubie, color: string, step?: number) => {
  const kind = cubie.stickers.length; const white = has(cubie, 'white'); const yellow = has(cubie, 'yellow');
  switch (step) {
    case 0: return (kind === 2 && color === 'white') || (kind === 1 && yellow);
    case 1: return (white && kind === 2) || (kind === 1 && !yellow); // the cross and the side centers it must match
    case 2: return white && (kind === 3 || color === 'white');
    case 3: return kind === 2 && !white && !yellow;
    case 4: return color === 'yellow' && kind < 3;
    case 5: return kind === 2 && yellow;
    case 6: return kind === 3 && yellow;
    case 7: return true;
    default: return false;
  }
};

// Pieces to watch right now: a group, or one piece named by its colors ("blue+red").
export const isMarked = (cubie: Cubie, sticker: Cubie['stickers'][number], marks: string[]) => marks.some((mark) => {
  const kind = cubie.stickers.length;
  switch (mark) {
    case 'white-edges': return kind === 2 && has(cubie, 'white');
    case 'white-corners': return kind === 3 && has(cubie, 'white');
    case 'middle-edges': return kind === 2 && !has(cubie, 'white') && !has(cubie, 'yellow');
    case 'yellow-edges': return kind === 2 && has(cubie, 'yellow');
    case 'yellow-corners': return kind === 3 && has(cubie, 'yellow');
    case 'yellow-up': return kind < 3 && sticker.color === 'yellow' && sticker.normal[1] === 1;
    default: return cubie.stickers.map((s) => s.color).sort().join('+') === mark;
  }
});

// Camera `t` seconds into a beat, moving on from where the beat before left it.
const rest = (view?: string) => ({tilt: view === 'under' || view === 'match' ? 40 : view === 'top' ? -52 : -22, turn: view === 'left' ? 32 : -32});
export const camera = (view: string | undefined, before: string | undefined, t: number, length: number) => {
  const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
  const from = rest(before); const to = rest(view);
  if (view === 'match') { // once around to compare the side centers, then tip to show the cross
    const spin = length - 2.4;
    return {tilt: from.tilt + (-22 - from.tilt) * ease(t / 0.6) + 62 * ease((t - spin) / 0.8), turn: -32 + 360 * ease((t - 0.2) / (spin - 0.3))};
  }
  const glide = ease(t / 0.8);
  return {tilt: from.tilt + (to.tilt - from.tilt) * glide, turn: from.turn + (to.turn - from.turn) * glide + (view === 'around' ? 360 * ease((t - 0.3) / (length - 0.8)) : 0)};
};
