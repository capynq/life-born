import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Bloom } from '../src/render/bloom'
import { composeRGBA } from '../src/render/compose'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { encodePNG } from '../src/render/png'
import { C } from '../src/render/palette'
import { axialTiltRad, generateClimate, generateSurface, planetSeed, samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import type { PlanetClass } from '../src/systems/types'

const out = process.argv[2] ?? 'out/life-sheet.png'
const R = Number(process.env.R ?? 21)
const SCALE = Number(process.env.SCALE ?? 3)
const RUNGS = (process.env.RUNGS ?? '0,1,2,3,4,5,6,7').split(',').map(Number)
const WORLDS: { cls: PlanetClass; seed: number; tempK: number }[] = (process.env.WORLDS ?? 'temperate:11:288,ocean:2024:282,icy-ocean:7:150,icy-ocean:99:140').split(',').map((w) => {
  const [cls, seed, t] = w.split(':')
  return { cls: cls as PlanetClass, seed: Number(seed), tempK: Number(t) }
})
const ROT = Number(process.env.ROT ?? 1.2)
const cell = Math.ceil(2 * R + 6)
const width = cell * RUNGS.length
const height = cell * WORLDS.length
const fb = new Framebuffer(width, height)
fb.clear(C.void)
WORLDS.forEach((w, row) => {
  const planet = samplePlanet(w.cls, w.seed)
  const seed = planetSeed(w.seed, 0)
  const surface = generateSurface(planet, w.cls, seed)
  const tilt = axialTiltRad(seed)
  RUNGS.forEach((rung, col) => {
    const climate = generateClimate(surface, planet, w.tempK, 0, tilt, { ...NEUTRAL_LOOK, life: rung })
    drawGlobe(fb, fb.emissive, col * cell + cell / 2, row * cell + cell / 2, R, surface, { rotation: ROT, lightDir: { x: -1, y: -0.2 }, axialTilt: tilt, clouds: false }, climate)
  })
})
const bloom = new Bloom(4)
bloom.process(fb, 1)
const rgba = composeRGBA(fb, bloom, 1)
const W = width * SCALE
const H = height * SCALE
const big = new Uint8Array(W * H * 4)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const s = (Math.floor(y / SCALE) * width + Math.floor(x / SCALE)) * 4
  const d = (y * W + x) * 4
  big[d] = rgba[s]; big[d + 1] = rgba[s + 1]; big[d + 2] = rgba[s + 2]; big[d + 3] = 255
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, encodePNG(W, H, big))
console.log(`wrote ${out} ${W}x${H}`)
