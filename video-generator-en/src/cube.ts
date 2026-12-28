export type Vec = [number, number, number];
export type Sticker = {normal: Vec; color: string};
export type Cubie = {pos: Vec; stickers: Sticker[]};
type Axis = 'x' | 'y' | 'z';

export const palette: Record<string, string> = {white: '#f4f7fb', yellow: '#ffd83d', green: '#25a873', blue: '#3894e8', red: '#ed5353', orange: '#f28d45'};
const axis: Record<string, Axis> = {R: 'x', L: 'x', U: 'y', D: 'y', F: 'z', B: 'z', x: 'x', y: 'y'};
const angle: Record<string, number> = {R: -90, L: 90, U: -90, D: 90, F: -90, B: 90, x: -90, y: -90};
const layer: Record<string, number> = {R: 1, L: -1, U: 1, D: -1, F: 1, B: -1};

export const rotate = (v: Vec, a: Axis, deg: number): Vec => {
  const r = (deg * Math.PI) / 180; const c = Math.cos(r); const s = Math.sin(r); const [x, y, z] = v;
  if (a === 'x') return [x, y * c - z * s, y * s + z * c];
  if (a === 'y') return [x * c + z * s, y, -x * s + z * c];
  return [x * c - y * s, x * s + y * c, z];
};
const rounded = (v: Vec): Vec => v.map(Math.round) as Vec;

// Lower-case x and y turn the whole cube (layer is null, so every piece moves).
export const parseMove = (move: string) => ({
  axis: axis[move[0]], layer: layer[move[0]] ?? null,
  angle: move.includes('2') ? 2 * angle[move[0]] : move.includes("'") ? -angle[move[0]] : angle[move[0]],
});
export const isMoving = (cubie: Cubie, move: string) => {
  const p = parseMove(move);
  return p.layer === null || cubie.pos['xyz'.indexOf(p.axis)] === p.layer;
};
export const makeCube = (): Cubie[] => {
  const out: Cubie[] = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    if (x === 0 && y === 0 && z === 0) continue;
    const stickers: Sticker[] = [];
    if (x) stickers.push({normal: [x, 0, 0], color: x === 1 ? 'red' : 'orange'});
    if (y) stickers.push({normal: [0, y, 0], color: y === 1 ? 'yellow' : 'white'});
    if (z) stickers.push({normal: [0, 0, z], color: z === 1 ? 'blue' : 'green'});
    out.push({pos: [x, y, z], stickers});
  }
  return out;
};
export const applyMove = (cubies: Cubie[], move: string): Cubie[] => {
  const p = parseMove(move);
  return cubies.map((cubie) => !isMoving(cubie, move) ? cubie : {pos: rounded(rotate(cubie.pos, p.axis, p.angle)), stickers: cubie.stickers.map((s) => ({...s, normal: rounded(rotate(s.normal, p.axis, p.angle))}))});
};
export const applyMoves = (cubies: Cubie[], moves: string[]) => moves.reduce(applyMove, cubies);
