import { drawGlobe } from '../../render/globe'
import { C } from '../../render/palette'
import { generateClimate, generateSurface, type Climate, type Surface } from '../../surface'
import type { PlanetClass, PlanetSpec } from '../../systems/types'
import { chance, type SceneBrush } from './brush'
import type { SceneSubject } from './look'

type Scene = (b: SceneBrush, s: SceneSubject) => void

const TAU = 2 * Math.PI
const LIT_FROM = { x: -0.75, y: -0.65 }
const TILT = 0.3
const MILD_K = 288
const DRY: ReadonlySet<PlanetClass> = new Set<PlanetClass>(['barren', 'lava', 'desert'])
const ICY: ReadonlySet<PlanetClass> = new Set<PlanetClass>(['frozen', 'icy-ocean'])
const RUBBLE = [C.rock, C.rockyDust, C.darkRock, C.sand] as const
const DEBRIS = [C.lavaBright, C.lava] as const

/* The kind and warmth a scene shows its world with: the subject's own, or the one the scene is about. */
const SHOWN: Readonly<Partial<Record<SceneSubject['scene'], { cls: PlanetClass; tempK: number }>>> = {
  rocky: { cls: 'barren', tempK: 260 },
  lifeEnds: { cls: 'barren', tempK: 250 },
  gone: { cls: 'lava', tempK: 1200 },
  rogue: { cls: 'frozen', tempK: 90 },
}

function groundOf(s: SceneSubject): { surface: Surface; climate(): Climate } {
  const shown = SHOWN[s.scene]
  const cls = shown?.cls ?? s.cls ?? 'temperate'
  const wet = (shown === undefined ? s.wet : undefined) ?? !DRY.has(cls)
  const spec: PlanetSpec = { name: '', index: 1, x: 1, e: 0, omega: 0, m0: 0, period: 60, composition: ICY.has(cls) ? 'icy' : 'rocky', massEarth: 1, radiusEarth: 1, wet, moons: [] }
  const surface = generateSurface(spec, cls, s.seed)
  return { surface, climate: () => generateClimate(surface, spec, shown?.tempK ?? s.tempK ?? MILD_K, 0, TILT) }
}

function globe(b: SceneBrush, s: SceneSubject, cx: number, cy: number, r: number): void {
  const { surface, climate } = groundOf(s)
  drawGlobe(b.fb, b.fb.emissive, cx + 0.5, cy + 0.5, r, surface, { rotation: chance(s.seed, 3) * TAU, lightDir: LIT_FROM, clouds: true, axialTilt: TILT, rings: false, towns: false }, climate())
}

const world: Scene = (b, s) => {
  b.sky(s.seed)
  globe(b, s, 10, 10, 7)
  b.ring(10, 10, 9.4, C.grass, 0.65)
}

const leftZone: Scene = (b, s) => {
  b.sky(s.seed)
  globe(b, s, 10, 10, 7)
  b.ring(10, 10, 9.4, C.ember, 0.65, 1, 0.5, TAU * 0.62)
}

const lifeEnds: Scene = (b, s) => {
  b.sky(s.seed)
  globe(b, s, 10, 10, 7)
  b.ring(10, 10, 9.4, C.steel, 0.4)
}

const rocky: Scene = (b, s) => {
  const belt = (side: number): void => {
    for (let k = 0; k < 80; k++) {
      const a = chance(s.seed, k) * Math.PI
      const r = 8 + chance(s.seed, k + 100) * 2.6
      b.dot(10 + r * Math.cos(a), 10.5 + side * r * 0.33 * Math.sin(a), RUBBLE[k % RUBBLE.length])
    }
  }
  b.sky(s.seed)
  belt(-1)
  globe(b, s, 10, 10, 5.8)
  belt(1)
}

const gone: Scene = (b, s) => {
  b.sky(s.seed, 0)
  b.star(0.5, 11.5, 11, 4600, 3)
  globe(b, s, 15, 6.5, 4.3)
  for (let k = 0; k < 9; k++) {
    b.dot(16 + chance(s.seed, k) * 4, 9 + chance(s.seed, k + 20) * 7, DEBRIS[k % 2])
  }
}

const rogue: Scene = (b, s) => {
  b.sky(s.seed, 14)
  b.star(2, 2, 1.1, 6000, 1.5)
  globe(b, s, 11, 12, 6)
}

const impact: Scene = (b, s) => {
  b.sky(s.seed)
  globe(b, s, 7.5, 14.5, 9)
  b.line(18, 0, 12, 7, C.white, 0.5)
  b.line(19, 0, 12, 8, C.ice)
  b.line(20, 1, 13, 8, C.cyan, 0.7)
  b.burst(11, 8.5, 4.6, [C.white, C.starPale, C.starYellow, C.starOrange], 0.3)
}

const LIVING = [C.oceanDeep, C.oceanMid, C.oceanShallow, C.ice] as const
const GREEN = [C.forest, C.jungle, C.grass, C.sulfur] as const
const DEAD = [C.navy, C.slate, C.steel, C.haze] as const
const SIX = [[4, 4], [10, 4], [16, 4], [4, 12], [10, 12], [16, 12]] as const

/* Six small worlds, the last `left` of them still alive. */
function tally(b: SceneBrush, seed: number, left: number): void {
  b.sky(seed, 6)
  SIX.forEach(([x, y], k) => {
    const alive = k >= SIX.length - left
    b.ball(x, y + 2, 2.7, alive ? (k % 2 === 0 ? LIVING : GREEN) : DEAD, -0.6, -0.6, 0.2)
  })
}

const halfWorlds: Scene = (b, s) => tally(b, s.seed, 3)
const lastWorld: Scene = (b, s) => tally(b, s.seed, 0)

export const WORLD_SCENES = { world, leftZone, lifeEnds, rocky, gone, rogue, impact, halfWorlds, lastWorld } as const

const WITH_GLOBE: ReadonlySet<SceneSubject['scene']> = new Set<SceneSubject['scene']>(['world', 'leftZone', 'lifeEnds', 'rocky', 'gone', 'rogue', 'impact'])

/* A world's ground and climate are the dear part of its scene and are kept by the surface code: made one a turn ahead of the painting. */
export function groundSteps(s: SceneSubject): (() => void)[] {
  return WITH_GLOBE.has(s.scene) ? [() => void groundOf(s), () => void groundOf(s).climate()] : []
}
