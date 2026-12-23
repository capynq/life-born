import { systemOfStar } from '../systems'
import type { PlanetSpec } from '../systems/types'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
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

const LOST_KEPT = 512
const lost = new Map<number, RogueKind>()
let lostSeed = Number.NaN

/* What a lost world of the map is made of. */
export function lostKindOf(view: LostView, i: number, id: number, worldSeed: number): RogueKind {
  if (worldSeed !== lostSeed) {
    lost.clear()
    lostSeed = worldSeed
  }
  let kind = lost.get(id)
  if (kind === undefined) {
    kind = view.sysId === undefined || view.rogueIdx === undefined ? 'rock' : rogueKindAt(worldSeed, view.sysId[i], view.rogueIdx[i])
    if (lost.size >= LOST_KEPT) {
      lost.clear()
    }
    lost.set(id, kind)
  }
  return kind
}

/* Its radius up to Z0. */
export function lostWorldPx(view: LostView, i: number, id: number, worldSeed: number): number {
  return ROGUE_LOOKS[lostKindOf(view, i, id, worldSeed)].px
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

/* A lost world's size up to Z0, where its close-up starts: no smaller than it can be seen in the dark. */
export function rogueBasePx(planet: Pick<PlanetSpec, 'composition'> | undefined): number {
  return ROGUE_LOOKS[rogueKindOf(planet)].px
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
export function drawRogue(fb: Framebuffer, sx: number, sy: number, kind: RogueKind, grow: number, light: { x: number; y: number }): void {
  const r = ROGUE_LOOKS[kind].px * grow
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
