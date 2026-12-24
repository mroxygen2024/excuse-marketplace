import type { ReactNode } from 'react';
import type { CategoryKey } from '../../shared';

/* Original illustrations. Every scene is built from the same ghost, so the set stays consistent. */
const INK = '#141414';
const CREAM = '#fffdf5';
const LIME = '#c6fa43';
const LAV = '#bd96f5';
const PINK = '#f8c8e4';

export type Mood = 'happy' | 'sleepy' | 'nervous' | 'sly' | 'confused' | 'panic' | 'cheer';

function Face({ mood }: { mood: Mood }) {
  const dot = (x: number, y = 78, rx = 9, ry = 13) => (
    <g stroke="none"><ellipse cx={x} cy={y} rx={rx} ry={ry} fill={INK} /><circle cx={x + 3} cy={y - 5} r={3.4} fill="#fff" /></g>
  );
  const wide = (x: number, r = 14, dx = 0) => (
    <><circle cx={x} cy={76} r={r} fill="#fff" /><circle cx={x + dx} cy={77} r={4.5} fill={INK} stroke="none" /></>
  );
  const cheeks = <g fill={PINK} stroke="none"><ellipse cx={68} cy={101} rx={9} ry={6} /><ellipse cx={140} cy={101} rx={9} ry={6} /></g>;
  switch (mood) {
    case 'sleepy':
      return <>{cheeks}<path d="M72 80q11 10 22 0M112 80q11 10 22 0" /><ellipse cx={104} cy={108} rx={7} ry={9} fill={INK} stroke="none" /></>;
    case 'nervous':
      return <>{cheeks}{wide(84, 15, 3)}{wide(122, 15, 3)}<path d="M66 54l16-7M140 54l-16-7" /><path d="M82 112q6-9 12 0t12 0 12 0" /></>;
    case 'sly':
      return <>{cheeks}{dot(84, 82, 9, 10)}{dot(122, 82, 9, 10)}<path d="M68 60l24 10M138 58l-24 12" /><path d="M86 108q22 14 40-8" /></>;
    case 'confused':
      return <>{wide(84, 17, -2)}{dot(123, 80, 7, 9)}<path d="M110 58q12-10 24-1" /><path d="M88 114q8-10 16-2t18-4" /></>;
    case 'panic':
      return <>{wide(82, 17)}{wide(124, 17)}<path d="M64 50l18-8M142 50l-18-8" /><path d="M86 108q18-14 36 0q2 24-18 24t-18-24z" fill={INK} /><path d="M95 126q9-7 18 0" stroke={PINK} /></>;
    case 'cheer':
      return <>{cheeks}<path d="M72 82q11-16 22 0M112 82q11-16 22 0" /><path d="M84 98h40q-2 26-20 26t-20-26z" fill={INK} /><path d="M96 117q8-6 16 0" stroke={PINK} /></>;
    default:
      return <>{cheeks}{dot(84)}{dot(122)}<path d="M88 102h32q-2 20-16 20t-16-20z" fill={INK} /></>;
  }
}

/** Outlined limb: a thick ink stroke with a cream stroke on top. */
export const Limb = ({ d, w = 17 }: { d: string; w?: number }) => (
  <><path d={d} strokeWidth={w + 10} /><path d={d} stroke={CREAM} strokeWidth={w} /></>
);

export function Ghost({ mood = 'happy', behind, front }: { mood?: Mood; behind?: ReactNode; front?: ReactNode }) {
  return (
    <>
      {behind}
      <path fill={CREAM} d="M38 186C35 150 33 120 39 88C47 42 74 17 104 18C139 19 160 48 164 92C168 130 166 160 171 183C160 201 148 198 138 184C130 201 114 203 104 187C94 203 78 203 70 187C60 201 46 201 38 186Z" />
      <path d="M54 92C58 62 70 42 86 34" stroke="#fff" strokeWidth={7} />
      <path d="M154 118q3 26 3 44" stroke="#d9cfe8" strokeWidth={7} />
      <Face mood={mood} />
      {front}
    </>
  );
}

function Art({ box, children, className = '' }: { box: string; children: ReactNode; className?: string }) {
  return <svg viewBox={box} className={`art ${className}`} aria-hidden focusable="false">{children}</svg>;
}

const at = (x: number, y: number, s = 1, r = 0) => `translate(${x} ${y}) rotate(${r}) scale(${s})`;

export const Paper = ({ x, y, r = 0, s = 1, mark }: { x: number; y: number; r?: number; s?: number; mark?: string }) => (
  <g transform={at(x, y, s, r)}>
    <path d="M0 0h42l16 16v58H0z" fill="#fff" /><path d="M42 0v16h16" fill={LAV} />
    {mark ? <text x={12} y={58} className="art-text" fontSize={38} fill="#d4213d">{mark}</text> : <path d="M12 30h32M12 44h34M12 58h22" strokeWidth={4} />}
  </g>
);

export const Clock = ({ x, y, s = 1, r = 0 }: { x: number; y: number; s?: number; r?: number }) => (
  <g transform={at(x, y, s, r)}>
    <path d="M-26 30l-10 14M26 30l10 14" /><path d="M-38-22a17 17 0 0 1 24-20zM38-22a17 17 0 0 0-24-20z" fill={LAV} />
    <circle r={38} fill={LIME} /><circle r={27} fill="#fff" /><path d="M0-16V0l12 8" /><path d="M0-38v-10M-8-49H8" />
  </g>
);

const Star = ({ x, y, s = 1, fill = '#fff0a0' }: { x: number; y: number; s?: number; fill?: string }) => (
  <path transform={at(x, y, s)} d="M0-18L5-5L18 0L5 5L0 18L-5 5L-18 0L-5-5Z" fill={fill} />
);
const Bug = ({ x, y, r = 0, s = 1 }: { x: number; y: number; r?: number; s?: number }) => (
  <g transform={at(x, y, s, r)}><path d="M-22-10l10 5M-25 4h12M-20 18l9-6M22-10l-10 5M25 4H13M20 18l-9-6M-6-18l-6-9M6-18l6-9" strokeWidth={4} /><ellipse rx={14} ry={19} cy={2} fill={LIME} /><path d="M0-16v37" strokeWidth={4} /></g>
);
const bubble = (d: string, fill: string) => <path d={d} fill={fill} />;

/** One full-size layer of the hero picture. `origin` is the pivot, in percent of the picture. */
const Layer = ({ className = '', origin, children }: { className?: string; origin?: string; children: ReactNode }) => (
  <svg viewBox="0 0 640 500" className={`art ${className}`} style={{ transformOrigin: origin }} aria-hidden focusable="false">{children}</svg>
);
const Pose = ({ children }: { children: ReactNode }) => <g transform="translate(168 78) rotate(7 156 160) scale(1.78)">{children}</g>;

export function HeroArt() {
  return (
    <div className="hero-art" aria-hidden>
      <div data-depth="10"><Layer><Star x={96} y={70} s={1.5} /><Star x={590} y={300} s={1.2} fill={LIME} /><circle cx={470} cy={40} r={9} fill={PINK} /><path d="M548 420l20-12M560 440h24" /></Layer></div>
      <Layer className="speed"><path strokeWidth={8} d="M10 214h96M36 262h72M4 312h88M54 358h52" /></Layer>
      <Layer><ellipse cx={330} cy={474} rx={170} ry={14} fill={INK} opacity={0.18} stroke="none" /></Layer>
      <div data-depth="26">
        <Layer className="float" origin="17.5% 29%"><Paper x={78} y={104} r={-18} s={1.25} /></Layer>
        <Layer className="float slow" origin="10% 86%"><Paper x={34} y={388} r={14} s={1.05} /></Layer>
        <Layer className="float late" origin="34% 10%"><Paper x={196} y={12} r={12} s={0.95} mark="F" /></Layer>
      </div>
      <div data-depth="34">
        <Layer className="ring" origin="84.4% 23.2%"><Clock x={540} y={116} s={1.5} r={8} /></Layer>
        <Layer className="speed"><path d="M462 70l-16-12M456 106h-20M616 64l14-14" /></Layer>
      </div>
      <div data-depth="16">
        <div className="run">
          <Layer className="leg-back" origin="44.4% 78.8%"><Pose><Limb d="M76 180Q58 208 28 200" /><path d="M36 184q-26-4-30 14q-2 16 10 22q6-8 18-8z" fill={LIME} /></Pose></Layer>
          <Layer className="leg-front" origin="59.2% 81.2%"><Pose><Limb d="M130 180Q146 206 174 200" /><path d="M166 188q4 24-2 30h38q2-18-16-20q-6-2-8-10z" fill={LIME} /></Pose></Layer>
          <Layer>
            <Pose>
              <Ghost
                mood="panic"
                behind={
                  <>
                    <path d="M58 60C20 56 4 82 6 118C6 152 16 168 58 164Z" fill={LIME} /><path d="M54 118C30 114 18 122 18 134C18 150 30 154 54 152Z" fill={LAV} /><path d="M28 74q8-8 20-8" stroke="#fff" />
                    <Limb d="M154 116Q190 126 200 92" />
                  </>
                }
                front={
                  <>
                    <path d="M46 86Q72 114 52 160" strokeWidth={19} /><path d="M46 86Q72 114 52 160" stroke={LIME} strokeWidth={9} />
                    <path d="M150 52q10-2 12 10q0 9-8 9t-8-9q0-6 4-10z" fill="#cde8ff" strokeWidth={4} />
                    <Limb d="M106 146Q134 172 160 148" />
                  </>
                }
              />
            </Pose>
          </Layer>
        </div>
      </div>
    </div>
  );
}

const G = ({ x, y, s = 0.86, r = 0, children }: { x: number; y: number; s?: number; r?: number; children: ReactNode }) => <g transform={at(x, y, s, r)}>{children}</g>;

const SCENES: Record<CategoryKey, ReactNode> = {
  LATE_TO_CLASS: (
    <>
      <path d="M36 184q-8-60 40-62h176q42 2 36 62z" fill={LAV} />
      <G x={74} y={12} s={0.88} r={-5}><Ghost mood="sleepy" front={<path d="M40 60Q60 6 108 6q50 2 64 46q8 10-2 20Q104 40 40 60z" fill={LIME} />} /></G>
      <path d="M26 190q0-46 40-42q90 14 186-2q42 0 42 44z" fill="#fff" /><path d="M96 158l-6 28M160 162v26M222 158l8 28" />
      <g className="nudge"><Clock x={266} y={78} s={0.95} r={10} /></g><path d="M36 44h22l-22 24h22M68 18h15l-15 17h15" />
    </>
  ),
  ASSIGNMENTS: (
    <>
      <ellipse cx={160} cy={172} rx={128} ry={24} fill={INK} /><ellipse cx={160} cy={168} rx={106} ry={16} fill={LIME} />
      <G x={72} y={2} s={0.86}><Ghost mood="panic" behind={<><Limb d="M46 120Q10 110 4 72" /><Limb d="M160 120Q196 110 202 72" /></>} /></G>
      <path d="M54 168a106 16 0 0 0 212 0v26H54z" fill="#dcc6ff" stroke="none" /><path d="M54 168a106 16 0 0 0 212 0" /><path d="M32 172a128 24 0 0 0 256 0" />
      <g className="nudge"><Paper x={24} y={12} r={-14} s={0.86} /><Paper x={248} y={8} r={12} s={0.86} /></g><Star x={24} y={122} s={0.8} /><Star x={298} y={118} s={0.8} />
    </>
  ),
  EXAMS: (
    <>
      <G x={62} y={0} s={0.86}><Ghost mood="nervous" behind={<Limb d="M46 122Q16 134 14 160" />} front={<><path d="M154 40q12 16 4 24q-8 6-13-2q-3-9 9-22z" fill="#cde8ff" /><path d="M34 52q-10 14-3 20q8 4 11-4q1-7-8-16z" fill="#cde8ff" /></>} /></G>
      <path d="M20 152h280v42H20z" fill={LAV} />
      <g className="nudge"><Paper x={208} y={58} r={9} s={1.25} mark="F" /></g><path d="M64 146l44-14 6 14z" fill="#ffd23f" /><path d="M46 20q0-14 14-14t14 13q0 8-14 14v8M60 54v1M276 26q0-10 10-10t10 9q0 7-10 11v6M286 54v1" />
    </>
  ),
  GROUP_WORK: (
    <>
      <path d="M104 6h104q14 0 14 14v172H90V20q0-14 14-14z" fill={INK} /><path d="M102 26h108v166H102z" fill="#fff" /><path d="M140 15h32" stroke="#fff" />
      {bubble('M112 40h60v22h-48l-12 10z', LAV)}{bubble('M200 78h-60v22h48l12 10z', LIME)}{bubble('M112 116h70v22h-58l-12 10z', PINK)}
      <path d="M124 51h34M152 89h34M124 127h44" strokeWidth={4} />
      <g className="nudge"><circle cx={218} cy={26} r={27} fill="#ff5a5f" /><text x={218} y={34} textAnchor="middle" className="art-text" fontSize={23} fill="#fff" stroke="none">247</text></g>
      <G x={2} y={76} s={0.62} r={-6}><Ghost mood="sly" /></G><G x={214} y={78} s={0.6} r={7}><Ghost mood="confused" /></G>
    </>
  ),
  CODING: (
    <>
      <path d="M128 18h172v128H128z" fill={INK} /><path d="M128 18h172v24H128z" fill={LAV} /><circle cx={144} cy={30} r={4} fill="#fff" stroke="none" /><circle cx={158} cy={30} r={4} fill={LIME} stroke="none" />
      <path d="M190 62l12 10-12 10M212 84h22" stroke={LIME} /><path d="M190 102h84M190 122h52" stroke="#ff7a80" />
      <path d="M96 176h216l-14-30H128" fill="#fff" /><G x={2} y={12} s={0.88} r={-4}><Ghost mood="panic" behind={<Limb d="M154 126Q188 134 196 160" />} /></G>
      <g className="nudge"><Bug x={276} y={26} r={24} s={0.95} /><Bug x={250} y={150} r={-30} s={0.85} /></g><Bug x={24} y={30} r={-18} s={0.7} />
    </>
  ),
  MEETINGS: (
    <>
      <path d="M22 16h232v150H22z" fill={INK} rx={8} /><path d="M34 28h100v58H34z" fill={LAV} /><path d="M142 28h100v58H142z" fill="#fff0a0" /><path d="M34 94h100v60H34z" fill="#d6f8d7" />
      <G x={54} y={30} s={0.29}><Ghost mood="sleepy" /></G><G x={162} y={30} s={0.29}><Ghost mood="happy" /></G><G x={54} y={97} s={0.29}><Ghost mood="confused" /></G>
      <path d="M142 94h100v60H142z" fill="#fff" /><path d="M156 108l72 34M228 108l-72 34" stroke="#d9cfe8" />
      <G x={168} y={36} s={0.8} r={14}><Ghost mood="sly" behind={<><Limb d="M80 180Q60 206 34 198" /><Limb d="M132 180Q150 206 176 192" /></>} /></G>
      <path d="M150 178h-34M144 192h-52" /><g className="nudge"><rect x={44} y={150} width={64} height={30} rx={15} fill="#ff5a5f" /><path d="M64 165h24" stroke="#fff" /></g>
    </>
  ),
  GENERAL: (
    <>
      <G x={68} y={4} s={0.9}><Ghost mood="confused" behind={<><Limb d="M46 128Q8 134 2 96" /><Limb d="M160 128Q198 134 204 96" /></>} /></G>
      <g className="nudge"><path d="M34 40q0-20 20-20t20 18q0 11-20 19v10M54 84v1M254 42q0-16 16-16t16 15q0 9-16 15v8M270 80v1" strokeWidth={8} /></g><Star x={36} y={150} s={0.9} fill={LIME} /><Star x={290} y={150} s={0.9} fill={LAV} />
    </>
  ),
};
export const CategoryArt = ({ category }: { category: CategoryKey }) => <Art box="0 0 320 200" className="ticket-art">{SCENES[category]}</Art>;

export const Logo = () => <Art box="20 6 166 206" className="logo"><Ghost mood="sly" /></Art>;

export type StateName = 'empty' | 'saved' | 'search' | 'error' | 'success' | 'sly';
const STATES: Record<StateName, ReactNode> = {
  empty: SCENES.GENERAL,
  saved: (
    <><G x={66} y={0} s={0.86}><Ghost mood="confused" /></G><path d="M70 122h180v22a13 13 0 0 0 0 26v20H70v-20a13 13 0 0 0 0-26z" fill={LIME} /><path d="M200 126v60" strokeDasharray="7 11" /><path d="M96 146h70M96 166h44" /></>
  ),
  search: (
    <>
      <G x={56} y={6} s={0.88}><Ghost mood="sly" behind={<Limb d="M156 128Q186 140 206 122" />} front={<><path d="M30 60Q104 28 180 58q12 8 2 14Q104 48 28 74q-10-6 2-14z" fill="#d9a86c" /><path d="M58 48Q60 0 104 0t48 46Q104 34 58 48z" fill="#d9a86c" /></>} /></G>
      <g className="nudge"><path d="M246 128l30 42" strokeWidth={16} /><path d="M246 128l30 42" stroke={LAV} strokeWidth={6} /><circle cx={230} cy={100} r={34} fill="#cde8ff" /><path d="M212 94q4-14 18-15" stroke="#fff" /></g>
    </>
  ),
  error: (
    <>
      <G x={66} y={0} s={0.88}><Ghost mood="panic" /></G>
      {[INK, LIME].map((c, i) => <path key={c} d="M6 180Q60 190 78 150T240 128Q276 118 238 104T92 116Q56 140 120 160T262 168Q290 160 288 130" stroke={c} strokeWidth={i ? 6 : 16} />)}
      <path d="M274 98h28v32h-28zM281 98V82M295 98V82" fill={LAV} /><path d="M232 40l-14 22h18l-12 22" stroke="#ff5a5f" />
    </>
  ),
  success: (
    <>
      <G x={68} y={10} s={0.86}><Ghost mood="cheer" behind={<><Limb d="M46 120Q8 96 16 52" /><Limb d="M160 120Q198 96 190 52" /></>} /></G>
      <path d="M126 24L156-6l22 34z" transform="translate(4 8)" fill={LIME} /><Star x={44} y={34} s={1.2} /><Star x={282} y={36} s={1.2} fill={LAV} /><Star x={36} y={130} s={0.8} fill={PINK} /><Star x={288} y={134} s={0.8} fill={LIME} />
    </>
  ),
  sly: <G x={64} y={4} s={0.9}><Ghost mood="sly" behind={<Limb d="M156 130Q188 136 178 104" />} /></G>,
};
export const StateArt = ({ name, className = '' }: { name: StateName; className?: string }) => <Art box="0 -8 320 212" className={className}>{STATES[name]}</Art>;

export const Trophy = () => (
  <Art box="0 -30 300 290" className="trophy">
    <path d="M78 66H40q-6 62 56 66M222 66h38q6 62-56 66" strokeWidth={22} /><path d="M78 66H40q-6 62 56 66M222 66h38q6 62-56 66" stroke="#ffd23f" strokeWidth={11} />
    <path d="M130 170h40v36h-40z" fill="#ffd23f" /><path d="M92 206h116l10 42H82z" fill={LAV} />
    <G x={62} y={-32} s={0.85}><Ghost mood="cheer" /></G>
    <path d="M70 84h160q2 90-80 92T70 84z" fill="#ffd23f" /><path d="M92 102q4 36 26 50" stroke="#fff" strokeWidth={8} />
    <path d="M150 100l8 17 19 2-14 13 4 19-17-10-17 10 4-19-14-13 19-2z" fill={LIME} />
    <Star x={26} y={26} s={1.1} fill={LIME} /><Star x={274} y={28} s={1.1} fill={PINK} />
  </Art>
);
