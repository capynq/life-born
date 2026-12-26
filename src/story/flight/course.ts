import { clamp, mix, smooth, turnTo } from '../base/math'
import { deepAt } from '../system/field'
import type { StorySystem, World } from '../system/storySystem'
import { paceAt } from './gait'
import type { Ship, Wish } from './ship'
import { COURSE } from './ship.constants'

/* Where she was told to go: a place in space, or a place on a world that moves on with it. */
export interface Goal {
  x: number
  y: number
  world: World | null
  /* Something else that goes its own way, and the place with it. */
  by?: { readonly x: number; readonly y: number }
  /* She is to go right up to it. */
  close?: boolean
}

export const goalX = (g: Goal): number => g.x + ((g.by ?? g.world)?.x ?? 0)
export const goalY = (g: Goal): number => g.y + ((g.by ?? g.world)?.y ?? 0)

/* She flies herself to the goal: turns the nose, runs up, and lets herself run out so that she stands where one pointed. True once she is there. */
export function flyTo(system: StorySystem, s: Ship, g: Goal, w: Wish): boolean {
  let tx = goalX(g) - s.x
  let ty = goalY(g) - s.y
  const far = Math.hypot(tx, ty) || 1
  /* The sun stands in the way: go round it on the nearer side. */
  const ux = tx / far
  const uy = ty / far
  const along = -s.x * ux - s.y * uy
  const berth = system.sunR * COURSE.berth
  let nx = s.x + ux * along
  let ny = s.y + uy * along
  let n = Math.hypot(nx, ny)
  if (n < 1) {
    nx = -uy
    ny = ux
    n = 1
  }
  const round = along > 0 && along < far && n < berth
  if (round) {
    tx = (nx / n) * berth * 1.08 - s.x
    ty = (ny / n) * berth * 1.08 - s.y
  }
  const d = Math.hypot(tx, ty) || 1
  const dx = tx / d
  const dy = ty / d
  const rx = s.vx - s.field.vx
  const ry = s.vy - s.field.vy
  const v = Math.hypot(rx, ry)
  w.drift = false
  w.turn = 0
  w.boost = !round && far > 800 ? smooth(800, 1100, far) : 0
  w.far = true
  if (d < 46 && v < 90) {
    const small = g.close === true ? COURSE.close : COURSE.small
    /* The last steps on small jets, the nose left where it was. Towards a world her pace is taken against that world: the stream round its planet would else hold her off a small moon for good. */
    const px = g.world === null ? rx : s.vx - g.world.vx
    const py = g.world === null ? ry : s.vy - g.world.vy
    w.px = clamp(tx * small - px * 0.03, -1, 1)
    w.py = clamp(ty * small - py * 0.03, -1, 1)
    w.nose = v > 24 ? Math.atan2(dy, dx) : null
    w.brake = 0.25
    /* In space beside a world she is carried round it: near enough is there, and it may take her on. Sent to the world itself she goes all the way, or a small moon would never have her over it. */
    const carried = g.world === null && Math.hypot(s.field.vx - s.field.wx, s.field.vy - s.field.wy) > COURSE.carried
    const there = g.world === null ? COURSE.there : Math.min(COURSE.there, g.world.r * COURSE.onto)
    /* What she is to lie at takes her itself. */
    if (g.close === true) {
      return false
    }
    return carried ? d < COURSE.reached && v < COURSE.slow : d < there && v < 6
  }
  const toward = rx * dx + ry * dy
  const deep = deepAt(system, s.x, s.y)
  const open = Math.max(COURSE.fast + COURSE.far * smooth(600, 1400, far) + COURSE.deep * deep, toward * deep)
  const pace = paceAt(system, s.x, s.y, g.world, true)
  w.gait = mix(COURSE.gently, 1, clamp(pace / COURSE.fast))
  const top = Math.min(pace, round ? COURSE.fast : open, round ? Infinity :  Math.sqrt(2 * COURSE.slowing * (1 - s.field.air * 0.45) * Math.max(0, d - 2)) * 0.86)
  const lx = rx - dx * toward
  const ly = ry - dy * toward
  w.nose = Math.atan2(dy * Math.max(60, top) - ly * 0.9, dx * Math.max(60, top) - lx * 0.9)
  const facing = Math.max(0, Math.cos(turnTo(s.heading, w.nose)))
  const need = clamp((top - toward) / 70, -1, 1)
  const go = Math.max(0, need) * facing * facing
  w.px = Math.cos(s.heading) * go
  w.py = Math.sin(s.heading) * go
  w.brake = need < 0 ? clamp(-need * 0.9) : 0
  return false
}
