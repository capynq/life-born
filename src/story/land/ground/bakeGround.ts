import { layGround } from '../../../render/closer/land/bareGround'
import { makeField, type Field } from '../../../render/closer/land/field'
import { lightPicture, stepsOf } from '../../../render/closer/light/lut'
import { NORMALS } from '../../../render/closer/light/normals'
import { crease, makePicture, takePicture } from '../../../render/closer/light/picture'
import { castShade } from '../../../render/closer/light/shadow'
import { sunAt } from '../../../render/closer/light/sun'
import { FAMILY, type CloserSite } from '../../../render/closer/types'
import { LAND_RUNG } from '../../../surface/lifeGate'
import type { Ground, GroundAsk, Stone } from './ground'
import { FORE, FRAME, SUN_UP } from './ground.constants'
import { groundWorldOf, isAirless, isMolten, isOpenWater, type GroundWorld } from './groundWorld'
import { mixInks } from './ink/inks'
import { markBy, placeBy, placesOf, type PlaceKind } from '../../grow/places'
import { hangOf, sunOver } from '../spot'
import { layRow } from '../view/layGround'
import { landingCell } from './shore'
import { siteAt } from './site'
import { layStones } from './stones'
import { layShelves, shoreDistances } from './tide'
import { WideLand } from './wideLand'
import { layWoods } from './woods'

/* Ground this far from the water is the last that life takes. */
const DRY_REACH = 260

const DRY_SHARE = 0.08

/* How soon life takes each cell: what is wet first, the rest in ragged patches. */
function soonOf(f: Field, land: WideLand, far: Float32Array, wet: Uint8Array): Uint8Array {
  const out = new Uint8Array(far.length)
  for (let o = 0; o < out.length; o++) {
    const i = o % f.w
    const x = i - FRAME.ox
    const y = ((o - i) / f.w - FRAME.oy) / FORE
    const n = land.noise.fbm(x / 34 + 17, y / 34 + 3) * 0.75 + land.noise.at(x / 5, y / 5 + 90) * 0.25
    const near = wet[o] > 0 ? 1 : 1 - Math.min(1, far[o] / DRY_REACH) * 0.7
    out[o] = Math.round(255 * Math.min(1, Math.max(0, (0.15 + n * 1.3) * near)))
  }
  return out
}

function light(f: Field, side: number, up: number): { tones: Uint16Array; cell: Int32Array } {
  const p = makePicture(FRAME.w, FRAME.h)
  takePicture(f, p)
  crease(f, p)
  const sun = sunAt(side, Math.min(SUN_UP.most, Math.max(SUN_UP.least, up)))
  const shade = new Int16Array(f.top.length)
  const steps = new Uint8Array(NORMALS)
  const tones = new Uint16Array(p.mat.length)
  castShade(f, sun, shade)
  stepsOf(sun, steps)
  lightPicture(f, p, shade, steps, new Uint8Array(p.mat.length), tones)
  return { tones, cell: p.cell }
}

/* A world with a puddle or two is still a dry one. */
function isDry(world: GroundWorld): boolean {
  let wet = 0
  world.surface.terrain.forEach((_, cell) => {
    wet += isOpenWater(world, cell) ? 1 : 0
  })
  return wet < world.surface.terrain.length * DRY_SHARE
}

/* A piece of a world before anything grows on it, with all that is known of it. */
export interface Bed {
  world: GroundWorld
  cell: number
  site: CloserSite
  land: WideLand
  f: Field
  /* The way to the shoreline, how deep one stands, and how soon life takes a cell. */
  far: Float32Array
  wet: Uint8Array
  soon: Uint8Array
  stones: Stone[]
  dry: boolean
  molten: boolean
  holds: PlaceKind | null
  side: number
  up: number
}

export function layBed({ prep, cell: asked, find, marks = false, home = null, light: way, time, turn }: Pick<GroundAsk, 'prep' | 'cell' | 'find' | 'marks' | 'home' | 'light' | 'time' | 'turn'>): Bed {
  const hang = hangOf(prep, way, time, turn)
  const world = groundWorldOf(prep, hang.season)
  const { cols } = world.surface
  const places = placesOf(world, prep)
  const cell = !find ? asked : ((marks ? markBy(places, asked, cols, home) : null) ?? home ?? landingCell(world, asked))
  const molten = world.surface.terrain.some((_, c) => isMolten(world.surface, c))
  const site = siteAt(world, cell)
  const land = new WideLand(site, FAMILY.riverstone)
  const f = makeField(FRAME)
  layGround(f, land)
  const far = shoreDistances(f.matTop, f.w)
  const wet = layShelves(f, land, far, molten)
  const soon = soonOf(f, land, far, wet)
  return { world, cell, site, land, f, far, wet, soon, stones: layStones(f, land, site.key), dry: isDry(world), molten, holds: placeBy(places, cell, cols, 0)?.kind ?? null, ...sunOver(hang, cell) }
}

/* The ground about a cell of a world: the game's own near ground, larger, with stones, woods and the way into the water. */
export function bakeGround(ask: Omit<GroundAsk, 'key'>): Ground {
  const { world, cell, site, land, f, far, wet, soon, stones, dry, molten, holds, side, up } = layBed(ask)
  if (world.rung >= LAND_RUNG) {
    layWoods(f, land, ask.ship)
  }
  for (let o = 0; o < wet.length; o++) {
    wet[o] = f.owner[o] === 0 ? wet[o] : 0
  }
  const inks = mixInks(world, site, dry, side, up)
  const { tones, cell: shown } = light(f, side, up)
  const ground: Ground = {
    w: FRAME.w, h: FRAME.h, rows: f.h, tones, cell: shown, ink: new Uint32Array(tones.length), bare: inks.bare, green: inks.green, top: f.top, wet,
    shore: Uint8Array.from(far, (d) => Math.min(255, Math.round(d * 2))), soon, spot: cell, sun: inks.way, dust: inks.dust,
    dry, airless: isAirless(world.surface), molten, stones, holds,
  }
  for (let row = 0; row < FRAME.h; row++) {
    layRow(ground, row, 0, FRAME.w, 0, [])
  }
  return ground
}
