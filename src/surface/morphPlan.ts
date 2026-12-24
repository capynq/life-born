import { BIOME, BIOME_SHADE_BASE, CELL_NIGHT, CELL_RAMP_FLAT, LIFE_SHADE } from './biomes'
import { cellHash, lifeFieldSlices } from './lifePaint'
import { joinLooks } from './morphLooks'
import { whole, type Slices } from './slices'
import { TERRAIN } from './terrain'
import type { Climate, Surface } from './types'

/* One end of a change: a world's map and climate as the page paints them. */
export interface MorphSide {
  surface: Surface
  climate: Climate
}

/* How a change from side A to side B is revealed, cell by cell. `order` holds, for each cell whose colour differs, the share of the change at which it turns to B (spread evenly within each kind of change); a cell that looks the same on both sides holds -1 and shows B at once. `codesA` and `codesB` are each cell's code into the joined `ramp` and `night`, which paint every cell with its own side's colours (the side with more lava keeps its own shade codes); `plainA` and `plainB` are the cells' shades with scars folded in, whatever the joined codes. */
export interface MorphPlan {
  order: Float32Array
  changed: number
  codesA: Uint8Array
  codesB: Uint8Array
  plainA: Uint8Array
  plainB: Uint8Array
  ramp: Uint8Array
  night: Uint8Array
  veil: boolean
}

const STEPS = 4
const UNCHANGED = -1
const CLOUD_CLASSES = new Set(['gas-giant', 'ice-giant', 'greenhouse', 'hot-jupiter', 'sub-neptune'])
const SALT_CRATER = 0x3a7f
const TIE = 1e-3

const Cat = { Land: 0, Water: 1, Ice: 2, Lava: 3, Crater: 4, Cloud: 5 } as const
type Cat = (typeof Cat)[keyof typeof Cat]

const WATER = new Set<number>([TERRAIN.deepWater, TERRAIN.shallowWater, BIOME_SHADE_BASE + BIOME.ocean, BIOME_SHADE_BASE + BIOME.lake, LIFE_SHADE.shoreWater, LIFE_SHADE.bloomThin, LIFE_SHADE.bloom, LIFE_SHADE.bloomDense, LIFE_SHADE.reef])
const ICE = new Set<number>([TERRAIN.snow, TERRAIN.ice, BIOME_SHADE_BASE + BIOME.seaIce, BIOME_SHADE_BASE + BIOME.iceSheet, LIFE_SHADE.iceTint, LIFE_SHADE.iceVein, LIFE_SHADE.iceGlow])
const CRATER = new Set<number>([TERRAIN.scar, TERRAIN.ejecta])

export const isCloudClass = (cls: string): boolean => CLOUD_CLASSES.has(cls)

export function isCloudWorld(surface: Surface): boolean {
  return isCloudClass(surface.cls)
}

function catOf(code: number, cloud: boolean): Cat {
  if (cloud) {
    return Cat.Cloud
  }
  if (WATER.has(code)) {
    return Cat.Water
  }
  if (ICE.has(code)) {
    return Cat.Ice
  }
  if (code === TERRAIN.lava) {
    return Cat.Lava
  }
  return CRATER.has(code) ? Cat.Crater : Cat.Land
}

/* A cell's code as the globe reads it, into the side's own ramp: the climate's shade, or a scar where the map has one. Rivers stay in their own layer. A picture part way through an earlier change already has its scars folded in. */
export function cellCode(side: MorphSide, cell: number): number {
  return side.climate.plain === undefined && side.surface.terrain[cell] === TERRAIN.scar ? TERRAIN.scar : side.climate.shade[cell]
}

/* A cell's shade as the map has it, whichever rows of a joined ramp the picture paints it from. */
function plainCode(side: MorphSide, cell: number): number {
  return side.climate.plain === undefined ? cellCode(side, cell) : side.climate.plain[cell]
}

function rampOf(climate: Climate): Uint8Array {
  return climate.ramp ?? CELL_RAMP_FLAT
}

function nightOf(climate: Climate): Uint8Array {
  return climate.night ?? CELL_NIGHT
}

function looksSame(rampA: Uint8Array, nightA: Uint8Array, a: number, plainA: number, rampB: Uint8Array, nightB: Uint8Array, b: number, plainB: number): boolean {
  if (nightA[a] !== nightB[b] || (plainA === TERRAIN.lava) !== (plainB === TERRAIN.lava)) {
    return false
  }
  for (let k = 0; k < STEPS; k++) {
    if (rampA[a * STEPS + k] !== rampB[b * STEPS + k]) {
      return false
    }
  }
  return true
}

/* Each connected patch of craters on one side gets one seeded rank, so a crater lands whole. */
function craterRanks(cats: Uint8Array, cols: number, rows: number, seed: number): Float32Array {
  const n = cols * rows
  const rank = new Float32Array(n)
  const label = new Int32Array(n).fill(-1)
  const queue = new Int32Array(n)
  let next = 0
  for (let start = 0; start < n; start++) {
    if (cats[start] !== Cat.Crater || label[start] >= 0) {
      continue
    }
    const value = cellHash(seed ^ SALT_CRATER, next)
    let head = 0
    let tail = 0
    queue[tail++] = start
    label[start] = next
    while (head < tail) {
      const cell = queue[head++]
      rank[cell] = value
      const col = cell % cols
      const row = (cell - col) / cols
      const around = [row * cols + ((col + 1) % cols), row * cols + ((col + cols - 1) % cols), row > 0 ? cell - cols : -1, row < rows - 1 ? cell + cols : -1]
      for (const nb of around) {
        if (nb >= 0 && cats[nb] === Cat.Crater && label[nb] < 0) {
          label[nb] = next
          queue[tail++] = nb
        }
      }
    }
    next++
  }
  return rank
}

/* The kind of change a cell goes through, and the key that orders it within its kind: seas dry from the shallows and flood from the lowest ground, ice spreads from the coldest cells and melts from the warmest, lava fills the lowlands, craters land one by one, land changes in the patches the life paint grows by, and a cloud deck closes over (or parts) in those patches too. */
function keyOf(a: MorphSide, b: MorphSide, cell: number, catA: Cat, catB: Cat, bloom: number, crater: number): [number, number] {
  if (catA === Cat.Cloud || catB === Cat.Cloud) {
    return [0, bloom]
  }
  if (catA === Cat.Water && catB !== Cat.Water) {
    return [1, a.surface.seaLevel - a.surface.height[cell]]
  }
  if (catA !== Cat.Water && catB === Cat.Water) {
    return [2, b.surface.height[cell]]
  }
  if (catB === Cat.Ice && catA !== Cat.Ice) {
    return [3, b.climate.temp[cell]]
  }
  if (catA === Cat.Ice && catB !== Cat.Ice) {
    return [4, -a.climate.temp[cell]]
  }
  if (catB === Cat.Lava && catA !== Cat.Lava) {
    return [5, b.surface.height[cell]]
  }
  if (catA === Cat.Crater || catB === Cat.Crater) {
    return [6, crater]
  }
  return [7, bloom]
}

export function planMorph(a: MorphSide, b: MorphSide): MorphPlan {
  return whole(planSlices(a, b))
}

/* planMorph in slices. */
export function* planSlices(a: MorphSide, b: MorphSide): Slices<MorphPlan> {
  const { cols, rows } = b.surface
  const n = cols * rows
  const cloudA = isCloudWorld(a.surface)
  const cloudB = isCloudWorld(b.surface)
  const ownA = new Uint8Array(n)
  const ownB = new Uint8Array(n)
  const plainA = new Uint8Array(n)
  const plainB = new Uint8Array(n)
  let lavaA = 0
  let lavaB = 0
  for (let cell = 0; cell < n; cell++) {
    ownA[cell] = cellCode(a, cell)
    ownB[cell] = cellCode(b, cell)
    plainA[cell] = plainCode(a, cell)
    plainB[cell] = plainCode(b, cell)
    lavaA += plainA[cell] === TERRAIN.lava ? 1 : 0
    lavaB += plainB[cell] === TERRAIN.lava ? 1 : 0
  }
  yield
  const aFirst = lavaA > lavaB
  const rampA = rampOf(a.climate)
  const rampB = rampOf(b.climate)
  const nightA = nightOf(a.climate)
  const nightB = nightOf(b.climate)
  const sideA = { codes: ownA, ramp: rampA, night: nightA }
  const sideB = { codes: ownB, ramp: rampB, night: nightB }
  const joined = aFirst ? joinLooks(sideA, sideB) : joinLooks(sideB, sideA)
  const codesA = aFirst ? joined.codesFirst : joined.codesSecond
  const codesB = aFirst ? joined.codesSecond : joined.codesFirst
  yield
  const fields = yield* lifeFieldSlices(b.surface)
  yield
  const catsA = new Uint8Array(n)
  const catsB = new Uint8Array(n)
  const changedCells: number[] = []
  const riverA = a.climate.river
  const riverB = b.climate.river
  for (let cell = 0; cell < n; cell++) {
    catsA[cell] = catOf(plainA[cell], cloudA)
    catsB[cell] = catOf(plainB[cell], cloudB)
    const same = looksSame(rampA, nightA, ownA[cell], plainA[cell], rampB, nightB, ownB[cell], plainB[cell]) && (riverA[cell] >= 1) === (riverB[cell] >= 1) && cloudA === cloudB
    if (!same) {
      changedCells.push(cell)
    }
  }
  yield
  const craterCats = new Uint8Array(n)
  for (const cell of changedCells) {
    craterCats[cell] = catsA[cell] === Cat.Crater || catsB[cell] === Cat.Crater ? Cat.Crater : Cat.Land
  }
  const craters = craterRanks(craterCats, cols, rows, b.surface.seed)
  yield
  const groups = new Map<number, { cell: number; key: number }[]>()
  for (const cell of changedCells) {
    const [group, key] = keyOf(a, b, cell, catsA[cell] as Cat, catsB[cell] as Cat, fields.bloom[cell], craters[cell])
    let list = groups.get(group)
    if (list === undefined) {
      list = []
      groups.set(group, list)
    }
    list.push({ cell, key: key + TIE * fields.jitter[cell] })
  }
  yield
  const order = new Float32Array(n).fill(UNCHANGED)
  for (const list of groups.values()) {
    list.sort((x, y) => x.key - y.key)
    list.forEach((entry, rank) => {
      order[entry.cell] = (rank + 0.5) / list.length
    })
    yield
  }
  return { order, changed: changedCells.length, codesA, codesB, plainA, plainB, ramp: joined.ramp, night: joined.night, veil: cloudA !== cloudB }
}
