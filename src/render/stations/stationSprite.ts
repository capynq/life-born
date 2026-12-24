import { hash32 } from '../../sim/rng'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import type { Family } from '../ships/family'
import type { Clip } from '../ships/shipSprite'
import { drawPlan } from './stationPlans'
import { StationPen, type Dock } from './stationPen'
import { DAY_GLOW, LOOSE, LOOSE_STAGE, MARK_PX, NIGHT_GLOW, PLAN_OF_BODY, PLAN_PX, STATE, STATION, STATIONS_KEPT, SUNS, WHEEL_PERIOD, WHEEL_STEPS } from './stations.constants'

/* A station's picture (LB-143), cut once for a size, a side of the star and a step of its wheels, kept and used again. */

const TAU = 2 * Math.PI

export interface StationPose {
  x: number
  y: number
  /* The drawn width. */
  w: number
  /* The bearing of its star, and whether its world hides it. */
  light: number
  night: boolean
  /* Seconds, for the wheels. */
  clock: number
}

export interface StationPaint {
  family: Family
  stage: number
  state: number
  seed: number
}

const kept = new Map<string, StationPen>()

export function forgetPictures(): void {
  kept.clear()
}

const steps = (turns: number, n: number): number => ((Math.round(turns * n) % n) + n) % n

function loosePieces(pen: StationPen, look: StationPaint): void {
  for (let k = 0; k < LOOSE + look.stage * LOOSE_STAGE; k++) {
    const h = hash32(look.seed, 900 + k)
    const a = ((h & 1023) / 1023) * TAU
    const d = pen.w * (0.3 + 0.4 * (((h >>> 10) & 1023) / 1023))
    const i = Math.floor(pen.half + Math.cos(a) * d)
    const j = Math.floor(pen.half + Math.sin(a) * d * 0.7)
    pen.ink[j * pen.side + i] = k % 3 === 0 ? C.steel : C.slate
  }
}

function small(pen: StationPen, stage: number): void {
  if (pen.w >= MARK_PX) {
    pen.panels(-1, 0, 1, 1)
    pen.panels(1, 0, 1, 1)
    pen.metalDot(0, 0, 0)
    if (stage >= STATION.wheel) {
      pen.dot(0, -1, pen.trim[0])
      pen.metalDot(1, 0, 1)
    }
  } else {
    pen.dot(0, 0, pen.trim[0])
  }
  /* Where the first dock of the whole plan will be, so the ferry at it does not jump as the plan comes in. */
  pen.docks.push({ x: stage >= STATION.wheel ? -0.5 : 0.5, y: Math.round(pen.w * 0.45) + 1.5, dx: 0, dy: 1 })
}

function pictureOf(look: StationPaint, pose: StationPose): StationPen {
  const { family: f, stage, state, seed } = look
  const w = Math.max(1, Math.round(pose.w))
  const sun = steps(pose.light / TAU, SUNS)
  const turn = state === STATE.live && w >= PLAN_PX && stage >= STATION.wheel ? steps(pose.clock / WHEEL_PERIOD, WHEEL_STEPS) : 0
  const key = `${f.body}.${f.metal}.${f.hue}.${stage}.${state}|${seed}|${w}|${((sun * WHEEL_STEPS + turn) << 1) | (pose.night ? 1 : 0)}`
  let pen = kept.get(key)
  if (pen === undefined) {
    const a = (sun * TAU) / SUNS
    pen = new StationPen(w, f, state, seed, Math.cos(a), Math.sin(a), pose.night, turn / WHEEL_STEPS)
    if (w < PLAN_PX) {
      small(pen, stage)
    } else {
      drawPlan(pen, PLAN_OF_BODY[f.body], stage)
      if (state === STATE.broken) {
        loosePieces(pen, look)
      }
    }
    if (kept.size >= STATIONS_KEPT) {
      kept.delete(kept.keys().next().value as string)
    }
  } else {
    kept.delete(key)
  }
  kept.set(key, pen)
  return pen
}

/* The docks of a station as it is drawn, in pixels from its middle. */
export function docksOf(look: StationPaint, pose: StationPose): readonly Dock[] {
  return pictureOf(look, pose).docks
}

/* Draws a station with its middle at the pose, off every pixel `clip` keeps clear. Returns the pixels written. */
export function drawStation(fb: Framebuffer, look: StationPaint, pose: StationPose, clip: Clip): number {
  if (pose.w < 1) {
    return 0
  }
  const pen = pictureOf(look, pose)
  const { side, ink } = pen
  const ox = Math.floor(pose.x) - pen.half
  const oy = Math.floor(pose.y) - pen.half
  if (ox >= fb.width || oy >= fb.height || ox + side <= 0 || oy + side <= 0) {
    return 0
  }
  let drawn = 0
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const v = ink[j * side + i]
      if (v >= 0 && !clip(ox + i, oy + j)) {
        fb.set(ox + i, oy + j, v)
        drawn++
      }
    }
  }
  const glow = pose.night ? NIGHT_GLOW : DAY_GLOW
  for (const k of pen.lamps) {
    const x = ox + (k % side)
    const y = oy + Math.floor(k / side)
    if (!clip(x, y)) {
      fb.emit(x, y, ink[k], glow)
    }
  }
  return drawn
}
