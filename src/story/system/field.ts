import { clamp, mix, smooth } from '../base/math'
import { WAY } from '../flight/first/first.constants'
import type { StorySystem, World } from './storySystem'
import { FIELD, MOON } from './system.constants'

/* What space itself does to the ship at a place: the frame in which she comes to rest, the pull of the bodies, how thick the air is and which world is under her. */
export interface Field {
  vx: number
  vy: number
  ax: number
  ay: number
  air: number
  near: number
  world: World | null
  /* Over its disc: the way down is open. */
  over: boolean
  heat: number
  /* Beside something to lie at: space stands still there and she goes slowly, 0 to 1. */
  still: number
  /* Her own pace there, in cells a second. */
  creep: number
  /* The way of the world itself, without the soft ride round it. */
  wx: number
  wy: number
}

export const openField = (): Field => ({ vx: 0, vy: 0, ax: 0, ay: 0, air: 0, near: 0, world: null, over: false, heat: 0, still: 0, creep: 0, wx: 0, wy: 0 })

/* The slower she passes the longer she is drawn, so the pull goes with the square of her pace: a passage bends as much at any. */
const bends = (speed: number): number => Math.min(1, (speed / FIELD.passing) ** 2)

/* 0 among the worlds, 1 in the emptiness beyond the last of them. */
export const deepAt = (system: StorySystem, x: number, y: number): number => smooth(system.edge, system.deep, Math.hypot(x, y))

/* The nearest world whose reach she is in, a moon before its planet once she is close to it. */
function worldAt(system: StorySystem, x: number, y: number): World | null {
  let best: World | null = null
  let least: number = FIELD.reach
  for (const w of system.worlds) {
    const k = Math.hypot(x - w.x, y - w.y) / w.r
    if (w.parent === null ? k < least : k < MOON.reach && k < least) {
      best = w
      least = k
    }
  }
  return best
}

function world(out: Field, w: World, x: number, y: number, vx: number, vy: number): void {
  const dx = x - w.x
  const dy = y - w.y
  const d = Math.hypot(dx, dy) || 1
  const k = d / w.r
  const rx = vx - w.vx
  const ry = vy - w.vy
  const speed = Math.hypot(rx, ry)
  const hold = w.parent === null ? 1 - smooth(2, 6, k) : 1
  out.world = w
  out.near = 1 - smooth(1.15, w.parent === null ? 3.4 : MOON.reach, k)
  out.over = k < 0.94
  out.wx = mix(out.wx, w.vx, hold)
  out.wy = mix(out.wy, w.vy, hold)
  /* Left alone beside a world she does not stand: she is carried softly round it, the way she was already going. */
  const way = dx * ry - dy * rx >= 0 ? 1 : -1
  const share = smooth(1.05, 1.3, k) * (1 - smooth(2.3, 3.4, k))
  const ring = share * FIELD.swirl * way * Math.min(1, w.r / 40)
  const keep = share * clamp((1.6 - k) * w.r * 0.35, -12, 12)
  out.vx = out.wx + (-dy / d) * ring + (dx / d) * keep
  out.vy = out.wy + (dx / d) * ring + (dy / d) * keep
  /* The pull bends a fast passage and leaves a slow visitor in peace. */
  const pull = (FIELD.pull * Math.sqrt(w.r / 54) * smooth(0.85, 1.15, k) * (1 - smooth(5, 7, k)) * bends(speed)) / Math.max(1.1, k) ** 2
  out.ax -= (dx / d) * pull
  out.ay -= (dy / d) * pull
  out.air = 1 - smooth(0.95, 1.3, k)
}

/* `mate`: the world she is on her first way to. Where no other holds her she rests against that one, so that it does not leave her while he learns to fly. */
export function fieldAt(system: StorySystem, x: number, y: number, vx: number, vy: number, out: Field, mate: World | null = null): Field {
  const goes = mate === null ? 0 : 1 - smooth(WAY.ends / 2, WAY.ends, Math.hypot(x - mate.x, y - mate.y))
  out.vx = out.wx = (mate?.vx ?? 0) * goes
  out.vy = out.wy = (mate?.vy ?? 0) * goes
  out.ax = out.ay = 0
  out.air = out.near = out.still = 0
  out.over = false
  out.world = null
  const under = worldAt(system, x, y)
  if (under !== null) {
    world(out, under, x, y, vx, vy)
  }
  for (const a of system.anchors) {
    if (a.world === null || a.world === under) {
      a.calm(x, y, Math.hypot(vx - a.vx, vy - a.vy), out)
    }
  }
  /* The sun draws a fast one in, and its light presses back whoever comes too near. */
  const { sunR } = system
  const s = Math.hypot(x, y) || 1
  const push = clamp((sunR * 2.05 - s) / (sunR * 0.95)) ** 2 * FIELD.sunPush
  const pull = s > sunR * 1.7 && s < sunR * 6 ? (FIELD.sunPull / (s / sunR) ** 2) * bends(Math.hypot(vx, vy)) : 0
  out.heat = clamp((sunR * 2.8 - s) / (sunR * 1.5))
  out.ax += (x / s) * (push - pull)
  out.ay += (y / s) * (push - pull)
  return out
}
