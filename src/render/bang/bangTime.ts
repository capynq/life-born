import { clamp01, smoothstep } from '../bangFx'
import { BANG_END_S, BANG_RATE, BANG_STEP_CAP_S, LATE_RATE, CALM, CHURN, FOG, FOG_LEVEL, FRONT, HEAT_CURVE, STRETCH, UNEVEN } from './bang.constants'
import type { BangRoll } from './bangRoll'
import { DEEP } from './plasmaDeep.constants'
import { streamAt } from './plasmaDeep'

/* The event's own clock: seconds of the wall, times the player's speed held to a range in which the light neither crawls nor flashes, and nothing while the clock is paused. */
export class BangClock {
  age = 0
  private last = Number.NaN

  constructor(from = 0) {
    this.age = from
  }

  step(wallS: number, speed: number, paused: boolean): number {
    const dt = Number.isNaN(this.last) ? 0 : Math.min(BANG_STEP_CAP_S, Math.max(0, wallS - this.last))
    this.last = wallS
    if (!paused) {
      const most = this.age < LATE_RATE.fromS ? BANG_RATE.most : LATE_RATE.most
      this.age += dt * Math.min(most, Math.max(BANG_RATE.least, speed))
    }
    return this.age
  }
}

/* Everything of one moment that is the same for the whole picture. */
export interface BangMoment {
  t: number
  calm: boolean
  over: boolean
  /* The pattern's size against its last. */
  stretch: number
  /* The front's reach in boxes and how far it has gone past caring, 0 to 1. */
  front: number
  gone: number
  heat: number
  cells: number
  threads: number
  matter: number
  churn: number
  /* How far the filled screen's deep plasma has taken over from the burst's boiling, and its own size against its last. */
  deep: number
  stream: number
  /* 0 while the fog is whole everywhere, 1 once it is breaking up; and the level that rises through it. */
  thin: number
  level: number
  /* The plasma's own share in what the level rises through; the rest is the matter's. */
  fogCells: number
  /* How far a calm start has come up. */
  left: number
}

/* A curve given as points, straight between them and level past either end. */
export function curveAt(points: readonly (readonly [number, number])[], t: number): number {
  for (let k = 1; k < points.length; k++) {
    const [s, h] = points[k]
    if (t <= s) {
      const [s0, h0] = points[k - 1]
      return h0 + ((h - h0) * Math.max(0, t - s0)) / (s - s0)
    }
  }
  return points[points.length - 1][1]
}

const mix = (a: number, b: number, f: number): number => a + (b - a) * f

export function momentAt(age: number, roll: BangRoll, calm: boolean): BangMoment {
  const t = Math.max(0, age) * roll.tempo
  const stretch = calm ? 1 : Math.exp(-STRETCH.depth * Math.exp(-t / STRETCH.settle) * (1 - smoothstep(STRETCH.settle * 4, STRETCH.restAt, t)))
  const deep = calm ? 1 : smoothstep(DEEP.from, DEEP.to, t)
  const later = smoothstep(UNEVEN.cellsFadeFrom, UNEVEN.cellsFadeTo, t)
  const loud = mix(UNEVEN.calmShare, 1, smoothstep(UNEVEN.calmFrom, UNEVEN.calmTo, t))
  return {
    t,
    calm,
    over: t >= BANG_END_S,
    stretch,
    front: FRONT.reach * stretch * smoothstep(0, FRONT.riseS, t),
    gone: calm ? 1 : smoothstep(FRONT.goneFrom, FRONT.goneTo, t),
    deep,
    stream: calm ? 1 : streamAt(t),
    heat: calm ? Math.min(CALM.heatMost, curveAt(HEAT_CURVE, t)) : curveAt(HEAT_CURVE, t),
    cells: mix(UNEVEN.cellsFrom, UNEVEN.cellsTo, later) * roll.contrast * loud,
    threads: mix(UNEVEN.threadsFrom, UNEVEN.threadsTo, later) * roll.threads * loud * Math.abs(2 * deep - 1),
    matter: mix(mix(UNEVEN.matterFrom, UNEVEN.matterTo, smoothstep(UNEVEN.matterRiseFrom, UNEVEN.matterRiseTo, t)), UNEVEN.matterEnd, smoothstep(UNEVEN.matterFallFrom, UNEVEN.matterFallTo, t)),
    churn: calm ? 0 : roll.churn * (CHURN.early * (1 - Math.exp(-t / CHURN.settle)) + CHURN.late * t),
    thin: smoothstep(FOG.from, FOG.from + FOG.thinBy, t),
    level: curveAt(FOG_LEVEL, t),
    fogCells: mix(FOG.cells, FOG.cellsLate, later),
    left: calm ? clamp01(t / CALM.riseS) : 1,
  }
}
