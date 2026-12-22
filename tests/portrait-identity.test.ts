import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { Bloom } from '../src/render/bloom'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { PortraitSurface, portraitLightInto, portraitRotation } from '../src/ui/portrait'
import { axialTiltRad, planetSeed, representativeTempK, samplePlanet, SAMPLE_CLASSES } from '../src/surface'

const TAU = 2 * Math.PI
const PINNED = '938ad721fb2c435292503e2a015c0581783fa10cd2c728ec0a7175a423a98c02'
const CENTER = 24
const RADIUS = 21
const STAR_SEED = 101
const TIMES = [0, 37.3]
const ANGLES = [0, 2.9]

describe('card portrait at r = 21', () => {
  test('renders byte-identical output to the reference digest', () => {
    const all = createHash('sha256')
    for (const cls of SAMPLE_CLASSES) {
      const planetIndex = SAMPLE_CLASSES.indexOf(cls) % 7
      const seed = planetSeed(STAR_SEED, planetIndex)
      const planet = samplePlanet(cls, seed)
      planet.period = 90 + (seed % 50)
      planet.m0 = (seed % 628) / 100
      const tilt = axialTiltRad(seed)
      for (const gameTime of TIMES) {
        for (const angle of ANGLES) {
          const slot = new PortraitSurface()
          const phase = gameTime / planet.period + planet.m0 / TAU
          const season = phase - Math.floor(phase)
          const surface = slot.select(planet, cls, STAR_SEED, planetIndex, representativeTempK(cls), season, tilt)
          const light = portraitLightInto({ x: 0, y: 0 }, { dx: Math.cos(angle), dy: Math.sin(angle) })
          const fb = new Framebuffer(48, 48)
          const bloom = new Bloom(4)
          fb.clear(C.void)
          drawGlobe(
            fb,
            fb.emissive,
            CENTER,
            CENTER,
            RADIUS,
            surface,
            {
              rotation: portraitRotation(gameTime, slot.day),
              lightDir: { x: light.x, y: light.y },
              clouds: true,
              gameTime,
              dayLength: slot.day,
              axialTilt: tilt,
              season,
            },
            slot.climateMap ?? undefined,
          )
          bloom.process(fb, 1)
          all.update(fb.pixels)
          all.update(new Uint8Array(fb.emissive.buffer, fb.emissive.byteOffset, fb.emissive.byteLength))
          all.update(bloom.rgba)
        }
      }
    }
    expect(all.digest('hex')).toBe(PINNED)
  })
})
