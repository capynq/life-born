import { strollFrom } from '../../hands/yard/scraps'
import { layGround } from '../../../render/closer/land/bareGround'
import { makeField, type Field } from '../../../render/closer/land/field'
import { lightPicture, MAT_AT, stepsOf } from '../../../render/closer/light/lut'
import { NORMALS } from '../../../render/closer/light/normals'
import { crease, makePicture, takePicture } from '../../../render/closer/light/picture'
import { castShade } from '../../../render/closer/light/shadow'
import { sunAt } from '../../../render/closer/light/sun'
import { FAMILY, type CloserSite } from '../../../render/closer/types'
import { LAND_RUNG } from '../../../surface/lifeGate'
import type { Ground, GroundAsk, Stone, Tree } from './ground'
import { DOOR_LIGHT, DRY_SHARE, FORE, FRAME, SOON, SUN_UP } from './ground.constants'
import { groundWorldOf, isAirless, isMolten, isPool, isOpenWater, type GroundWorld } from './groundWorld'
import { mixInks } from './ink/inks'
import { markBy, placeBy, placesOf, type PlaceKind } from '../../grow/places'
import { hangOf, sunOver } from '../spot'
import { layRow } from '../view/layGround'
import { landingCell } from './shore'
import { siteAt } from './site'
import { placeFor } from '../edge/place'
import { barredBy } from '../edge/lots'
import { cornerOf, middleOf, realCell } from '../edge/spots'
import type { Cell } from '../here'
import { layStones } from './stones'
import { layShelves, shoreDistances } from './tide'
import { WideLand } from './wideLand'
import { layWoods } from './woods'
import { layVillages, raiseVillages, type Laid, type Taken } from '../../village/lay/layVillages'
import { openDoors } from '../../village/lay/raise'
import { inkOfPeople } from '../../village/dyes'
import type { Rooted } from '../../village/village'
import { layWaters } from '../../river/keep/layWaters'
import type { Held, KeptRiver } from '../../river/keep/course'
import { isSeen, seenFrom } from '../../river/keep/seenFrom'
import { deepen } from '../../yonder/ground/deepen'
import { layIslets } from '../../yonder/ground/islets'
import { CleftPlan } from '../../yonder/ground/cleftPlan'
import { raiseDry } from '../../yonder/ground/dryLand'
import { layCleft } from '../../yonder/ground/layCleft'
import type { Islet, Yonder } from '../../yonder/yonder'

/* How soon life takes each cell: what is wet first, the rest in ragged patches. */
function soonOf(f: Field, land: WideLand, far: Float32Array, wet: Uint8Array): Uint8Array {
  const { reach, late, patch, fine, grain, least, more } = SOON
  const out = new Uint8Array(far.length)
  for (let o = 0; o < out.length; o++) {
    const i = o % f.w
    const x = i - f.frame.ox
    const y = ((o - i) / f.w - f.frame.oy) / FORE
    const u = land.grain.x(x, y)
    const v = land.grain.y(x, y)
    const n = land.noise.fbm(u / patch + 17, v / patch + 3) * (1 - grain) + land.noise.at(u / fine, v / fine + 90) * grain
    const near = wet[o] > 0 ? 1 : 1 - Math.min(1, far[o] / reach) * late
    out[o] = Math.round(255 * Math.min(1, Math.max(0, (least + n * more) * near)))
  }
  return out
}

function light(f: Field, side: number, up: number): { tones: Uint16Array; cell: Int32Array } {
  const p = makePicture(FRAME.w, FRAME.h)
  takePicture(f, p)
  crease(f, p)
  deepen(p)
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

/* How deep one stands in the sea, and the way to its shoreline. */
interface Sea {
  wet: Uint8Array
  far: Float32Array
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
  /* The sea as it lay before any river and lake: only it has a tide. */
  sea: Sea
  /* The villages that stand on it, and what they keep free. */
  villages: Laid
  stones: Stone[]
  dry: boolean
  molten: boolean
  /* The cleft and what lies about it, where there is one. */
  yonder: Yonder | null
  plan: CleftPlan | null
  isles: Islet[]
  lake: Held | null
  holds: PlaceKind | null
  /* Where its corner lies in the picture of its whole world. */
  at: Cell
  side: number
  up: number
}

/* Whoever comes back finds the villages by the water as he left them, from the ground they were last seen on first. */
function homesAt(cell: number, known: readonly Rooted[], rivers: readonly KeptRiver[]): readonly Rooted[] {
  const own = rivers.filter((k) => k.spot === cell)
  const all = [...own, ...rivers.filter((k) => k.spot !== cell)].flatMap((k) => k.homes ?? [])
  return [...known, ...all.filter((k, n) => all.findIndex((q) => q.id === k.id) === n && known.every((q) => q.id !== k.id))]
}

export function layBed({ prep, cell: asked, find, marks = false, home = null, people, light: way, time, turn, known = [], stood = null, given, yonder: ask, rivers: all = [], isle: at0, worked = [], before = [], sun = null, whole = true }: Omit<GroundAsk, 'key' | 'ship'> & { whole?: boolean }): Bed {
  const hang = hangOf(prep, way, time, turn)
  const world = groundWorldOf(prep, hang.season)
  const { cols } = world.surface
  const places = placesOf(world, prep)
  const cell = !find ? asked : ((marks ? markBy(places, asked, cols, home) : null) ?? home ?? landingCell(world, asked))
  const isle = at0 === undefined ? cell : at0
  const real = realCell(cell)
  const rivers = seenFrom(all, cell)
  /* The cleft runs through one ground of its world only. */
  const yonder = find && home !== null && cell !== home ? undefined : ask
  const molten = world.surface.terrain.some((_, c) => isMolten(world.surface, c))
  const site = siteAt(world, cell)
  const at = cornerOf(cell)
  /* Its places are the world's own, so the next ground goes on where this one ends. */
  const land = new WideLand(site, FAMILY.riverstone, placeFor(world, cell, isle, worked))
  const f = makeField({ ...FRAME, ox: FRAME.ox - at.col, oy: FRAME.oy - at.row })
  layGround(f, land)
  const plan = yonder === undefined ? null : new CleftPlan(yonder, site.key, land.noise)
  const inside = plan?.everywhere(f.w, f.h) ?? null
  if (plan !== null && inside !== null) {
    raiseDry(f, plan, inside)
  }
  const open = shoreDistances(f.matTop, f.w)
  const barred = barredBy(before)
  const isles = molten || yonder !== undefined ? [] : layIslets(f, land.noise, open, site.key, barred)
  const far = isles.length === 0 ? open : shoreDistances(f.matTop, f.w)
  const wet = layShelves(f, land, far, molten)
  const sea = { wet: wet.slice(), far: far.slice() }
  const dry = isDry(world)
  const waters = layWaters({ f, far, wet, bears: world.rung > 0 }, { rivers, lakes: plan !== null || molten || isAirless(world.surface) ? 'none' : dry ? 'ice' : 'any', key: site.key, noise: land.noise, whole, barred })
  const soon = soonOf(f, land, far, wet)
  const cleft = plan === null || inside === null ? null : layCleft(f, plan, inside, soon, wet)
  const lie = { w: f.w, h: f.h, top: f.top, wet: waters.wet, own: waters.own, banks: waters.banks }
  /* No one settles where the ground is torn open. */
  const laid = layVillages(f, lie, land.noise, world, { people: plan === null ? people : null, spot: cell, known: homesAt(cell, known, rivers), stood, given, isle, worked, molten })
  const villages = { ...laid, taken: (col: number, row: number, r: number) => laid.taken(col, row, r) || waters.taken(col, row, r) }
  return { world, cell, site, land, f, far, wet, soon, sea, villages, stones: layStones(f, land, villages.taken, middleOf(isle, cell), plan), yonder: cleft, plan, isles, dry, molten, lake: waters.lake, holds: placeBy(places, real, cols, 0)?.kind ?? null, at, ...(sun ?? sunOver(hang, real)) }
}

/* What stays free of trees: what the villages need, and what they have felled. */
export const clearedBy = ({ taken, felled }: Laid): Taken => (col, row, r) => taken(col, row, r) || felled(col, row)

/* From the middle of a sea she is shown the way to land, where the world has any. */
function landfallOf(world: GroundWorld, spot: number): Pick<Ground, 'landfall'> {
  const real = realCell(spot)
  const landfall = isPool(world, real) ? landingCell(world, real) : real
  return isPool(world, landfall) || landfall === real ? {} : { landfall }
}

/* The ground about a cell of a world: the game's own near ground, larger, with stones, woods and the way into the water. */
export function bakeGround(ask: Omit<GroundAsk, 'key'>): Ground {
  const { world, cell, site, land, f, far, wet, sea, soon, villages, stones, dry, molten, holds, yonder, plan, isles, lake, at, side, up } = layBed({ ...ask, whole: false })
  const { hamlets, ruins } = villages
  let trees: Tree[] = []
  raiseVillages(f, villages)
  const floor = f.top.slice()
  const built = f.owner.slice()
  if (world.rung >= LAND_RUNG || hamlets.length > 0) {
    trees = layWoods(f, land, clearedBy(villages), ask.ship, 1, plan)
  }
  /* A crown hides the sea and the shore; the water of a river or a lake is there under it still. */
  for (let o = 0; o < wet.length; o++) {
    wet[o] = f.owner[o] === 0 || (built[o] === 0 && sea.wet[o] === 0) ? wet[o] : 0
  }
  const inks = mixInks(world, site, dry, side, up, inkOfPeople(ask.people))
  const { tones, cell: shown } = light(f, side, up)
  for (const h of hamlets) {
    openDoors(f, h, shown, (o, mat) => (tones[o] = (mat << MAT_AT) | DOOR_LIGHT))
  }
  const laid = (ask.rivers ?? []).filter((k) => isSeen(k, cell)).map((k) => k.id)
  const ground: Ground = {
    w: FRAME.w, h: FRAME.h, rows: f.h, tones, cell: shown, at, light: { side, up }, ink: new Uint32Array(tones.length), bare: inks.bare, green: inks.green, top: f.top, floor, wet,
    shore: Uint8Array.from(far, (d) => Math.min(255, Math.round(d * 2))), soon, spot: cell, sun: inks.way, dust: inks.dust,
    dry, airless: isAirless(world.surface), molten, stones, trees, hamlets, ruins, holds, ...(yonder === null ? {} : { yonder }), ...(isles.length === 0 ? {} : { isles }), ...(lake === null ? {} : { lake }), ...(laid.length === 0 ? {} : { laid }), ...(world.rung < LAND_RUNG ? {} : { bears: true }), ...landfallOf(world, cell),
  }
  for (let row = 0; row < FRAME.h; row++) {
    layRow(ground, row, 0, FRAME.w, 0, [])
  }
  if (hamlets.length > 0) {
    ground.strolls = hamlets.map((k) => strollFrom(ground, k))
  }
  return ground
}
