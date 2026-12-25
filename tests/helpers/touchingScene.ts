import { PairCard } from '../../src/app/pairCard'
import type { CloseFrame } from '../../src/render/closeup'
import { SelfRigs } from '../../src/render/closeSelfRigs'
import type { SelfScene, SelfSuns } from '../../src/render/closeSelfTypes'
import { drawPairSuns, sunOffsetInto, sunsOnScreen } from '../../src/render/closeSuns'
import { Framebuffer } from '../../src/render/framebuffer'
import { C } from '../../src/render/palette'
import type { PairPicture } from '../../src/render/pairDraw'
import { newPairMotion, pairDrawnInto, stepPairMotion, type PairMotion } from '../../src/render/pairMotion'
import { newPairNow, type PairNow } from '../../src/render/pairNow'
import { pairFactsOf, type PairFacts, type SunBody } from '../../src/render/sunFacts'
import { PAIR_STAGE_CODE } from '../../src/systems/binary'
import { contactSeparation } from '../../src/systems/contact'
import type { PairDisplay } from '../../src/systems/pairDisplay'
import { emptyPlaces } from '../../src/systems/pairOrbit'
import { pairStarOf } from '../../src/systems/pairStars'
import type { FrameData } from '../../src/worker/protocol'
import { frameOf, idOf, SEED } from './pairCardScene'

export const WALL = 1 / 60
export const [MA, MB] = [12.5, 7.5]
export const [W, H] = [240, 160]
/* More drawn frames than the skins of any pair take to be made and to come in. */
export const SKINS_IN = 60
export const BODY: Omit<SunBody, 'id'> = { age: 900, life: 0.4, giant: false, rot: 0, rotAge: 0 }

/* Two living stars `depth` deep in each other. */
export function pair(depth = 0.139, over: Partial<PairDisplay> = {}): PairDisplay {
  return { regime: 'close', stage: 'pair', mA: MA, mB: MB, sep: contactSeparation(MA, MB, depth), lum: 1, lightMass: MA, a0: 0.03, e: 0, omega: 0.7, m0: 1.1, ...over }
}

export const apart = (over: Partial<PairDisplay> = {}): PairDisplay => pair(0, { sep: 0.03, ...over })

export function run(m: PairMotion, p: PairDisplay, seconds: number, rate: number, still = false): void {
  let { t } = m
  for (let s = 0; s < seconds; s += WALL) {
    t += rate * WALL
    stepPairMotion(m, p, { t, wall: WALL, open: 1, still })
  }
}

export const inkOf = (fb: Framebuffer): number => fb.pixels.reduce((n, ink) => n + (ink === C.void ? 0 : 1), 0)

interface Pose {
  id?: number
  /* Its turn: 0 side on, a quarter turn end on. */
  way?: number
  joined?: number
  r?: number
  giant?: boolean
}

/* A pair as the map hands it to its painter. */
export function mapPicture(p: PairDisplay, { id = 7, way = 0, joined, r = 30, giant = false }: Pose = {}): PairPicture {
  const motion = newPairMotion(p, 0, true)
  motion.mean = way - p.omega
  motion.joined = joined ?? motion.joined
  const discs = { a: r, b: r * 0.78, giant }
  const body = { ...BODY, giant }
  return { id, pair: p, motion, cx: W / 2, cy: H / 2, ppw: 90, stars: [pairStarOf(p, 0, body), pairStarOf(p, 1, body)], discs, places: pairDrawnInto(emptyPlaces(), motion, p, 90, discs), realTime: 3, dim: 1 }
}

export interface CloseView {
  facts: PairFacts
  now: PairNow
  suns: SelfSuns
  rigs: SelfRigs
  /* The way from the middle of the paths to the middle of the view, world units. */
  offset: { dx: number; dy: number }
  frame(): Framebuffer
}

/* The close-up of star `sun` of a pair. */
export function closeView(p: PairDisplay, { id = 7, way = 0, joined, giant = false, sun = 0, zoom = 200, realTime = 3 }: Pose & { sun?: 0 | 1; zoom?: number; realTime?: number } = {}): CloseView {
  const facts = pairFactsOf(p, sun, { ...BODY, id, giant }, false)
  const now = newPairNow(id, p, 0, true)
  now.motion.mean = way - p.omega
  now.motion.joined = joined ?? now.motion.joined
  const offset = { dx: 0, dy: 0 }
  sunOffsetInto(offset, facts, id, now, zoom, 0)
  const suns = sunsOnScreen(facts, now, { zoom, viewCx: W / 2, viewCy: H / 2 } as CloseFrame)
  const rigs = new SelfRigs()
  const scene = { rigs, realTime, viewLon: 0 } as unknown as SelfScene
  return {
    facts, now, suns, rigs, offset,
    frame: () => {
      const fb = new Framebuffer(W, H)
      drawPairSuns(fb, scene, suns, 1)
      return fb
    },
  }
}

export function touchingFrame(over: Partial<{ depth: number; stage: 'pair' | 'commonEnvelope'; mA: number; mB: number; flags: number }> = {}): FrameData {
  const { depth = 0.139, stage = 'pair', mA = MA, mB = MB, flags = 0 } = over
  const frame = frameOf({ id: idOf('close'), mA, mB, stage, flags })
  return Object.assign(frame, { pairStage: Uint8Array.of(PAIR_STAGE_CODE[stage], 0), pairSep: Float64Array.of(contactSeparation(mA, mB, depth), 0), x: new Float64Array(2), y: new Float64Array(2), sysHit: new Float64Array(2) })
}

export function cardOf(p: PairDisplay, stage: 'pair' | 'commonEnvelope' = 'pair'): PairCard {
  return PairCard.of({ seed: SEED, frame: touchingFrame({ stage }), index: 0, pair: p, t: 3, name: 'Kepler', naming: undefined })!
}
