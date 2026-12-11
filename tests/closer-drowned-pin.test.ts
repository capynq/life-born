import { expect, test } from 'bun:test'
import { drawCloser, prepareCloser, resolveCloser } from '../src/render/closer/draw'
import { sampleCity } from '../src/render/closer/sample'
import { CAUSE, VIEW_H, VIEW_W } from '../src/render/closer/types'
import { hash32 } from '../src/sim/rng'

/* A drowned town's pixels, pinned over every family and era at three times of day, so the water layer can be made faster without changing a pixel. The pin was taken before the water mask was cached per scene. */
test('drowned ruins draw the same pixels', () => {
  const out = new Uint8Array(VIEW_W * VIEW_H * 4)
  let h = 0
  for (let f = 0; f < 5; f++) {
    for (let e = 0; e < 8; e++) {
      const city = sampleCity(f, e, e % 3, { cause: CAUSE.drowned, ruinAge: e % 2 ? 1e7 : 1e3 })
      const scene = prepareCloser(city)
      for (const t of [0, 1.3, 7.7]) {
        const pix = drawCloser(scene, city, t)
        for (let i = 0; i < pix.length; i++) {
          h = hash32(h, pix[i] + i)
        }
        resolveCloser(scene, city, 0.5, out)
        for (let i = 0; i < out.length; i += 7) {
          h = hash32(h, out[i])
        }
      }
    }
  }
  expect(h).toBe(1027287510)
})
