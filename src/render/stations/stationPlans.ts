import { C } from '../palette'
import type { StationPen } from './stationPen'
import { PLAN, STATION } from './stations.constants'

/* The three plans of a station (LB-143), each through its five stages, laid in shares of the station's width. Each stage keeps what the one before it had. */

const rounded = (v: number, least: number): number => Math.max(least, Math.round(v))

function hut(p: StationPen): void {
  const { w } = p
  const wing = Math.round(w * 0.32)
  const h = rounded(w * 0.2, 1)
  p.panels(-Math.round(w / 2), -h / 2, wing, h)
  p.panels(Math.round(w / 2) - wing, -h / 2, wing, h)
  p.strut(-w * 0.2, 0, w * 0.2, 0)
  p.mast(-w * 0.18, w * 0.22, Math.max(2, w * 0.2))
  p.dot(0, -w * 0.18 - 1, p.trim[0])
  p.dock(0, w * 0.22, C.starYellow)
}

function towerMast(p: StationPen): void {
  const { w } = p
  const wing = Math.round(w * 0.3)
  const h = rounded(w * 0.16, 2)
  for (const y of [-w * 0.26, w * 0.1]) {
    p.panels(-Math.round(w / 2), y, wing, h)
    p.panels(Math.round(w / 2) - wing, y, wing, h)
    p.strut(-w * 0.2, y + h / 2, w * 0.2, y + h / 2)
  }
  p.mast(-w * 0.42, w * 0.4, Math.max(2, w * 0.14))
  p.box(-Math.round(w * 0.12), -w * 0.1, Math.round(w * 0.24), rounded(w * 0.12, 2), p.trim)
  p.arms(w * 0.38, w * 0.18, 1)
  p.lamp(0, -w * 0.42 - 1, C.starRed)
  p.window(0, w * 0.2)
}

/* A mast with flat wheels round it; the port hangs its docks below on two arms, the city turns a second wheel above the first. */
function tower(p: StationPen, stage: number): void {
  if (stage === STATION.mast) {
    towerMast(p)
    return
  }
  const { w } = p
  const first = stage === STATION.wheel
  const city = stage === STATION.city
  const r = w * (first ? 0.48 : city ? 0.44 : 0.4)
  const thick = rounded(w * 0.075, 1)
  const low = city ? w * 0.16 : 0
  const top = -w * (first ? 0.3 : 0.48)
  if (!first) {
    const wing = Math.round(w * 0.16)
    const h = rounded(w * 0.1, 2)
    p.panels(-Math.round(w * 0.3), -w * 0.44, wing, h)
    p.panels(Math.round(w * 0.3) - wing, -w * 0.44, wing, h)
    p.strut(-w * 0.16, -w * 0.4, w * 0.16, -w * 0.4)
  }
  p.wheel(0, low, r, thick, false)
  if (city) {
    p.wheel(0, -w * 0.16, w * 0.27, thick, false)
  }
  p.spokes(0, low, r)
  p.mast(top, w * (first ? 0.28 : 0.46), Math.max(2, w * 0.075))
  p.box(-Math.round(w * 0.1), low - w * 0.06, rounded(w * 0.2, 3), rounded(w * 0.12, 2), p.trim)
  if (city) {
    p.spokes(0, -w * 0.16, w * 0.27)
    p.box(-Math.round(w * 0.08), -w * 0.2, rounded(w * 0.16, 3), rounded(w * 0.08, 2), p.trim)
    p.wheel(0, -w * 0.16, w * 0.27, thick, true)
  }
  p.wheel(0, low, r, thick, true)
  if (first) {
    p.arms(w * 0.28, w * 0.14, 1)
  } else {
    p.arms(w * 0.36, w * 0.3, city ? 3 : 2)
    p.box(-Math.round(w * 0.07), w * 0.32, rounded(w * 0.14, 3), rounded(w * 0.1, 2), p.metals())
    p.window(0, w * 0.35, C.cyan)
  }
  p.lamp(0, top - 1, C.starRed)
  p.window(0, low, C.starPale)
}

/* A long beam with upright wheels round it, docks below and panels at its ends. */
function beam(p: StationPen, stage: number): void {
  const { w } = p
  const half = Math.round(w / 2)
  const h = rounded(w * 0.07, 2)
  const thick = rounded(w * 0.075, 1)
  const city = stage === STATION.city
  const wheels = stage === STATION.mast ? [] : city ? [-w * 0.2, w * 0.2] : [0]
  const r = w * (city ? 0.3 : 0.33)
  const ph = Math.round(w * (stage === STATION.mast ? 0.24 : 0.17))
  const pw = rounded(w * 0.1, 2)
  for (const x of wheels) {
    p.wheel(x, 0, r, thick, false, true)
    p.spokes(x, 0, r, true)
  }
  for (let j = 0; j < h; j++) {
    for (let i = -half; i <= half; i++) {
      p.metalDot(j === 0 ? 0 : j === h - 1 ? 2 : 1, i, j - h / 2)
    }
  }
  for (const s of [-1, 1]) {
    const x = s < 0 ? -half : half - pw + 1
    p.panels(x, -h / 2 - 1 - ph, pw, ph)
    p.panels(x, h / 2 + 1, pw, ph)
    if (stage >= STATION.port) {
      p.box(s * w * 0.32 - w * 0.05, -h, rounded(w * 0.1, 3), h * 2, p.trim)
    }
  }
  p.box(-Math.round(w * 0.08), -h, rounded(w * 0.17, 3), h * 2, p.trim)
  const docks = Math.max(1, stage)
  const deep = rounded(w * (stage >= STATION.port ? 0.13 : 0.08), 2)
  for (let k = 0; k < docks; k++) {
    const x = docks === 1 ? 0 : -w * 0.26 + (w * 0.52 * k) / (docks - 1)
    p.strut(x, h / 2, x, h / 2 + deep - 1)
  }
  for (const x of wheels) {
    p.wheel(x, 0, r, thick, true, true)
  }
  for (let k = 0; k < docks; k++) {
    const x = docks === 1 ? 0 : -w * 0.26 + (w * 0.52 * k) / (docks - 1)
    p.dock(x, h / 2 + deep, k % 2 === 0 ? C.starYellow : C.cyan)
  }
  for (let k = 0; k < Math.floor(w / 6); k++) {
    p.window(-half + 3 + k * 6, 0, C.starPale)
  }
  p.lamp(-half, -h / 2 - 2 - ph, C.starRed)
  p.lamp(half, -h / 2 - 2 - ph, C.starRed)
}

/* A ball with a wheel about it, panels on a boom and docks under it; a city turns a second wheel across the first. */
function orb(p: StationPen, stage: number): void {
  const { w } = p
  const first = stage === STATION.mast
  const port = stage >= STATION.port
  const city = stage === STATION.city
  const r = Math.max(1.5, w * (first ? 0.17 : city ? 0.2 : 0.18))
  const thick = rounded(w * 0.075, 1)
  const ring = w * 0.46
  const boom = w * (first ? 0.5 : 0.42)
  if (!first) {
    p.wheel(0, 0, ring, thick, false)
  }
  if (city) {
    p.wheel(0, 0, w * 0.4, thick, false, true)
  }
  const ph = rounded(w * 0.14, 2)
  const pw = Math.round(w * 0.22)
  if (first) {
    p.strut(-boom, 0, boom, 0)
    p.panels(-Math.round(boom), -ph / 2, pw, ph)
    p.panels(Math.round(boom) - pw + 1, -ph / 2, pw, ph)
  } else if (port) {
    p.strut(0, 0, 0, -boom)
    p.panels(-pw, -boom, pw, ph)
    p.panels(1, -boom, pw, ph)
  }
  const under = w * (port ? 0.42 : 0.3)
  p.strut(0, 0, 0, under, 1)
  if (port) {
    p.strut(1, 0, 1, under)
  }
  p.ball(r)
  if (city) {
    p.wheel(0, 0, w * 0.4, thick, true, true)
  }
  if (!first) {
    p.wheel(0, 0, ring, thick, true)
    p.arms(under, w * (city ? 0.24 : 0.17), city ? 2 : 1)
  } else {
    p.dock(0, under + 1, C.cyan)
  }
  p.lamp(0, -(port ? boom : r) - 1, C.starRed)
}

/* Every people begins with the same hut. */
export function drawPlan(p: StationPen, plan: number, stage: number): void {
  if (stage === STATION.hut) {
    hut(p)
  } else if (plan === PLAN.beam) {
    beam(p, stage)
  } else if (plan === PLAN.orb) {
    orb(p, stage)
  } else {
    tower(p, stage)
  }
}
