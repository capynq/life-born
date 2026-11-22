import { describe, expect, test } from 'bun:test'
import { CloseHole, DEFAULT_AXIS, type HoleLook } from '../src/render/closeHole'
import { B_CRIT, bracket, INCLINATION, N_PHI, orbitTable } from '../src/render/closeHoleOrbit'
import { blankBent, bendInto, buildLens, einsteinRadius } from '../src/render/closeHoleLens'
import { HOT_RAMP, RING_QUIET } from '../src/render/closeHoleShade'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'

const W = 320
const H = 180
const CX = 160
const CY = 90
const SIZE = 24
const SCALE = SIZE / B_CRIT
const AXES = [DEFAULT_AXIS, DEFAULT_AXIS + 0.25, DEFAULT_AXIS + 0.65, DEFAULT_AXIS + 1.3]

function render(hole: CloseHole, look: Partial<HoleLook>, ground: number = C.void): Framebuffer {
  const fb = new Framebuffer(W, H)
  fb.clear(ground)
  hole.draw(fb, null, { cx: CX, cy: CY, shadowPx: SIZE, lambda: 0, time: 0.4, ...look })
  return fb
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

function fateAt(b: number): number {
  const t = orbitTable()
  const k = bracket(t, b)
  const near = Math.abs(t.b[k + 1] - b) < Math.abs(t.b[k] - b) ? k + 1 : k
  const last = t.u[near * N_PHI + N_PHI - 1]
  return last > 1 ? 1 : last < -0.5 ? -1 : 0
}

function integratedEdge(): number {
  const t = orbitTable()
  let captured = 0
  let escaped = Infinity
  for (let k = 0; k < t.b.length; k++) {
    const last = t.u[k * N_PHI + N_PHI - 1]
    if (last > 1) {
      captured = Math.max(captured, t.b[k])
    } else if (last < -0.5) {
      escaped = Math.min(escaped, t.b[k])
    }
  }
  expect(escaped - captured).toBeLessThan(0.1)
  return (captured + escaped) / 2
}

describe('hole close-up geometry', () => {
  test('integrated photon orbits are captured inside b_crit = 3 sqrt 3 M (2.6 r_s) and escape outside', () => {
    expect(B_CRIT / 2).toBeCloseTo(2.598, 3)
    expect(fateAt(B_CRIT - 0.05)).toBe(1)
    expect(fateAt(B_CRIT + 0.05)).toBe(-1)
    expect(fateAt(3)).toBe(1)
    expect(fateAt(8)).toBe(-1)
    expect(Math.abs(integratedEdge() - B_CRIT)).toBeLessThan(0.05)
  })

  test('the drawn shadow edge sits on the integrated capture edge within one pixel', () => {
    const hole = new CloseHole()
    const fb = render(hole, {}, C.deep)
    const edges: number[] = []
    for (let k = 0; k < 64; k++) {
      const a = (2 * Math.PI * k) / 64
      let r = 0
      while (fb.pixels[Math.floor(CY + r * Math.sin(a)) * W + Math.floor(CX + r * Math.cos(a))] === C.void) {
        r += 0.25
      }
      const x = Math.floor(CX + r * Math.cos(a))
      const y = Math.floor(CY + r * Math.sin(a))
      edges.push(Math.hypot(x + 0.5 - CX, y + 0.5 - CY))
    }
    const integrated = integratedEdge() * SCALE
    for (const e of edges) {
      expect(Math.abs(e - integrated)).toBeLessThanOrEqual(1)
    }
    expect(Math.abs(median(edges) - integrated)).toBeLessThan(0.75)
  })

  test('the quiet photon ring is one unbroken pixel loop at any axis angle', () => {
    const hole = new CloseHole()
    for (const axis of AXES) {
      const fb = render(hole, { axis })
      const ring: number[] = []
      for (let i = 0; i < W * H; i++) {
        if (fb.pixels[i] === RING_QUIET) {
          ring.push(i)
        }
      }
      expect(ring.length).toBeGreaterThan(2 * Math.PI * SIZE * 0.9)
      const on = new Set(ring)
      const neighbours = (i: number): number[] => {
        const out: number[] = []
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if ((dx !== 0 || dy !== 0) && on.has(i + dy * W + dx)) {
              out.push(i + dy * W + dx)
            }
          }
        }
        return out
      }
      for (const i of ring) {
        expect(neighbours(i).length).toBeGreaterThanOrEqual(2)
      }
      const seen = new Set([ring[0]])
      const queue = [ring[0]]
      while (queue.length > 0) {
        for (const n of neighbours(queue.pop() as number)) {
          if (!seen.has(n)) {
            seen.add(n)
            queue.push(n)
          }
        }
      }
      expect(seen.size).toBe(ring.length)
    }
  })

  test('feeding, every ring pixel stays lit: by the ring itself or by the direct image passing in front', () => {
    const hole = new CloseHole()
    for (const axis of AXES) {
      const fb = render(hole, { axis, lambda: 0.5 })
      let dark = 0
      for (let y = CY - SIZE - 2; y <= CY + SIZE + 2; y++) {
        for (let x = CX - SIZE - 2; x <= CX + SIZE + 2; x++) {
          const rho = Math.hypot(x + 0.5 - CX, y + 0.5 - CY)
          if (Math.abs(rho - SIZE) <= 0.5 && fb.pixels[y * W + x] === C.void) {
            dark++
          }
        }
      }
      expect(dark).toBe(0)
    }
  })

  test('the table is mirror-symmetric and only the Doppler term breaks it', () => {
    const t = new CloseHole().tableFor(SIZE)
    expect(t.x0 + t.w).toBe(-t.x0)
    let left = 0
    let right = 0
    for (let j = 0; j < t.h; j++) {
      for (let i = 0; i < t.w; i++) {
        const k = j * t.w + i
        const m = j * t.w + (t.w - 1 - i)
        expect(t.cover[k]).toBe(t.cover[m])
        if (t.cover[k] === 0) {
          continue
        }
        expect(t.order[k]).toBe(t.order[m])
        expect(Math.abs(t.rMid[k] - t.rMid[m])).toBeLessThan(1e-4)
        expect(Math.abs(t.logP[k] - t.logM[m])).toBeLessThan(1e-4)
        const light = t.cover[k] * Math.pow(10, t.logP[k])
        if (t.x0 + i + 0.5 < 0) {
          left += light
        } else {
          right += light
        }
      }
    }
    expect(left / right).toBeGreaterThan(3)
  })

  test('band in front, far side over the top, a fainter arc underneath', () => {
    const t = new CloseHole().tableFor(SIZE)
    const column = (y: number): number => (y - t.y0) * t.w + (-t.x0)
    const lit = (y: number): boolean => y >= t.y0 && y < t.y0 + t.h && t.cover[column(y)] > 0
    let band = 0
    let hump = 0
    let arc = 0
    let humpLight = 0
    let arcLight = 0
    for (let y = t.y0; y < t.y0 + t.h; y++) {
      if (!lit(y)) {
        continue
      }
      const k = column(y)
      const light = t.cover[k] * Math.pow(10, t.logP[k])
      if (y > 0 && y < SIZE && t.order[k] === 0) {
        band++
      } else if (y < -SIZE - 1 && t.order[k] === 0) {
        hump++
        humpLight += light
      } else if (y > SIZE + 1 && t.order[k] === 1) {
        arc++
        arcLight += light
      }
    }
    expect(band).toBeGreaterThan(5)
    expect(hump).toBeGreaterThan(5)
    expect(arc).toBeGreaterThan(3)
    expect(lit(-SIZE - 2)).toBe(false)
    expect(arcLight).toBeLessThan(humpLight)
    expect(lit(-1)).toBe(false)
  })

  test('the back jet hides behind the direct image and shows over the secondary; the front jet crosses the hump', () => {
    const hole = new CloseHole()
    const t = hole.tableFor(SIZE)
    const plain = render(hole, { lambda: 0.5 })
    const jet = render(hole, { lambda: 0.5, jet: 1 })
    let backOverDirect = 0
    let backOverSecondary = 0
    let frontOverHump = 0
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const o = y * W + x
        if (plain.pixels[o] === jet.pixels[o]) {
          continue
        }
        const i = x - CX - t.x0
        const j = y - CY - t.y0
        if (i < 0 || j < 0 || i >= t.w || j >= t.h || t.cover[j * t.w + i] === 0) {
          continue
        }
        const order = t.order[j * t.w + i]
        if (y > CY && order === 0) {
          backOverDirect++
        } else if (y > CY && order > 0) {
          backOverSecondary++
        } else if (y < CY - SIZE && order === 0) {
          frontOverHump++
        }
      }
    }
    expect(backOverDirect).toBe(0)
    expect(backOverSecondary).toBeGreaterThan(0)
    expect(frontOverHump).toBeGreaterThan(0)
  })

  test('seen from 60 degrees the back jet passes behind the direct image of the disc', () => {
    const hole = new CloseHole()
    const inclination = Math.PI / 3
    const t = hole.tableFor(SIZE, inclination)
    const sky = render(hole, { inclination })
    const skyJet = render(hole, { inclination, jet: 1 })
    const disc = render(hole, { inclination, lambda: 0.5 })
    const discJet = render(hole, { inclination, lambda: 0.5, jet: 1 })
    const hot = new Set<number>(HOT_RAMP)
    let hidden = 0
    for (let y = CY + 1; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const o = y * W + x
        const i = x - CX - t.x0
        const j = y - CY - t.y0
        if (sky.pixels[o] === skyJet.pixels[o] || i < 0 || j < 0 || i >= t.w || j >= t.h) {
          continue
        }
        if (t.order[j * t.w + i] === 0 && t.cover[j * t.w + i] > 0 && hot.has(disc.pixels[o])) {
          expect(discJet.pixels[o]).toBe(disc.pixels[o])
          hidden++
        }
      }
    }
    expect(hidden).toBeGreaterThan(10)
  })

  test('lensed point sources: one image outside the Einstein ring, one inside on the far side', () => {
    const lens = buildLens(SIZE)
    const rhoE = einsteinRadius(lens)
    expect(rhoE).toBeGreaterThan(SIZE * 1.5)
    const b = blankBent()
    for (const y of [2, 10, 30, 80, 200]) {
      bendInto(lens, y, 0, b)
      expect(b.x0).toBeGreaterThan(rhoE)
      expect(b.x0).toBeGreaterThan(y)
      expect(b.x1).toBeLessThan(-SIZE)
      expect(b.x1).toBeGreaterThan(-rhoE)
      expect(b.gain1).toBeLessThan(b.gain0)
    }
    bendInto(lens, 400, 0, b)
    expect(b.x0 - 400).toBeLessThan((1.2 * rhoE * rhoE) / 400)
    bendInto(lens, 0.5, 0, b)
    expect(b.arc0).toBeGreaterThan(20)
  })
})

describe('hole close-up robustness', () => {
  test('draws at every size from 1 to 32 px and half off the frame edge without leaving the buffer', () => {
    const hole = new CloseHole()
    for (let size = 1; size <= 32; size += 3) {
      for (const [cx, cy] of [[CX, CY], [2, 3], [W - 1, H - 2], [-20, CY]]) {
        const fb = new Framebuffer(W, H)
        fb.clear(C.deep)
        hole.view({ cx, cy, shadowPx: size })
        hole.plotStar(fb, cx + 5, cy - 7, C.white)
        hole.draw(fb, null, { cx, cy, shadowPx: size, lambda: 0.4, jet: 1, wind: 1, time: 3, axis: 1.1 })
        expect(fb.pixels.length).toBe(W * H)
        expect(Number.isFinite(fb.emissive.reduce((a, b) => a + b, 0))).toBe(true)
      }
    }
    expect(hole.stats.builds).toBeGreaterThan(5)
  })
})

describe('hole close-up cost', () => {
  test('a 24 px hole, feeding with jets on a turned axis, draws in under 2 ms median', () => {
    const hole = new CloseHole()
    const fb = new Framebuffer(640, 360)
    const look = { cx: 320, cy: 180, shadowPx: SIZE, lambda: 0.5, jet: 1, axis: DEFAULT_AXIS + 0.65, time: 0 }
    hole.view(look)
    const times: number[] = []
    for (let i = 0; i < 220; i++) {
      fb.clear(C.void)
      look.time = i / 60
      const t0 = performance.now()
      hole.draw(fb, null, look)
      if (i >= 20) {
        times.push(performance.now() - t0)
      }
    }
    const med = median(times)
    console.log(`hole 24 px feeding + jets median ${med.toFixed(3)} ms`)
    expect(med).toBeLessThan(2)
  })

  test('bending 900 background points takes under 1 ms median, and a size builds in under 150 ms', () => {
    const hole = new CloseHole()
    const t0 = performance.now()
    hole.view({ cx: 320, cy: 180, shadowPx: SIZE, inclination: INCLINATION })
    const build = performance.now() - t0
    console.log(`hole table + lens build at 24 px ${build.toFixed(1)} ms`)
    expect(build).toBeLessThan(150)
    const times: number[] = []
    for (let r = 0; r < 60; r++) {
      const t1 = performance.now()
      for (let k = 0; k < 900; k++) {
        hole.bendPoint((k * 37) % 640, (k * 53) % 360)
      }
      times.push(performance.now() - t1)
    }
    expect(median(times)).toBeLessThan(1)
  })
})
