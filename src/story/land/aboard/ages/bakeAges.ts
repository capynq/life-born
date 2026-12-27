import { copyField, makeField, type Field } from '../../../../render/closer/land/field'
import { lightPicture, stepsOf } from '../../../../render/closer/light/lut'
import { NORMALS } from '../../../../render/closer/light/normals'
import { crease, makePicture, takePicture, type Picture } from '../../../../render/closer/light/picture'
import { castShade } from '../../../../render/closer/light/shadow'
import { sunAt } from '../../../../render/closer/light/sun'
import { WATERS } from '../../../../render/closer/mats.constants'
import { LAND_RUNG } from '../../../../surface/lifeGate'
import { clamp, hash, mix } from '../../../base/math'
import { clearedBy, layBed, type Bed } from '../../ground/bakeGround'
import { FORE, FRAME, MAT_LEAST, SUN_UP } from '../../ground/ground.constants'
import { stuffOf } from '../../ground/ink/inks'
import { layWoods } from '../../ground/woods'
import { inkOfPeople } from '../../../village/dyes'
import { FIRST_OWNER, OWNERS } from '../../../village/village.constants'
import { raiseVillages } from '../../../village/lay/layVillages'
import { openDoors } from '../../../village/lay/raise'
import type { Cell } from '../../here'
import { deepen } from '../../../yonder/ground/deepen'
import type { Ages, AgesAsk, Hour } from './ages'
import { darkWord, homesOrder, raiseHomes } from './homesAges'
import { COLD, COLDEST, GROWN, HOURS, NIGHT, ORDER, ORDERS, PLACE, REACH, SHORE, WORD } from './ages.constants'

const CELLS = FRAME.w * FRAME.h

/* The hours of this place: the one the ground is lit by when one is awake takes the place of the one most like it. */
function hoursOf(side: number, up: number): { home: number; hours: Hour[] } {
  const own = { side, up: clamp(up, SUN_UP.least, SUN_UP.most) }
  const east = Math.cos(side) >= 0
  const home = own.up > 0.66 ? 2 : own.up > 0.42 ? (east ? 1 : 3) : east ? 0 : 4
  return { home, hours: HOURS.map((h, k) => (k === home ? own : h)) }
}

/* One stage of the wood under each of the suns. */
function light(f: Field, p: Picture, hours: readonly Hour[], out: Uint32Array): void {
  takePicture(f, p)
  crease(f, p)
  deepen(p)
  const shade = new Int16Array(f.top.length)
  const steps = new Uint8Array(NORMALS)
  const tones = new Uint16Array(CELLS)
  const dark = new Uint8Array(CELLS)
  const sum = new Uint8Array(CELLS)
  hours.forEach(({ side, up }, k) => {
    const sun = sunAt(side, up)
    castShade(f, sun, shade)
    stepsOf(sun, steps)
    lightPicture(f, p, shade, steps, dark, tones)
    for (let o = 0; o < CELLS; o++) {
      const step = tones[o] & 7
      out[o] |= step << (k * 3)
      sum[o] += k === NIGHT ? 0 : step
    }
  })
  for (let o = 0; o < CELLS; o++) {
    out[o] = (out[o] | (Math.round(sum[o] * 0.8) << WORD.soft) | (((p.mat[o] << 1) | p.crease[o]) << WORD.stuff)) >>> 0
  }
}

/* How cold the land is, read a few cells apart: high and northern ground keeps its snow the longest. */
function coldOf({ land, f: { frame } }: Bed): (col: number, row: number, grain: number) => number {
  const cols = Math.ceil(FRAME.w / COLD.block) + 1
  const rows = Math.ceil((FRAME.h + 40) / COLD.block) + 1
  const kept = Float32Array.from({ length: cols * rows }, (_, k) => {
    const x = (k % cols) * COLD.block - frame.ox
    const y = (Math.floor(k / cols) * COLD.block - frame.oy) / FORE
    return land.cold(x, y) * COLD.frost + land.height(x, y) * COLD.high + (land.noise.fbm(x / 40 + 9, y / 40) - 0.2) * COLD.chance
  })
  return (col, row, grain) => {
    const i = Math.floor(col / COLD.block)
    const j = Math.floor(row / COLD.block)
    const [u, v] = [col / COLD.block - i, row / COLD.block - j]
    const at = (a: number, b: number): number => kept[Math.min(rows - 1, b) * cols + a]
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v) + (grain - 0.5) * COLD.grain
  }
}

/* When life, wood, tide and snow come to each cell of the picture, read from the wood at its full height. Before a house is there, snow lies on its place as all about it: `wild` has the cells seen then. */
function placesOf(bed: Bed, f: Field, p: Picture, from: Cell, wild: Int32Array): Uint32Array {
  const out = new Uint32Array(CELLS)
  const { sea } = bed
  const cold = coldOf(bed)
  const homesTo = FIRST_OWNER + bed.villages.hamlets.length * OWNERS
  for (let o = 0; o < CELLS; o++) {
    const c = p.cell[o]
    const col = c % f.w
    const row = (c - col) / f.w
    const i = o % f.w
    const far = Math.hypot(i - from.col, ((o - i) / f.w - from.row) / FORE)
    const own = f.owner[c]
    const chance = own > 0 ? hash(own, 5) : clamp(bed.land.noise.at(col / 7, row / 5) * 1.2 - 0.1)
    const order = Math.floor(clamp((far / ORDER.far) * ORDER.way + chance * ORDER.chance, 0, 0.999) * ORDERS)
    const reach = bed.soon[c] === 0 ? REACH.never : Math.min(REACH.never, Math.floor((far * 255) / bed.soon[c] / REACH.cells))
    const way = Math.min(SHORE.most, Math.round(sea.far[c] * SHORE.steps) + 1)
    /* A lake and a river have no tide. */
    const water = WATERS.has(f.matTop[c]) ? (sea.wet[c] > 0 ? -way : -SHORE.most) : way - 1
    const shore = own > 0 ? SHORE.most : water
    const homes = own >= FIRST_OWNER && own < homesTo
    const x = homes ? wild[o] % f.w : col
    const y = homes ? Math.floor(wild[o] / f.w) : row
    const frost = Math.floor(clamp(cold(x, y, own > 0 && !homes ? hash(own, 11) : hash(x * 7 + y * 4099, 11))) * COLDEST)
    const mat = bed.soon[c] > MAT_LEAST ? 1 : 0
    out[o] = (order | (reach << PLACE.reach) | ((shore + SHORE.zero) << PLACE.shore) | (frost << PLACE.cold) | (mat << PLACE.mat)) >>> 0
  }
  return out
}

/* One stage: what stands on the land then, or nothing. */
type Stage = (f: Field) => void

/* The ground about her as it will be through a sleep. */
export function bakeAges(ask: Omit<AgesAsk, 'key'>): Ages {
  const bed = layBed({ ...ask, find: false })
  const { world, dry, molten, villages } = bed
  const { hamlets } = villages
  const living = world.rung >= LAND_RUNG
  const kind = hamlets.length > 0 ? 'homes' : living ? 'wood' : 'bare'
  /* Before the village the land lay as if no one had ever come, or as those left it who fell. */
  const wild = kind === 'homes' ? layBed({ ...ask, people: ask.people === null ? null : { ...ask.people, villages: [] }, find: false }) : bed
  const bare: Stage = (f) => raiseVillages(f, wild.villages)
  const wood = (share: number): Stage => (f) => {
    bare(f)
    layWoods(f, wild.land, clearedBy(wild.villages), ask.ship, share, wild.plan)
  }
  const stages: Record<Ages['kind'], readonly Stage[]> = {
    bare: [bare],
    wood: GROWN.map((share) => (share > 0 ? wood(share) : bare)),
    homes: [wood(1), (f) => raiseHomes(f, villages, () => layWoods(f, bed.land, clearedBy(villages), ask.ship, 1, bed.plan))],
  }
  const { home, hours } = hoursOf(bed.side, bed.up)
  const n = stages[kind].length
  const words = new Uint32Array(CELLS * n)
  const p = makePicture(FRAME.w, FRAME.h)
  const seen = new Set<number>()
  let was = { f: bed.f, p }
  let place: Uint32Array = new Uint32Array(0)
  stages[kind].forEach((grow, k) => {
    const f = makeField(bed.f.frame)
    const shown = kind === 'homes' ? makePicture(FRAME.w, FRAME.h) : p
    copyField(k === 0 ? wild.f : bed.f, f)
    grow(f)
    light(f, shown, hours, words.subarray(k * CELLS, (k + 1) * CELLS))
    shown.mat.forEach((m) => seen.add(m))
    if (k === n - 1) {
      place = placesOf(bed, f, shown, ask.from, was.p.cell)
      if (kind === 'homes') {
        const stage = words.subarray(k * CELLS)
        hamlets.forEach((h) => openDoors(f, h, shown.cell, (o, mat) => {
          stage[o] = darkWord(mat)
          seen.add(mat)
        }))
        homesOrder(hamlets, { was, now: { f, p: shown }, words, place })
      }
    }
    was = { f, p: shown }
  })
  const { land: stuff, film, tint } = stuffOf(world, bed.site, dry, inkOfPeople(ask.people))
  return { kind, living, w: FRAME.w, h: FRAME.h, stages: n, words, place, land: stuff, film, tint, mats: [...seen], home, hours, cloudy: !dry && !molten, tidal: !dry && !molten }
}
