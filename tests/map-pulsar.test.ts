import { describe, expect, test } from 'bun:test'
import { NS_RADIUS_PX, selfTarget } from '../src/render/closeSelfSize'
import { Framebuffer } from '../src/render/framebuffer'
import { neutronAxis, neutronPhase, drawNeutronStar } from '../src/render/neutronStar'
import type { NeutronShown } from '../src/render/remnantBook'
import { neutronBoundPx, neutronParts, type NeutronFacts } from '../src/render/remnantLook'
import { lightSwings, meanLight } from './helpers/lightSwing'

const W = 480
const H = 300
const PULSAR: NeutronFacts = { mass: 4.2, age: 30, progenitor: 30, pulsar: true, beam: 1, periodS: 0.2, sense: 1 }
const VERSIONS: Record<string, NeutronFacts> = {
  newborn: { ...PULSAR, age: 1 },
  pulsar: PULSAR,
  spunUp: { ...PULSAR, mass: 5, periodS: 0.002 },
  magnetar: { ...PULSAR, progenitor: 60 },
  quiet: { ...PULSAR, pulsar: false, beam: 0, age: 150 },
  old: { ...PULSAR, pulsar: false, beam: 0, age: 1200 },
}

const shownOf = (f: NeutronFacts, phase = 1): NeutronShown => ({ ...neutronParts(f), phase })

function draw(f: NeutronFacts, r: number, phase = 1, time = 1.3, axis = -1.9, cx = W / 2, cy = H / 2): Framebuffer {
  const fb = new Framebuffer(W, H)
  drawNeutronStar(fb, cx, cy, r, axis, shownOf(f, phase), time)
  return fb
}

function lit(fb: Framebuffer): number {
  let n = 0
  for (const c of fb.pixels) {
    n += c !== 0 ? 1 : 0
  }
  return n
}

function reach(fb: Framebuffer): number {
  let far = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (fb.pixels[y * W + x] !== 0) {
        far = Math.max(far, Math.hypot(x + 0.5 - W / 2, y + 0.5 - H / 2))
      }
    }
  }
  return far
}

describe('a neutron star at every size', () => {
  test('a star is drawn the same whatever star was drawn before it, over the size where its hoops are worked out another way', () => {
    for (const r of [1, 3.9, 4, 4.1, 14]) {
      const alone = draw(VERSIONS.newborn, r).pixels
      draw({ ...VERSIONS.newborn, age: 2 }, r < 4 ? 14 : 1, 2.2, 7.7, -1.2)
      expect(draw(VERSIONS.newborn, r).pixels).toEqual(alone)
    }
  })

  test('nothing is drawn past the bound it is culled by', () => {
    for (const f of Object.values(VERSIONS)) {
      for (const r of [1, 3, 6, 10]) {
        for (let k = 0; k < 8; k++) {
          expect(reach(draw(f, r, k * 0.8, k * 0.9, k * 0.4))).toBeLessThanOrEqual(neutronBoundPx(r, shownOf(f)))
        }
      }
    }
  })

  test('off the frame by its bound it draws nothing, half off the frame it stays inside the buffer', () => {
    for (const f of Object.values(VERSIONS)) {
      expect(lit(draw(f, 6, 1, 1, -1.9, -neutronBoundPx(6, shownOf(f)) - 1, 50))).toBe(0)
      expect(draw(f, 14, 1, 1, -1.9, 3, H - 2).pixels.length).toBe(W * H)
    }
  })

  test('on the map a cold one is a small dim point, a pulsar a readable light', () => {
    expect(lit(draw(VERSIONS.old, 1))).toBeLessThanOrEqual(6)
    expect(lit(draw(VERSIONS.old, 1))).toBeGreaterThan(0)
    expect(lit(draw(PULSAR, 1))).toBeGreaterThan(3 * lit(draw(VERSIONS.old, 1)))
  })

  test('growing from a map dot to the deepest close-up never doubles or halves what is drawn', () => {
    for (const [name, f] of Object.entries(VERSIONS)) {
      let last = lit(draw(f, 1))
      for (let r = 1.0625; r <= 28; r *= 1.0625) {
        const now = lit(draw(f, r))
        expect(`${name} ${now / last < 2 && now / last > 0.5}`).toBe(`${name} true`)
        last = now
      }
    }
  })

  test('the close-up target is 14 px, twice that deep in, from one pixel on the map', () => {
    const target = selfTarget({ kind: 'neutron', giant: false, protostar: false, disc: null, mass: 4.2 })
    expect(target).toMatchObject({ basePx: 1, fixedPx: 14, deepPx: 28 })
    expect(NS_RADIUS_PX).toBe(14)
  })
})

describe('a neutron star moves calmly', () => {
  test('the same facts, turn and time give the same picture, and another star another axis and turn', () => {
    for (const f of Object.values(VERSIONS)) {
      expect(Buffer.compare(Buffer.from(draw(f, 9).pixels), Buffer.from(draw(f, 9).pixels))).toBe(0)
    }
    expect(neutronAxis(5)).toBe(neutronAxis(5))
    expect(neutronAxis(5)).not.toBe(neutronAxis(6))
    expect(neutronPhase(5)).not.toBe(neutronPhase(6))
  })

  test('over a turn the light of the whole view swings at most twice, and by little: no strobe', () => {
    const frames = 90
    for (const f of Object.values(VERSIONS)) {
      const light: number[] = []
      for (let k = 0; k < frames; k++) {
        light.push(meanLight(draw(f, 14, (k / frames) * 2 * Math.PI, (k / frames) * 3)))
      }
      expect(lightSwings(light)).toBeLessThanOrEqual(3)
      expect(Math.max(...light) - Math.min(...light)).toBeLessThan(0.03)
      for (let k = 1; k < frames; k++) {
        expect(Math.abs(light[k] - light[k - 1])).toBeLessThan(0.004)
      }
    }
  })

  test('the largest of them draws in under 3 ms median at the close-up size', () => {
    for (const f of Object.values(VERSIONS)) {
      const fb = new Framebuffer(W, H)
      const times: number[] = []
      for (let k = 0; k < 80; k++) {
        const t0 = performance.now()
        drawNeutronStar(fb, W / 2, H / 2, 14, -1.9, shownOf(f, k * 0.05), k / 60)
        if (k >= 20) {
          times.push(performance.now() - t0)
        }
      }
      expect(times.sort((a, b) => a - b)[times.length >> 1]).toBeLessThan(3)
    }
  })
})
