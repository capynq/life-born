import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { CloseHole } from '../../src/render/closeHole'
import { deflection, discCrossing, discView, INCLINATION, orbitTable, redshift, type DiscHit } from '../../src/render/closeHoleOrbit'
import { LENS_DISTANCE } from '../../src/render/closeHoleLens'
import { cropZoom, renderGame, savePng, sideBySide, testStars, type Frame } from './gameShot'
import { F_CAPTURED, F_DEFLECTION, F_LZ, F_ORDER, F_R, rayIndex, traceGrid, type GridSpec, type RayGrid } from './rays'
import { JET_SHAPE, shadeReference, starMap, type ShotCase } from './refShade'
import { refRedshift } from './trace'

/* bun scripts/hole-ref/shots.ts [outDir]: traces the reference (cached in outDir), writes ref-, game- and side- PNGs for
   the four cases, the rotated and mirrored game views, and prints the raw-field agreement between table and trace. */

const OUT = process.argv[2] ?? 'shots'
const FRAME: Frame = { w: 320, h: 180, cx: 160, cy: 90, size: 24 }
const SUB = 3
const UP = 3
const ZOOM = 6
const CASES: ShotCase[] = [
  { name: 'quiet', lambda: 0, jet: 0 },
  { name: 'low', lambda: 0.003, jet: 0 },
  { name: 'high', lambda: 0.5, jet: 0 },
  { name: 'jet', lambda: 0.5, jet: 1 },
]

function quantile(xs: number[], q: number): number {
  if (xs.length === 0) {
    return Number.NaN
  }
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}

function agreement(grid: RayGrid, hole: CloseHole): void {
  const { spec, data } = grid
  const orbits = orbitTable()
  const view = discView(INCLINATION)
  const scale = spec.size / (3 * Math.sqrt(3))
  const hit: DiscHit = { order: 0, r: 0, azimuth: 0, doppler: 0 }
  const mid = (spec.sub - 1) / 2
  let both = 0
  let onlyRef = 0
  let onlyGame = 0
  let orderDiff = 0
  const dr: number[] = []
  const dg: number[] = []
  const dDefl: number[] = []
  let captureMismatch = 0
  for (let y = 0; y < spec.h; y++) {
    for (let x = 0; x < spec.w; x++) {
      const o = rayIndex(spec, x, y, mid, mid)
      const a = (x + 0.5 - spec.cx) / scale
      const beta = -(y + 0.5 - spec.cy) / scale
      const g = discCrossing(orbits, view, a, beta, hit)
      const ref = data[o + F_ORDER] >= 0
      if (g && ref) {
        both++
        if (hit.order !== data[o + F_ORDER]) {
          orderDiff++
          continue
        }
        dr.push(Math.abs(hit.r - data[o + F_R]))
        const gr = refRedshift(data[o + F_R], data[o + F_LZ], 1)
        dg.push(Math.abs(redshift(hit.r, hit.doppler, 1) - gr) / gr)
      } else if (g) {
        onlyGame++
      } else if (ref) {
        onlyRef++
      } else {
        const b = Math.hypot(a, beta)
        const capturedRef = data[o + F_CAPTURED] === 1
        if (capturedRef !== b < 3 * Math.sqrt(3)) {
          captureMismatch++
        }
        if (!capturedRef) {
          dDefl.push(scale * LENS_DISTANCE * Math.abs(deflection(b) - data[o + F_DEFLECTION]))
        }
      }
    }
  }
  console.log(`centre rays: disc in both ${both}, ref only ${onlyRef}, table only ${onlyGame}, order differs ${orderDiff}, capture flag differs ${captureMismatch}`)
  console.log(`  |dr| M median ${quantile(dr, 0.5).toExponential(2)} p99 ${quantile(dr, 0.99).toExponential(2)} max ${quantile(dr, 1).toExponential(2)}`)
  console.log(`  |dg|/g median ${quantile(dg, 0.5).toExponential(2)} p99 ${quantile(dg, 0.99).toExponential(2)} max ${quantile(dg, 1).toExponential(2)}`)
  console.log(`  background shift error px (s D |d alpha|) median ${quantile(dDefl, 0.5).toExponential(2)} p99 ${quantile(dDefl, 0.99).toExponential(2)} max ${quantile(dDefl, 1).toExponential(2)}`)
  const table = hole.tableFor(spec.size)
  let cells = 0
  let coverDiff = 0
  let classDiff = 0
  const n = spec.sub * spec.sub
  for (let y = 0; y < spec.h; y++) {
    for (let x = 0; x < spec.w; x++) {
      let hits = 0
      for (let q = 0; q < spec.sub; q++) {
        for (let p = 0; p < spec.sub; p++) {
          if (data[rayIndex(spec, x, y, p, q) + F_ORDER] >= 0) {
            hits++
          }
        }
      }
      const i = x - spec.cx - table.x0
      const j = y - spec.cy - table.y0
      const cov = i >= 0 && j >= 0 && i < table.w && j < table.h ? table.cover[j * table.w + i] : 0
      const refCov = hits / n
      if (cov === 0 && refCov === 0) {
        continue
      }
      cells++
      coverDiff += Math.abs(cov - refCov)
      if (cov >= 0.5 !== refCov >= 0.5) {
        classDiff++
      }
    }
  }
  console.log(`coverage: ${cells} lit pixels, mean |cover - ref| ${(coverDiff / cells).toFixed(4)}, half-cover class differs ${classDiff} (${((100 * classDiff) / cells).toFixed(2)}%)`)
  let edge = 0
  for (let x = spec.cx; x < spec.w; x++) {
    if (data[rayIndex(spec, x, spec.cy, mid, mid) + F_CAPTURED] === 1) {
      edge = x + 1 - spec.cx
    }
  }
  console.log(`shadow edge along +x from trace: ${edge} px (size ${spec.size}), b_crit * s = ${(3 * Math.sqrt(3) * scale).toFixed(3)}`)
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  const spec: GridSpec = { ...FRAME, sub: SUB, jetBand: 2 }
  const view = { incl: INCLINATION, rIn: 6, rOut: 26, jet: JET_SHAPE }
  const t0 = performance.now()
  const grid = await traceGrid(spec, view, join(OUT, `ref-rays-${FRAME.size}-${FRAME.w}x${FRAME.h}-s${SUB}.bin`), 6)
  const free = await traceGrid(spec, { ...view, rIn: 1e9, rOut: 1e9, jet: null }, join(OUT, `ref-sky-${FRAME.size}-${FRAME.w}x${FRAME.h}-s${SUB}.bin`), 6)
  console.log(`reference grid ready in ${((performance.now() - t0) / 1000).toFixed(1)} s`)
  const hole = new CloseHole()
  agreement(grid, hole)
  const stars = testStars(FRAME, 9)
  const map = starMap(stars)
  const W = FRAME.w * UP
  const H = FRAME.h * UP
  const zx = FRAME.cx - 70
  const zy = FRAME.cy - 35
  for (const c of CASES) {
    const ref = shadeReference(grid, free, c, map, UP)
    const game = renderGame(hole, FRAME, c, stars, { time: 0.4 }, UP)
    savePng(join(OUT, `ref-${c.name}.png`), W, H, ref)
    savePng(join(OUT, `game-${c.name}.png`), W, H, game)
    const pair = sideBySide(ref, game, W, H)
    savePng(join(OUT, `side-${c.name}.png`), pair.w, pair.h, pair.rgba)
    const ref1 = shadeReference(grid, free, c, map, 1)
    const game1 = renderGame(hole, FRAME, c, stars, { time: 0.4 }, 1)
    const zr = cropZoom(ref1, FRAME.w, zx, zy, 140, 70, ZOOM)
    const zg = cropZoom(game1, FRAME.w, zx, zy, 140, 70, ZOOM)
    const zoom = sideBySide(zr, zg, 140 * ZOOM, 70 * ZOOM)
    savePng(join(OUT, `zoom-${c.name}.png`), zoom.w, zoom.h, zoom.rgba)
  }
  const extras: [string, ShotCase, number, boolean, number][] = [
    ['game-rot025-jet', CASES[3], -Math.PI / 2 + 0.25, false, 0],
    ['game-rot065-jet', CASES[3], -Math.PI / 2 + 0.65, false, 0],
    ['game-mirror-high', { name: 'mirror', lambda: -0.5, jet: 0 }, -Math.PI / 2, false, 0],
    ['game-fill-quiet', CASES[0], -Math.PI / 2, true, 0],
    ['game-fill-high', CASES[2], -Math.PI / 2 + 0.25, true, 0],
    ['game-quasar-wind-jet', { name: 'quasar', lambda: 1, jet: 1 }, -Math.PI / 2 + 0.25, false, 1],
  ]
  for (const [name, c, axis, fill, wind] of extras) {
    savePng(join(OUT, `${name}.png`), W, H, renderGame(hole, FRAME, c, stars, { time: 0.4, axis, fill, wind }, UP))
  }
  savePng(join(OUT, 'game-incl60-jet.png'), W, H, renderGame(hole, FRAME, CASES[3], stars, { time: 0.4, inclination: Math.PI / 3 }, UP))
  console.log(`wrote ${CASES.length * 4 + extras.length + 1} PNGs to ${OUT}`)
}

await main()
