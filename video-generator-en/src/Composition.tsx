import {Audio} from '@remotion/media';
import {AbsoluteFill, Composition, Sequence, Still, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import basics from './generated/cube-basics.json';
import full from './generated/cube-full.json';
import clip from './generated/linkedin-clip.json';
import solve from './generated/solve.json';
import {applyMove, applyMoves, isMoving, makeCube, palette, parseMove, type Cubie} from './cube';
import {camera, isMarked, isOutput} from './outputs';

type Piece = 'center' | 'edge' | 'corner';
type Cue = {at: number; each: number; moves: string[]; caption?: string; focus?: Piece; letter?: string; step?: number; reset?: boolean; headline?: string; url?: boolean; goal?: string; done?: boolean; view?: string; daisy?: boolean; lead?: number; alg?: string; tip?: string; light?: number; start?: string[]; marks?: string[]; line?: string; card?: {head: string; lines: string[]}};
type Scene = {id: string; type: string; from: number; duration: number; step?: number; start?: string; setup?: string[]; show?: string[]; checklist?: string[]; cues: Cue[]};
type Lesson = {id: string; title: string; subtitle?: string; width: number; height: number; track: string; duration: number; scenes: Scene[]};

const URL_TEXT = 'rintoach.github.io/cube-tutorial';
// The website's own stage titles (STAGES in cube-engine.js).
const STEPS = ['White Cross', 'White Corners', 'Second Layer Edges', 'Yellow Cross', 'Match Top Edges', 'Position Top Corners', 'Orient Top Corners'];
const slots = {front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0]} as const;
const arrows: Record<string, {place: string; turn: string}> = {
  R: {place: 'right', turn: '0deg'}, "R'": {place: 'right', turn: '180deg'}, L: {place: 'left', turn: '180deg'}, "L'": {place: 'left', turn: '0deg'},
  U: {place: 'top', turn: '-90deg'}, "U'": {place: 'top', turn: '90deg'}, D: {place: 'bottom', turn: '90deg'}, "D'": {place: 'bottom', turn: '-90deg'}, F: {place: 'front', turn: '1'}, "F'": {place: 'front', turn: '-1'},
};

// ---- the cube at a moment in time ----
const afterStep = (n: number) => applyMoves(makeCube(), [...solve.scramble, ...solve.stages.slice(0, n).flat()]);
const opening = (scene: Scene) => applyMoves(scene.start === 'scrambled' ? afterStep(0) : makeCube(), scene.setup ?? []);
const cubeAt = (scene: Scene, seconds: number) => {
  let cubies = opening(scene); let turning: {move: string; progress: number} | null = null; let done = 0;
  for (const cue of scene.cues) {
    if (seconds < cue.at) break;
    if (cue.reset) { cubies = opening(scene); done = 0; }
    if (cue.start) cubies = applyMoves(makeCube(), cue.start);
    if (scene.type === 'roadmap' && cue.step) cubies = afterStep(cue.step);
    for (let i = 0; i < cue.moves.length; i++) {
      const progress = (seconds - cue.at - (cue.lead ?? 0) - i * cue.each) / (cue.each * 0.9);
      if (progress <= 0) break;
      if (progress < 1) { turning = {move: cue.moves[i], progress}; break; }
      cubies = applyMove(cubies, cue.moves[i]); done++;
    }
  }
  return {cubies, turning, done};
};
// Latest value of a cue field that stays on screen until it is changed.
const latest = <K extends keyof Cue>(scene: Scene, seconds: number, key: K): Cue[K] | undefined =>
  scene.cues.filter((c) => c.at <= seconds + 0.001 && c[key] !== undefined).at(-1)?.[key];
const current = (scene: Scene, seconds: number) => scene.cues.filter((c) => c.at <= seconds + 0.001).at(-1);

const CubieView = ({cubie, step, done, daisy, marks = []}: {cubie: Cubie; step?: number; done?: boolean; daisy?: boolean; marks?: string[]}) => {
  const piece = ['center', 'edge', 'corner'][cubie.stickers.length - 1];
  return <div className={`website-cubie ${piece}`} style={{'--x': cubie.pos[0], '--y': -cubie.pos[1], '--z': cubie.pos[2]} as React.CSSProperties}>
    {Object.entries(slots).map(([slot, n]) => {
      const sticker = cubie.stickers.find((s) => s.normal[0] === n[0] && s.normal[1] === n[1] && s.normal[2] === n[2]);
      return sticker ? <i className={`website-sticker ${slot} ${(done ? isOutput(cubie, sticker.color, daisy ? 0 : step) : isMarked(cubie, sticker, marks)) ? 'output' : done || marks.length ? 'rest' : ''}`} style={{backgroundColor: palette[sticker.color]}} key={slot} /> : null;
    })}
  </div>;
};
const Cube = ({scene, focus}: {scene: Scene; focus?: Piece}) => {
  const frame = useCurrentFrame(); const {fps} = useVideoConfig();
  const seconds = frame / fps; const {cubies, turning} = cubeAt(scene, seconds);
  const guided = scene.type === 'clip' || scene.type === 'lesson'; const now = guided ? current(scene, seconds) : undefined; const step = now?.step ?? scene.step;
  // Fade on the outer box: opacity on the 3D scene itself would flatten the cube.
  // Fade through the skipped moves, and tip the cube to show the white side.
  const near = scene.cues.filter((c) => c.start && c.at > 1).map((c) => seconds - c.at).find((d) => d > -0.3 && d < 0.35);
  const opacity = near === undefined ? 1 : interpolate(near, [-0.3, -0.02, 0.02, 0.35], [1, 0, 0, 1]);
  const next = now && scene.cues[scene.cues.indexOf(now) + 1];
  const before = now && !now.start ? scene.cues[scene.cues.indexOf(now) - 1]?.view : undefined;
  const view = camera(now?.view, before, now ? seconds - now.at : 0, now ? (next?.at ?? scene.duration) - now.at : 1);
  const move = turning && parseMove(turning.move);
  const eased = turning ? interpolate(turning.progress, [0, 1], [0, 1], {easing: (x) => x * x * (3 - 2 * x)}) : 0;
  const degrees = move ? (move.axis === 'y' ? move.angle : -move.angle) * eased : 0;
  const arrow = ['move', 'lesson'].includes(scene.type) && turning && !(scene.type === 'lesson' && !scene.step) ? arrows[turning.move] : null;
  return <div className={`cube-stage type-${scene.type} ${focus ? `focus-${focus}` : ''}`} style={{opacity}}>
    <div className="website-cube-scene" style={guided ? {transform: `scale(${scene.type === 'clip' ? 2.7 : 2.6}) rotateX(${view.tilt}deg) rotateY(${view.turn}deg)`} : undefined}><div className="website-cubie-layer">
      {cubies.filter((c) => !turning || !isMoving(c, turning.move)).map((c, i) => <CubieView key={`s${i}`} cubie={c} step={step} done={now?.done} daisy={now?.daisy} marks={now?.marks} />)}
      {turning && move && <div className={`website-turn-group ${move.layer === null ? 'whole' : ''}`} style={{transform: `rotate${move.axis.toUpperCase()}(${degrees}deg)`}}>
        {cubies.filter((c) => isMoving(c, turning.move)).map((c, i) => <CubieView key={`m${i}`} cubie={c} step={step} done={now?.done} daisy={now?.daisy} marks={now?.marks} />)}
      </div>}
    </div></div>
    {arrow && turning && <div className={`move-cue ${arrow.place}`}>{arrow.place === 'front' ? <svg viewBox="0 0 100 100" style={{scale: `${arrow.turn} 1`}}><path className="round" d="M22 72 A36 36 0 1 1 78 72" /><path d="M94 58 L80 92 L58 64 Z" /></svg> : <svg viewBox="0 0 100 100" style={{rotate: arrow.turn}}><path d="M50 8 L88 50 H64 V92 H36 V50 H12 Z" /></svg>}</div>}
  </div>;
};

// The step's pattern, with the letter being turned lit up; or a plain tip.
const How = ({cue, seconds}: {cue: Cue; seconds: number}) => {
  if (cue.tip) return <div className="clip-how"><em>TIP</em><span className="how-tip">{cue.tip}</span></div>;
  const list = (cue.alg ?? '').split(' '); const at = seconds - cue.at - (cue.lead ?? 0); const index = at < 0 ? -1 : Math.floor(at / cue.each);
  let next = 0; let active = -1;
  cue.moves.slice(0, index + 1).forEach((move) => { if (move === list[next]) { active = next; next = (next + 1) % list.length; } else { active = -1; next = 0; } });
  if (index >= cue.moves.length) active = -1;
  if (cue.light !== undefined) active = cue.light;
  return <div className="clip-how"><em>MOVES</em>{list.map((m, i) => <b className={i === active ? 'now' : ''} key={i}>{m}</b>)}</div>;
};
const Legend = ({active}: {active?: string}) => <div className="legend">{[['R', 'Right', 'red'], ['L', 'Left', 'orange'], ['U', 'Up (top)', 'yellow'], ['D', 'Down (bottom)', 'white'], ['F', 'Front', 'blue'], ['B', 'Back', 'green']].map(([letter, name, color]) =>
  <div className={`legend-item ${active === letter ? 'on' : ''}`} key={letter}><i style={{background: palette[color]}} /><b>{letter}</b><span>{name}</span></div>)}</div>;
const Roadmap = ({step = 0}: {step?: number}) => <div className="stage-map">{STEPS.map((label, i) => <div className={`stage-map-item ${i + 1 === step ? 'on' : i + 1 < step ? 'past' : ''}`} key={label}><b>{i + 1 < step ? '✓' : i + 1}</b><span>{label}</span></div>)}</div>;
const Moves = ({scene, seconds}: {scene: Scene; seconds: number}) => {
  const {done, turning} = cubeAt(scene, seconds); const list = scene.show ?? [];
  const quarters = list.flatMap((m, i) => m.includes('2') ? [i, i] : [i]);
  const active = turning ? quarters[done % quarters.length] : -1; const past = turning ? active : done ? list.length : 0;
  return <div className="notation">{list.map((m, i) => <span className={i === active ? 'now' : i < past ? 'done' : ''} key={i}>{m}</span>)}</div>;
};

// Every pattern on one page, for pausing the video.
const RECAP = [['White Cross', 'Daisy, match the side center, turn down', ''], ['White Corners', "R U R' U'", '1, 3 or 5 times'], ['Second Layer Edges', "U R U' R' U' F' U F", 'edge goes right'], ['', "U' L' U L U F U' F'", 'edge goes left'], ['Yellow Cross', "F R U R' U' F'", 'line 1x · L 2x · dot 1x, then L'], ['Match Top Edges', "R U R' U R U2 R' U", 'match at the back and right'], ['Position Top Corners', "R U' L' U R' U' L U", 'correct corner at the front left'], ['Orient Top Corners', "R U R' U'", 'upside down, 2 or 4 times']];
const Recap = () => <div className="recap">{RECAP.map(([name, alg, note], i) => <div className="recap-row" key={i}><b>{name ? i < 3 ? i + 1 : i : ''}</b><strong>{name}</strong><span className={i ? 'alg' : ''}>{i ? alg.split(' ').map((m, k) => <i key={k}>{m}</i>) : alg}</span><em>{note}</em></div>)}</div>;
const LessonView = ({scene, seconds}: {scene: Scene; seconds: number}) => {
  const now = current(scene, seconds); const step = now?.step ?? scene.step; const card = latest(scene, seconds, 'card');
  const cardAt = scene.cues.filter((c) => c.card && c.at <= seconds + 0.001).at(-1)?.at ?? 0;
  return <>
    <div className="lesson-top">{step ? <><b className={now?.done ? 'ok' : ''}>{now?.done ? '✓' : step}</b><h1>{step === 7 && now?.done ? 'Solved!' : STEPS[step - 1]}</h1></> : <h1>One full solve</h1>}<div className="clip-dots">{STEPS.map((s, i) => <i className={step && i + 1 < step ? 'past' : i + 1 === step ? 'on' : ''} key={s} />)}</div></div>
    <Cube scene={scene} />
    {card && <div className={`card ${card.lines[0].startsWith('✓') ? 'check-card' : ''}`} style={{opacity: interpolate(seconds - cardAt, [0, 0.35], [0, 1], {extrapolateRight: 'clamp'})}}><em>{card.head}</em>{card.lines.map((l) => <p key={l}>{l}</p>)}</div>}
    <div className="lesson-bottom">{now?.line && <p>{now.line}</p>}{now?.alg && <How cue={now} seconds={seconds} />}</div>
  </>;
};
const SceneView = ({lesson, scene}: {lesson: Lesson; scene: Scene}) => {
  const frame = useCurrentFrame(); const {fps} = useVideoConfig(); const seconds = frame / fps;
  const opacity = scene.type === 'title' ? 1 : interpolate(frame, [0, 10], [0, 1], {extrapolateRight: 'clamp'});
  const caption = latest(scene, seconds, 'caption'); const now = current(scene, seconds);
  if (scene.type === 'clip') {
    const step = now?.step; const headline = now?.step ? null : latest(scene, seconds, 'headline'); const url = latest(scene, seconds, 'url'); const goal = latest(scene, seconds, 'goal');
    return <AbsoluteFill className="clip">
      <div className="clip-top">{step ? <><b className={now?.done && !now.daisy ? 'ok' : ''}>{now?.done && !now.daisy ? '✓' : step}</b><h1>{step === 7 && now?.done ? 'Solved!' : STEPS[step - 1]}</h1></> : <h1>{headline ?? scene.cues[0].headline}</h1>}</div>
      <Cube scene={scene} />
      <div className="clip-bottom">{url ? <><p className="clip-offer">Free tutorial</p><p className="clip-detail">Every move in detail, slowly, one at a time</p><span className="clip-url">{URL_TEXT}</span></> : <><p className={`clip-goal ${now?.done ? 'ok' : ''}`}>{goal}</p>{now && (now.alg || now.tip) ? <How cue={now} seconds={seconds} /> : <div className="clip-how" />}<div className="clip-dots">{STEPS.map((s, i) => <i className={headline === 'Solved!' || (step && i + 1 < step) ? 'past' : i + 1 === step || (!step && seconds > 2.2 + i * 0.35) ? 'on' : ''} key={s} />)}</div><small>{step ? 'Too quick? The free tutorial shows every move slowly.' : '\u00a0'}</small></>}</div>
    </AbsoluteFill>;
  }
  if (scene.type === 'lesson') return <AbsoluteFill className="lesson" style={{opacity}}><LessonView scene={scene} seconds={seconds} /></AbsoluteFill>;
  if (scene.type === 'recap') return <AbsoluteFill className="lesson" style={{opacity}}><div className="lesson-top"><h1>All patterns on one page</h1></div><Recap /></AbsoluteFill>;
  if (scene.type === 'finish') return <AbsoluteFill className="lesson finish" style={{opacity}}><div><h1>Your turn!</h1><p>Practice every move in 3D, free</p><span className="clip-url">{URL_TEXT}</span></div><Cube scene={scene} /></AbsoluteFill>;
  return <AbsoluteFill className="scene" style={{opacity}}>
    <div className="topline"><span className="eyebrow">CUBE CONSOLE{lesson.id === 'cube-basics' ? ' / BASICS' : ''}</span><span>{URL_TEXT}</span></div>
    {scene.type === 'title' && <div className="title-layout"><Cube scene={scene} /><div><h1>{lesson.title}</h1><p>{lesson.subtitle}</p><div className="title-rule" /></div></div>}
    {scene.type === 'end' && <div className="end"><div><span className="eyebrow">NEXT</span><h1>Step 1<br />White Cross</h1><p>{URL_TEXT}</p>{scene.checklist?.map((x) => <div className="check" key={x}>✓ {x}</div>)}</div><Cube scene={scene} /></div>}
    {!['title', 'end'].includes(scene.type) && <Cube scene={scene} focus={now?.focus} />}
    {scene.type === 'hold' && <div className="orientation"><strong>YELLOW</strong><span>center on top</span><strong className="white">WHITE</strong><span>on the bottom</span></div>}
    {scene.type === 'faces' && <Legend active={now?.letter} />}
    {scene.type === 'roadmap' && <Roadmap step={latest(scene, seconds, 'step')} />}
    {scene.type === 'move' && <Moves scene={scene} seconds={seconds} />}
    {caption && <div className="caption"><span>{caption}</span></div>}
  </AbsoluteFill>;
};

const Film = ({lesson}: {lesson: Lesson}) => {
  const {fps} = useVideoConfig();
  return <AbsoluteFill className="video">
    <Audio src={staticFile(lesson.track)} />
    {lesson.scenes.map((scene) => <Sequence from={Math.round(scene.from * fps)} durationInFrames={Math.round((scene.from + scene.duration) * fps) - Math.round(scene.from * fps)} key={scene.id}><SceneView lesson={lesson} scene={scene} /></Sequence>)}
  </AbsoluteFill>;
};
const Basics: React.FC = () => <Film lesson={basics as unknown as Lesson} />;
const still = (start: string): Scene => ({id: start, type: 'thumb', from: 0, duration: 1, start, cues: []});
const Thumbnail: React.FC = () => <AbsoluteFill className="video thumb"><div className="thumb-text"><h1>Solve your<br />first cube</h1><b>7 easy steps</b></div><div className="thumb-mixed"><Cube scene={still('scrambled')} /></div><div className="thumb-solved"><Cube scene={still('solved')} /></div></AbsoluteFill>;
const Full: React.FC = () => <Film lesson={full as unknown as Lesson} />;
const Clip: React.FC = () => <Film lesson={clip as unknown as Lesson} />;
export const MyComposition = () => <>
  <Composition id="cube-basics" component={Basics} durationInFrames={Math.ceil(basics.duration * 30)} fps={30} width={basics.width} height={basics.height} />
  <Still id="thumbnail" component={Thumbnail} width={1280} height={720} />
  <Composition id="cube-full" component={Full} durationInFrames={Math.ceil(full.duration * 30)} fps={30} width={full.width} height={full.height} />
  <Composition id="linkedin-clip" component={Clip} durationInFrames={Math.ceil(clip.duration * 30)} fps={30} width={clip.width} height={clip.height} />
</>;
