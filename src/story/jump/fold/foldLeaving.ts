import { clamp, hash, mix, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { newBent, type Bent } from '../look/bent'
import type { JumpStage, Leaving } from '../look/jumpLook'
import { paintBow, paintFlash, paintRay, paintThread, shine } from '../look/lights'
import { BEND, FLASH, HEART, INFLOW, PULL, RIM, SHELL, SWING, TINT } from './fold.constants'
import { darkAfter, lens, ripples, swung } from './foldLens'

const bent = newBent()
/* The colour of each streak in the frame being painted. */
const inks = Array.from({ length: INFLOW.many }, (): [number, number, number] => [0, 0, 0])

/* How far the held breath has come, 0 to 1. */
const breath = (t: number): number => smooth(-PULL.breathS, -PULL.stillS, t)

/* How far she has been drawn out, 0 to 1. */
const pulled = (t: number): number => clamp((t + PULL.lastsS) / PULL.lastsS)

function gathering({ len, drawn, t }: Leaving): Bent {
  const held = breath(t)
  bent.reach = len * mix(BEND.least, BEND.reach, Math.min(1, Math.abs(drawn)))
  bent.ring = len * (BEND.ring * drawn + BEND.breath * held)
  bent.draws = len * BEND.draws * drawn
  bent.turns = BEND.turns * drawn
  bent.dims = BEND.dims * clamp(drawn) + BEND.darker * held
  bent.high = 0
  return bent
}

function letGo({ len, t }: Leaving): Bent {
  const swing = swung(t)
  ripples(bent, len, t, len * BEND.reach)
  bent.ring = len * SWING.ring * swing
  bent.draws = len * SWING.draws * swing
  bent.turns = BEND.turns * swing
  bent.dims = BEND.dims * darkAfter(t)
  return bent
}

/* The picture's own light where a streak begins, with some of the star's in it. */
function tint(s: Screen, x: number, y: number, star: RGB, ink: [number, number, number]): void {
  const i = clamp(Math.floor(x), 0, s.w - 1)
  const j = clamp(Math.floor(y), 0, s.h - 1)
  const o = (j * s.w + i) * 4
  const most = Math.max(TINT.least, s.px[o], s.px[o + 1], s.px[o + 2])
  for (let k = 0; k < 3; k++) {
    ink[k] = mix((s.px[o + k] / most) * 255, star[k], TINT.star)
  }
}

/* From which side a streak comes and from how far. */
const sideOf = (seed: number, k: number): number => TAU * hash(seed + k, 41)
const farOf = (seed: number, k: number, len: number): number => len * INFLOW.reach * mix(INFLOW.near, 1, hash(seed + k, 42))

/* Every streak's place hangs on how full she is and on nothing else: let her go and they run back the way they came. */
function inflow(s: Screen, m: Leaving, much: number): void {
  const { x, y, len, share, seed, ink } = m
  for (let k = 0; k < INFLOW.many; k++) {
    const a = sideOf(seed, k)
    const far = farOf(seed, k, len)
    tint(s, x + Math.cos(a) * far, y + Math.sin(a) * far, ink, inks[k])
  }
  const long = INFLOW.long * (0.5 + share)
  for (let k = 0; k < INFLOW.many; k++) {
    const round = share * INFLOW.rounds + hash(seed + k, 43)
    if (round < 1 && share < hash(seed + k, 44) * INFLOW.late) {
      continue
    }
    const f = round % 1
    const a = sideOf(seed, k)
    const far = farOf(seed, k, len)
    const cells = Math.ceil(far * long * INFLOW.dots) + 2
    const bright = INFLOW.bright * much * smooth(0, INFLOW.comes, f) * (INFLOW.far + INFLOW.nears * f)
    for (let q = 0; q <= cells; q++) {
      const g = f - (long * q) / cells
      if (g < 0) {
        break
      }
      const left = (1 - g) ** INFLOW.falls
      const r = far * left
      const turn = a + INFLOW.winds * (1 - left)
      if (r > len * INFLOW.ends) {
        shine(s, x + Math.cos(turn) * r, y + Math.sin(turn) * r, inks[k], bright * (1 - q / cells))
      }
    }
  }
}

/* The stars behind her stand in a ring: brightest before her bow, a thinner one behind, and knots of light that creep round it. */
function rim(s: Screen, { x, y, way, len, drawn, t, clock, ink, seed }: Leaving): void {
  const { bow, stern, knots } = RIM
  const held = breath(t)
  const lit = clamp(drawn) ** RIM.comes * (RIM.lit + RIM.brighter * held)
  const r = len * (RIM.r + RIM.grows * drawn + RIM.breath * held)
  paintBow(s, x, y, { dir: way, r, open: bow.open + bow.opens * lit, thick: 1 + len * bow.thick * lit }, ink, lit * bow.bright)
  paintBow(s, x, y, { dir: way + Math.PI, r: r * stern.r, open: stern.open + stern.opens * lit, thick: 1 }, ink, lit * stern.bright)
  for (let k = 0; k < knots.many; k++) {
    const dir = seed + k * knots.apart + clock * (knots.creeps + knots.faster * k)
    paintBow(s, x, y, { dir, r: r + 2 + k, open: knots.open, thick: 2 }, ink, lit * knots.bright)
  }
}

/* Her bow drawn out into a line that thickens toward the hull. */
function line(s: Screen, { x, y, way, len, t, ink }: Leaving, p: number): void {
  const from = len * (0.5 - p) + ahead(t, len)
  const long = len * (0.5 + PULL.line * p + FLASH.thread * p ** PULL.shoots)
  paintRay(s, x + Math.cos(way) * from, y + Math.sin(way) * from, { dir: way, long, root: PULL.root * (1 - PULL.thins * p) }, ink, PULL.bright)
}

/* She draws back for the leap, and goes. */
const ahead = (t: number, len: number): number => len * (PULL.ahead * pulled(t) ** PULL.runs - PULL.back * breath(t) * (1 - pulled(t)))

/* What runs out behind her when she is gone. */
function shell(s: Screen, { x, y, way, len, t, ink }: Leaving): void {
  const f = t / SHELL.lastsS
  if (f >= 1) {
    return
  }
  const { outer, inner } = SHELL
  const b = (1 - f) ** SHELL.fades
  const r = len * (SHELL.from + SHELL.r * Math.sqrt(f))
  paintBow(s, x, y, { dir: way + Math.PI + outer.leans, r, open: outer.open - outer.closes * f, thick: outer.thick * (1 - f) + 1 }, ink, outer.bright * b)
  paintBow(s, x, y, { dir: way + Math.PI + inner.leans, r: r * inner.r, open: inner.open, thick: 1 }, ink, inner.bright * b)
}

export const leaving: JumpStage<Leaving> = {
  her(pose, { way, len, share, t }) {
    const p = pulled(t)
    const drift = ahead(t, len)
    pose.x += Math.cos(way) * drift
    pose.y += Math.sin(way) * drift
    pose.lit = 0.5 * share * share + 0.5 * breath(t)
    pose.to = p > 0 ? 1 - 2 * p : pose.to
  },

  under(s, m) {
    const { x, y, way, len, t, drawn, share, ink, seed } = m
    if (t < 0) {
      if (drawn !== 0) {
        lens.bend(s, x, y, gathering(m))
      }
      if (share > 0) {
        inflow(s, m, 1 - breath(t))
        rim(s, m)
        s.glow(x, y, len * (HEART.wide + HEART.grows * share), ink, HEART.bright * share, HEART.shades)
      }
      return
    }
    lens.bend(s, x, y, letGo(m))
    paintThread(s, x, y, { way, long: len * FLASH.thread, seed }, t / FLASH.threadS, ink)
    shell(s, m)
  },

  over(s, m) {
    const p = pulled(m.t)
    if (m.t < 0 && p > 0) {
      line(s, m, p)
    }
    if (m.t >= 0) {
      paintFlash(s, m.x, m.y, m.way, m.len * FLASH.size, m.t / FLASH.lastsS, m.ink)
    }
  },
}
