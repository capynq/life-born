import { describe, expect, test } from 'bun:test'
import { CloseHole } from '../src/render/closeHole'
import { B_CRIT, deflection, discCrossing, discView, INCLINATION, orbitTable, R_DISC_OUT, R_ISCO, redshift, type DiscHit } from '../src/render/closeHoleOrbit'
import { buildLens, einsteinRadius, LENS_DISTANCE } from '../src/render/closeHoleLens'
import { blankRay, refRedshift, traceRef, type RefView } from '../scripts/hole-ref/trace'

const SIZE = 24
const SCALE = SIZE / B_CRIT
const VIEW: RefView = { incl: INCLINATION, rIn: R_ISCO, rOut: R_DISC_OUT, jet: null }
const SKY: RefView = { incl: INCLINATION, rIn: 1e9, rOut: 1e9, jet: null }

function pickPixels(): [number, number][] {
  const t = new CloseHole().tableFor(SIZE)
  const groups: [number, number][][] = [[], [], [], [], []]
  for (let j = 0; j < t.h; j++) {
    for (let i = 0; i < t.w; i++) {
      const k = j * t.w + i
      const x = t.x0 + i
      const y = t.y0 + j
      const rho = Math.hypot(x + 0.5, y + 0.5)
      if (t.cover[k] === 1 && t.order[k] === 1) {
        groups[0].push([x, y])
      } else if (t.cover[k] === 1 && t.order[k] === 0 && y > 0 && y < SIZE) {
        groups[1].push([x, y])
      } else if (t.cover[k] === 1 && t.order[k] === 0 && y < -SIZE) {
        groups[2].push([x, y])
      } else if (t.cover[k] > 0 && t.cover[k] < 1) {
        groups[3].push([x, y])
      } else if (t.cover[k] === 0 && rho > SIZE + 0.5 && rho < SIZE + 6) {
        groups[4].push([x, y])
      }
    }
  }
  const counts = [6, 4, 4, 3, 3]
  const out: [number, number][] = []
  groups.forEach((g, n) => {
    for (let m = 0; m < counts[n]; m++) {
      out.push(g[Math.floor(((m + 0.5) * g.length) / counts[n])])
    }
  })
  return out
}

describe('hole close-up against a direct 3D geodesic trace', () => {
  /* Lensed images of order one and up squeeze the whole disc into a few tenths of M next to b_crit, where r moves about
     100 M per M of impact parameter, so they are held to 1% in r: well under a hundredth of a pixel on screen. */
  test('20 pixels: same image order, radius within 0.02 M (1% for lensed images), redshift within 0.1%', () => {
    const orbits = orbitTable()
    const view = discView(INCLINATION)
    const hit: DiscHit = { order: 0, r: 0, azimuth: 0, doppler: 0 }
    const ray = blankRay()
    const pixels = pickPixels()
    expect(pixels.length).toBe(20)
    let secondaries = 0
    for (const [x, y] of pixels) {
      const a = (x + 0.5) / SCALE
      const beta = -(y + 0.5) / SCALE
      const game = discCrossing(orbits, view, a, beta, hit)
      traceRef(VIEW, a, beta, ray)
      expect(game).toBe(ray.order >= 0)
      if (!game) {
        continue
      }
      expect(hit.order).toBe(ray.order)
      secondaries += hit.order === 1 ? 1 : 0
      expect(Math.abs(hit.r - ray.r)).toBeLessThan(hit.order === 0 ? 0.02 : 0.01 * ray.r)
      for (const sense of [1, -1]) {
        const g = redshift(hit.r, hit.doppler, sense)
        const gr = refRedshift(ray.r, ray.lz, sense)
        expect(Math.abs(g - gr) / gr).toBeLessThan(1e-3)
      }
    }
    expect(secondaries).toBeGreaterThanOrEqual(6)
  })

  test('the traced capture edge is b_crit and the deflection table matches the trace', () => {
    const ray = blankRay()
    let lo = 5
    let hi = 5.4
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2
      traceRef(SKY, m, 1e-4, ray)
      if (ray.captured) {
        lo = m
      } else {
        hi = m
      }
    }
    expect(Math.abs(lo - B_CRIT)).toBeLessThan(1e-4)
    for (const b of [5.3, 6, 8, 12, 20, 29, 40]) {
      traceRef(SKY, b, 0, ray)
      expect(Math.abs(deflection(b) - ray.deflection)).toBeLessThan(2e-3)
    }
  })

  test('the Einstein ring of the point-source lens falls where the traced deflection puts it', () => {
    const lens = buildLens(SIZE)
    const rhoE = einsteinRadius(lens)
    const ray = blankRay()
    traceRef(SKY, rhoE / SCALE, 0, ray)
    expect(Math.abs(rhoE - SCALE * LENS_DISTANCE * ray.deflection)).toBeLessThan(0.1)
  })
})
