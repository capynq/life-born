import { GRID, REACH_FRONT, REACH_X, SHORE } from '../land/landform.constants'
import { MID_Y } from '../land/landform'
import type { Landform } from '../land/landform'
import type { TownPlan } from '../plan/lots'
import { WAY } from '../plan/streets.constants'
import { VIEW_W } from '../types'
import { LANES_MOST, LANE_STEP } from './life.constants'

const [X0, Y0] = [-REACH_X * 0.7, -70]
const COLS = Math.ceil((VIEW_W + REACH_X * 1.4) / GRID)
const ROWS = Math.ceil((MID_Y * 2 + 70 + REACH_FRONT * 0.6) / GRID)
/* How far from the market a town still keeps boats, and the least way worth sailing. */
const FROM_TOWN = 120
const LEAST = 14
/* Two lanes end at least this many cells apart. */
const APART = 26
const AROUND = [1, -1, COLS, -COLS] as const

/* Water wide enough for a boat: open for a cell on every side. */
function openWater(land: Landform): Uint8Array {
  const wet = new Uint8Array(COLS * ROWS)
  for (let c = 0; c < wet.length; c++) {
    const [x, y] = [X0 + (c % COLS) * GRID, Y0 + Math.floor(c / COLS) * GRID]
    wet[c] = land.water(x, y) > SHORE + 0.03 || land.river(x, y) < -1 ? 1 : 0
  }
  const open = new Uint8Array(wet.length)
  for (let j = 1; j < ROWS - 1; j++) {
    for (let i = 1; i < COLS - 1; i++) {
      const c = j * COLS + i
      open[c] = wet[c] & wet[c + 1] & wet[c - 1] & wet[c + COLS] & wet[c - COLS]
    }
  }
  return open
}

/* The water nearest to the quay, or to the market of a town without one. */
function harbourOf(plan: TownPlan, open: Uint8Array): number {
  const quay = plan.ways.find((w) => w.kind === WAY.quay)
  const at = quay === undefined ? plan.centre : { x: quay.x[quay.x.length >> 1], y: quay.y[quay.y.length >> 1] }
  let best = FROM_TOWN ** 2
  let cell = -1
  for (let c = 0; c < open.length; c++) {
    const d = (X0 + (c % COLS) * GRID - at.x) ** 2 + (Y0 + Math.floor(c / COLS) * GRID - at.y) ** 2
    if (open[c] === 1 && d < best) {
      best = d
      cell = c
    }
  }
  return cell
}

/* Takes the corners off a way found on the grid, and lays its points LANE_STEP apart. */
function sailed(cells: readonly number[]): Float32Array {
  let [x, y] = [cells.map((c) => X0 + (c % COLS) * GRID), cells.map((c) => Y0 + Math.floor(c / COLS) * GRID)]
  for (let n = 0; n < 14; n++) {
    const soft = (v: readonly number[]): number[] => v.map((p, k) => (k === 0 || k === v.length - 1 ? p : (v[k - 1] + p * 2 + v[k + 1]) / 4))
    ;[x, y] = [soft(x), soft(y)]
  }
  const out = [x[0], y[0]]
  let left = LANE_STEP
  for (let k = 1; k < x.length; k++) {
    const [dx, dy] = [x[k] - x[k - 1], y[k] - y[k - 1]]
    const long = Math.hypot(dx, dy)
    let at = left
    for (; at <= long; at += LANE_STEP) {
      out.push(x[k - 1] + (dx / long) * at, y[k - 1] + (dy / long) * at)
    }
    left = at - long
  }
  return Float32Array.from(out)
}

/* The ways boats take: from the harbour to the farthest waters, each to an end of its own. */
export function lanesOf(land: Landform, plan: TownPlan): Float32Array[] {
  const open = openWater(land)
  const start = harbourOf(plan, open)
  if (start < 0) {
    return []
  }
  const from = new Int32Array(open.length).fill(-1)
  const steps = new Uint16Array(open.length)
  const queue = [start]
  from[start] = start
  for (let q = 0; q < queue.length; q++) {
    for (const d of AROUND) {
      const c = queue[q] + d
      if (open[c] === 1 && from[c] < 0) {
        from[c] = queue[q]
        steps[c] = steps[queue[q]] + 1
        queue.push(c)
      }
    }
  }
  const ends: number[] = []
  for (let q = queue.length - 1; q > 0 && ends.length < LANES_MOST; q--) {
    const c = queue[q]
    if (steps[c] >= LEAST && ends.every((e) => Math.hypot((e % COLS) - (c % COLS), Math.floor(e / COLS) - Math.floor(c / COLS)) > APART)) {
      ends.push(c)
    }
  }
  return ends.map((end) => {
    const cells = [end]
    while (cells[cells.length - 1] !== start) {
      cells.push(from[cells[cells.length - 1]])
    }
    return sailed(cells.reverse())
  })
}
