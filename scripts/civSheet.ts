import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Bloom } from '../src/render/bloom'
import { composeRGBA } from '../src/render/compose'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { encodePNG } from '../src/render/png'
import { C } from '../src/render/palette'
import { axialTiltRad, generateClimate, generateSurface, planetSeed, samplePlanet } from '../src/surface'
import { CELL_NIGHT } from '../src/surface/biomes'
import { CIV_MODE, type CivLook } from '../src/surface/civLook'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { STAGE } from '../src/systems/civ/config'
import type { PlanetClass } from '../src/systems/types'

/* A contact sheet of civilisation globes (LB-9 C6): one row per world, one column per look. SET=stage (the home stages and the colony and ruin looks), SET=pattern (each home pattern at one stage), SET=hue (one stage over the hues). LIGHT=night turns the lit side away; LIGHT=dark paints the whole globe in its night colours. */
const out = process.argv[2] ?? 'out/civ-sheet.png'
const SET = process.env.SET ?? 'stage'
const R = Number(process.env.R ?? 21)
const SCALE = Number(process.env.SCALE ?? 3)
const HUE = Number(process.env.HUE ?? 3)
const STAGE_AT = Number(process.env.AT ?? STAGE.starfaring)
const COVER_AT = Number(process.env.COVER ?? 0.55)
const NIGHT = process.env.LIGHT === 'night'
const DARK = process.env.LIGHT === 'dark'
const ROT = Number(process.env.ROT ?? 1.2)
const WORLDS: { cls: PlanetClass; seed: number; tempK: number }[] = (process.env.WORLDS ?? 'temperate:11:288,ocean:2024:282,icy-ocean:7:150').split(',').map((w) => {
  const [cls, seed, t] = w.split(':')
  return { cls: cls as PlanetClass, seed: Number(seed), tempK: Number(t) }
})

interface Item {
  civ?: CivLook
  life: number
}

const look = (stage: number, cover: number, mode: number = CIV_MODE.calm, hue = HUE): CivLook => ({ stage, hue, cover, mode, ice: false, colony: false })
const NAMED_MODES = Object.entries(CIV_MODE)

function items(): Item[] {
  if (SET === 'pattern') {
    return NAMED_MODES.map(([, mode]) => ({ life: 7, civ: look(STAGE_AT, COVER_AT, mode) }))
  }
  if (SET === 'hue') {
    return Array.from({ length: 8 }, (_, k) => ({ life: 7, civ: look(STAGE_AT, COVER_AT, CIV_MODE.calm, k * 2) }))
  }
  return [
    { life: 7 },
    { life: 7, civ: look(STAGE.settled, 0.04) },
    { life: 7, civ: look(STAGE.settled, 0.14) },
    { life: 7, civ: look(STAGE.worldwide, 0.22) },
    { life: 7, civ: look(STAGE.worldwide, 0.42) },
    { life: 7, civ: look(STAGE.spacefaring, 0.5) },
    { life: 7, civ: look(STAGE.starfaring, 0.55) },
    { life: 7, civ: look(STAGE.inward, 0.55) },
    { life: 7, civ: { ...look(STAGE.starfaring, 0.1), colony: true } },
    { life: 7, civ: look(STAGE.ended, 0) },
  ]
}

const columns = items()
const cell = Math.ceil(2 * R * 1.16 + 6)
const width = cell * columns.length
const height = cell * WORLDS.length
const fb = new Framebuffer(width, height)
fb.clear(C.void)
WORLDS.forEach((w, row) => {
  const planet = samplePlanet(w.cls, w.seed)
  const seed = planetSeed(w.seed, 0)
  const surface = generateSurface(planet, w.cls, seed)
  const tilt = axialTiltRad(seed)
  columns.forEach((item, col) => {
    const lit = generateClimate(surface, planet, w.tempK, 0, tilt, { ...NEUTRAL_LOOK, life: item.life, ...(item.civ === undefined ? {} : { civ: item.civ }) })
    const night = lit.night ?? CELL_NIGHT
    const climate = DARK ? { ...lit, ramp: Uint8Array.from({ length: night.length * 4 }, (_, k) => night[k >> 2]) } : lit
    drawGlobe(fb, fb.emissive, col * cell + cell / 2, row * cell + cell / 2, R, surface, { rotation: ROT, lightDir: { x: NIGHT ? 1 : -1, y: -0.2 }, axialTilt: tilt, clouds: false, gameTime: 0 }, climate)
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
