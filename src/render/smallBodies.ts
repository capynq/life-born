import { systemOfStar } from '../systems'
import type { PlanetSpec, SystemSpec } from '../systems/types'
import { bayer } from './dither'
import { ART_SCALE } from '../config'
import { systemViewAlpha } from './camera'
import { lodGrow } from './closeup'
import type { Framebuffer } from './framebuffer'
import { planetRadiusPx } from './planetGeometry'
import { drawnPlanetPx } from './planetSize'
import { DWARF_LOOKS, LIGHT_TURNS, ROGUE_LIGHT, ROGUE_LOOKS, SPRITE_MAX_PX } from './star.constants'
import { blit, emptySprite, put, SpriteBook, type Sprite } from './starSprite'
import type { BodyView } from './view'

export type RogueKind = keyof typeof ROGUE_LOOKS

const ROGUE_KINDS: readonly RogueKind[] = ['rock', 'ice', 'gas']
const dwarfs = new SpriteBook()
const rogues = new SpriteBook()

export function dwarfLookOf(tempK: number): number {
  return DWARF_LOOKS.findIndex((look) => tempK >= look.from)
}

/* A white dwarf: a point with four short arms, white and blue when new, orange when old. */
export function dwarfSprite(look: number): Sprite {
  return dwarfs.get(look) ?? dwarfs.keep(look, bakeDwarf(look))
}

function bakeDwarf(look: number): Sprite {
  const { core, corner, arm, tip } = DWARF_LOOKS[look]
  const s = emptySprite(3)
  for (let y = -1; y <= 1; y++) {
    for (let x = -1; x <= 1; x++) {
      put(s, x, y, x !== 0 && y !== 0 ? corner : core)
    }
  }
  for (const [ink, at] of [[arm, 2], [tip, 3]]) {
    if (ink >= 0) {
      put(s, at, 0, ink)
      put(s, -at, 0, ink)
      put(s, 0, at, ink)
      put(s, 0, -at, ink)
    }
  }
  return s
}

/* What the world a lost one was is made of, from the system it left. */
export function rogueKindAt(worldSeed: number, sysId: number, index: number): RogueKind {
  return rogueKindOf(systemOfStar(worldSeed, sysId).planets[index])
}

type LostView = Pick<BodyView, 'sysId' | 'rogueIdx'>

/* A lost world and the system it left. */
interface LostWorld {
  kind: RogueKind
  system: Pick<SystemSpec, 'planets'>
  planet: PlanetSpec | undefined
}

const NOWHERE: LostWorld = { kind: 'rock', system: { planets: [] }, planet: undefined }
const LOST_KEPT = 512
const lost = new Map<number, LostWorld>()
let lostSeed = Number.NaN

function lostWorldOf(view: LostView, i: number, id: number, worldSeed: number): LostWorld {
  if (view.sysId === undefined || view.rogueIdx === undefined) {
    return NOWHERE
  }
  if (worldSeed !== lostSeed) {
    lost.clear()
    lostSeed = worldSeed
  }
  let held = lost.get(id)
  if (held === undefined) {
    const system = systemOfStar(worldSeed, view.sysId[i])
    const planet = system.planets[view.rogueIdx[i]]
    held = { kind: rogueKindOf(planet), system, planet }
    if (lost.size >= LOST_KEPT) {
      lost.clear()
    }
    lost.set(id, held)
  }
  return held
}

/* What a lost world of the map is made of. */
export function lostKindOf(view: LostView, i: number, id: number, worldSeed: number): RogueKind {
  return lostWorldOf(view, i, id, worldSeed).kind
}

/* The radius at `zoom` of the lost world `planet` of `system`: no smaller than it can be seen in the dark, and where systems are drawn a gas giant is as large as it was beside its star. */
export function lostPxOf(system: Pick<SystemSpec, 'planets'>, planet: PlanetSpec | undefined, zoom: number): number {
  const least = ROGUE_LOOKS[rogueKindOf(planet)].px * lodGrow(zoom)
  return planet?.composition === 'gasGiant' ? least + Math.max(0, drawnPlanetPx(system, planet, zoom) - least) * systemViewAlpha(zoom * ART_SCALE) : least
}

/* The radius a lost world of the map is drawn at. */
export function lostWorldPx(view: LostView, i: number, id: number, worldSeed: number, zoom: number): number {
  const { system, planet } = lostWorldOf(view, i, id, worldSeed)
  return lostPxOf(system, planet, zoom)
}

export function rogueKindOf(planet: Pick<PlanetSpec, 'composition'> | undefined): RogueKind {
  switch (planet?.composition) {
    case 'gasGiant':
    case 'iceGiant':
    case 'subNeptune':
    case 'hotJupiter':
      return 'gas'
    case 'icy':
      return 'ice'
    default:
      return 'rock'
  }
}

/* The size at Z0 a lost world's close-up grows from (lostPxOf). */
export function rogueBasePx(planet: Pick<PlanetSpec, 'composition' | 'radiusEarth'> | undefined): number {
  const least = ROGUE_LOOKS[rogueKindOf(planet)].px
  return planet?.composition === 'gasGiant' ? Math.max(least, planetRadiusPx(planet.radiusEarth)) : least
}

/* The pixels of a lost world of radius r between the bounds given, its lit edge toward `turn` of LIGHT_TURNS. */
function eachRoguePixel(kind: RogueKind, r: number, turn: number, x0: number, x1: number, y0: number, y1: number, set: (x: number, y: number, ink: number) => void): void {
  const toward = (turn / LIGHT_TURNS) * 2 * Math.PI
  const lx = Math.cos(toward) / r
  const ly = Math.sin(toward) / r
  const [rim, mid, body, dark] = ROGUE_LOOKS[kind].inks
  const n = Math.ceil(r)
  for (let y = Math.max(-n, y0); y <= Math.min(n, y1); y++) {
    const band = kind === 'gas' && Math.floor((y / r) * ROGUE_LIGHT.bands + 8) % 2 === 0
    for (let x = Math.max(-n, x0); x <= Math.min(n, x1); x++) {
      const d = Math.sqrt(x * x + y * y) / r
      if (d > 1) {
        continue
      }
      const lit = x * lx + y * ly + d * ROGUE_LIGHT.limb
      set(x, y, lit > ROGUE_LIGHT.edge ? rim : lit > ROGUE_LIGHT.day ? mid : band || (lit > ROGUE_LIGHT.dusk && bayer(x, y) < ROGUE_LIGHT.cover) ? body : dark)
    }
  }
}

function bakeRogue(kind: RogueKind, r: number, turn: number): Sprite {
  const s = emptySprite(Math.ceil(r))
  eachRoguePixel(kind, r, turn, -s.reach, s.reach, -s.reach, s.reach, (x, y, ink) => put(s, x, y, ink))
  return s
}

/* A dark ball with a thin lit edge toward `light` (a unit direction), tinted by what it is made of: a sprite on the map, painted straight to the screen past Z0. */
export function drawRogue(fb: Framebuffer, sx: number, sy: number, kind: RogueKind, r: number, light: { x: number; y: number }): void {
  if (sx + r < -1 || sy + r < -1 || sx - r > fb.width + 1 || sy - r > fb.height + 1) {
    return
  }
  const turn = Math.round((Math.atan2(light.y, light.x) / (2 * Math.PI)) * LIGHT_TURNS) & (LIGHT_TURNS - 1)
  if (r <= SPRITE_MAX_PX) {
    const halves = Math.round(r * 2)
    const key = (halves * ROGUE_KINDS.length + ROGUE_KINDS.indexOf(kind)) * LIGHT_TURNS + turn
    blit(fb, sx, sy, rogues.get(key) ?? rogues.keep(key, bakeRogue(kind, halves / 2, turn)))
    return
  }
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  eachRoguePixel(kind, r, turn, -cx, fb.width - 1 - cx, -cy, fb.height - 1 - cy, (x, y, ink) => {
    fb.pixels[(cy + y) * fb.width + cx + x] = ink
  })
}
