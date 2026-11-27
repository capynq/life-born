import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { Camera } from '../src/render/camera'
import { DarkMatterLayer, haloProfile, nfwProjected } from '../src/render/dust'
import { benchHaloGlow, GLOW_HALOS } from '../src/bench/renderBench'

const SIZE = 200
const NO_BODIES = { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float32Array(0) }

function camera(zoom: number): Camera {
  const cam = new Camera()
  cam.setView(SIZE, SIZE)
  cam.zoom = zoom
  return cam
}

function litPixels(fb: Framebuffer): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let y = 0; y < fb.height; y++) {
    for (let x = 0; x < fb.width; x++) {
      if (fb.pixels[y * fb.width + x] !== 0) {
        out.push({ x, y })
      }
    }
  }
  return out
}

describe('halo profile', () => {
  test('the projected nfw surface is normalised at the scale radius and falls outward', () => {
    expect(nfwProjected(1)).toBeCloseTo(1 / 3, 9)
    expect(haloProfile(1)).toBeCloseTo(1, 9)
    expect(haloProfile(2)).toBeLessThan(haloProfile(1))
    expect(haloProfile(4)).toBeLessThan(haloProfile(2))
    expect(haloProfile(0)).toBeGreaterThan(0)
    expect(Number.isFinite(haloProfile(0))).toBe(true)
  })

  test('the central cusp is capped so the core stays a dithered tone, not a spike', () => {
    expect(haloProfile(1e-9)).toBeLessThanOrEqual(4)
  })
})

describe('dark-matter halo glow', () => {
  test('no halos draws nothing, the same as before the glow existed', () => {
    const fb = new Framebuffer(SIZE, SIZE)
    fb.clear(0)
    new DarkMatterLayer().draw(fb, NO_BODIES, camera(1))
    expect(litPixels(fb)).toEqual([])
    fb.clear(0)
    new DarkMatterLayer().draw(fb, NO_BODIES, camera(1), new Float32Array(0))
    expect(litPixels(fb)).toEqual([])
  })

  test('a halo glows around its centre inside its reach and nowhere beyond it', () => {
    const fb = new Framebuffer(SIZE, SIZE)
    fb.clear(0)
    const rt = 40
    const row = new Float32Array([1, 0, 0, 0, 6000, rt, 800, -1])
    new DarkMatterLayer().draw(fb, NO_BODIES, camera(1), row)
    const lit = litPixels(fb)
    expect(lit.length).toBeGreaterThan(20)
    const reach = Math.round(rt * 0.5)
    const centre = SIZE / 2
    for (const p of lit) {
      expect(Math.hypot(p.x - centre, p.y - centre)).toBeLessThanOrEqual(reach + 1)
    }
    const core = lit.filter((p) => Math.hypot(p.x - centre, p.y - centre) < reach / 2).length
    expect(core).toBeGreaterThan(lit.length / 4)
  })

  test('the glow is dithered rather than a flat disc: its density falls off with radius', () => {
    const fb = new Framebuffer(SIZE, SIZE)
    fb.clear(0)
    new DarkMatterLayer().draw(fb, NO_BODIES, camera(1), new Float32Array([1, 0, 0, 0, 6000, 40, 800, -1]))
    const centre = SIZE / 2
    const inner = litPixels(fb).filter((p) => Math.hypot(p.x - centre, p.y - centre) < 6).length / (Math.PI * 36)
    const outer = litPixels(fb).filter((p) => {
      const d = Math.hypot(p.x - centre, p.y - centre)
      return d > 14 && d < 19
    }).length / (Math.PI * (19 * 19 - 14 * 14))
    expect(inner).toBeGreaterThan(outer)
    expect(outer).toBeGreaterThan(0)
  })

  test('the glow bench row names the field, the zoom and r_t, and reports a timing', () => {
    const row = benchHaloGlow(4)
    expect(row.name).toContain(`${GLOW_HALOS} halos`)
    expect(row.name).toContain('zoom 0.35')
    expect(row.name).toContain('r_t 114')
    expect(Number.isFinite(row.median)).toBe(true)
    expect(row.median).toBeGreaterThanOrEqual(0)
    expect(row.iterations).toBe(4)
  })
})
