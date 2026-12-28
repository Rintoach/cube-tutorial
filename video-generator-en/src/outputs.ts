import type {Cubie} from './cube';

const has = (cubie: Cubie, color: string) => cubie.stickers.some((s) => s.color === color);

// Stickers that matter while a step is being done; everything else is dimmed.
export const matters = (cubie: Cubie, color: string, step?: number) => {
  if (!step || step >= 6 || cubie.stickers.length === 1) return true;
  const edge = cubie.stickers.length === 2;
  if (step === 1) return edge && has(cubie, 'white');
  if (step === 2) return has(cubie, 'white');
  if (!has(cubie, 'yellow')) return true;
  return edge && (step === 5 || (step === 4 && color === 'yellow'));
};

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

// Camera while a result is shown, `t` seconds in.
export const camera = (view: string | undefined, t: number, length: number) => {
  const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
  if (view === 'match') { // once around to compare the side centers, then tip to show the cross
    const spin = length - 2.4;
    return {tilt: -22 + 62 * ease((t - spin) / 0.8), turn: -32 + 360 * ease((t - 0.2) / (spin - 0.3))};
  }
  const tilt = view === 'under' ? -22 + 62 * ease(t / 0.8) : view === 'top' ? -22 - 30 * ease(t / 0.8) : -22;
  return {tilt, turn: -32 + (view === 'around' ? 360 * ease((t - 0.3) / (length - 0.8)) : 0)};
};
