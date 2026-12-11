import { hash32 } from '../../sim/rng'
import { SALT, WORLD } from './config'
import type { LandInput } from './landInput'
import { buildPartition, cellRegions, type Partition } from './partition'

/* The land of one world for one life mode (design 3.2): the region of every cell, which cells are home, region attributes, land edges and sea links. Derived from the inputs, never saved; a pure function of them. */
export interface Land {
  seed: number
  cols: number
  rows: number
  mode: number
  partition: Partition
  cellRegion: Uint8Array
  hab: Uint8Array
  /* The input's sea and ice masks, shared not copied: what a lost home cell became (remap.ts). */
  water: Uint8Array
  frozen: Uint8Array
  habCells: Int32Array
  habitable: Uint8Array
  habList: number[]
  habArea: number
  area: Float64Array
  fert: Float64Array
  ore: Float64Array
  coast: Float64Array
  harbour: Float64Array
  river: Float64Array
  temp: Float64Array
  rain: Float64Array
  timber: Float64Array
  fish: Float64Array
  defence: Float64Array
  rough: Float64Array
  rare: Uint8Array
  sacred: Uint8Array
  site: Int32Array
  lat: Float64Array
  /* Population weight per area by era group (farming, industrial, space), times the area. */
  weight: Float64Array[]
  eStart: Int32Array
  eTo: Uint8Array
  eLen: Uint16Array
  eRough: Float32Array
  sStart: Int32Array
  sTo: Uint8Array
  sDist: Uint16Array
  /* The same edges and links once each (a < b, in a's order): for passes over every pair, such as the border lengths. */
  uA: Uint8Array
  uB: Uint8Array
  uLen: Uint16Array
  vA: Uint8Array
  vB: Uint8Array
  vDist: Uint16Array
  hops: Map<number, Uint8Array>
}

const R = WORLD.regions

function unit(seed: number, salt: number, k: number): number {
  return hash32(hash32(seed, salt), k) / 4294967296
}

function csr(pairs: Map<number, number[]>, width: number): { start: Int32Array; to: Uint8Array; cols: number[][] } {
  const keys = [...pairs.keys()].sort((a, b) => a - b)
  const lists: number[][] = Array.from({ length: R }, () => [])
  for (const key of keys) {
    const a = Math.floor(key / R)
    const b = key % R
    lists[a].push(key)
    lists[b].push(b * R + a)
  }
  const start = new Int32Array(R + 1)
  const flat: number[] = []
  for (let r = 0; r < R; r++) {
    start[r] = flat.length
    lists[r].sort((x, y) => (x % R) - (y % R))
    flat.push(...lists[r])
  }
  start[R] = flat.length
  const to = new Uint8Array(flat.length)
  const cols: number[][] = Array.from({ length: width }, () => new Array<number>(flat.length).fill(0))
  flat.forEach((key, i) => {
    const a = Math.floor(key / R)
    const b = key % R
    to[i] = b
    const v = pairs.get(Math.min(a, b) * R + Math.max(a, b)) as number[]
    for (let c = 0; c < width; c++) {
      cols[c][i] = v[c]
    }
  })
  return { start, to, cols }
}

function neighbours(cell: number, cols: number, rows: number, out: Int32Array): number {
  const col = cell % cols
  const row = (cell - col) / cols
  let k = 0
  out[k++] = row * cols + ((col + 1) % cols)
  out[k++] = row * cols + ((col + cols - 1) % cols)
  if (row > 0) {
    out[k++] = cell - cols
  }
  if (row < rows - 1) {
    out[k++] = cell + cols
  }
  return k
}

function attributes(input: LandInput, land: Land): void {
  const { cols, rows, hab, water, shallow } = input
  const nb = new Int32Array(4)
  const sums = { rough: new Float64Array(R), forest: new Float64Array(R) }
  const siteScore = new Float64Array(R).fill(-1)
  const rowWeight = new Float64Array(rows)
  for (let row = 0; row < rows; row++) {
    rowWeight[row] = Math.cos(Math.PI / 2 - ((row + 0.5) * Math.PI) / rows)
  }
  for (let cell = 0; cell < cols * rows; cell++) {
    if (hab[cell] !== 1) {
      continue
    }
    const r = land.cellRegion[cell]
    const w = rowWeight[Math.floor(cell / cols)]
    let wet = 0
    let shelf = 0
    let mouth = 0
    const k = neighbours(cell, cols, rows, nb)
    for (let j = 0; j < k; j++) {
      const c = nb[j]
      if (water[c] === 1 && hab[c] === 0) {
        wet = 1
        shelf = Math.max(shelf, shallow[c])
      }
    }
    const riv = input.river[cell] >= 2 ? 1 : 0
    mouth = riv === 1 && wet === 1 ? 1 : 0
    land.habCells[r]++
    land.area[r] += w
    land.fert[r] += w * input.fert[cell]
    land.coast[r] += wet
    land.harbour[r] += shelf
    land.river[r] += riv
    land.temp[r] += input.temp[cell]
    land.rain[r] += input.rain[cell]
    sums.rough[r] += input.rough[cell]
    sums.forest[r] += input.forest[cell]
    land.ore[r] += input.rough[cell] * (0.5 + input.vein[cell]) + 0.3 * input.vein[cell]
    const score = 3 * mouth + 2 * wet + 1.5 * riv + input.fert[cell] + 0.05 * unit(input.seed, SALT.site, cell)
    if (score > siteScore[r]) {
      siteScore[r] = score
      land.site[r] = cell
    }
  }
  for (let r = 0; r < R; r++) {
    const n = land.habCells[r]
    land.habitable[r] = n >= WORLD.habitableFloor ? 1 : 0
    if (n === 0) {
      continue
    }
    land.fert[r] /= land.area[r]
    land.coast[r] /= n
    land.harbour[r] /= n
    land.river[r] /= n
    land.temp[r] /= n
    land.rain[r] /= n
    land.rough[r] = sums.rough[r] / n
    land.ore[r] /= n
    land.timber[r] = sums.forest[r] / n
    land.fish[r] = land.harbour[r] * Math.min(1, 3 * land.coast[r])
    land.defence[r] = 1 + land.rough[r] + land.river[r]
    land.rare[r] = unit(input.seed, SALT.rare, r) < WORLD.rare ? 1 : 0
    land.sacred[r] = unit(input.seed, SALT.sacred, r) < WORLD.sacred ? 1 : 0
    land.lat[r] = Math.PI / 2 - ((Math.floor(land.site[r] / cols) + 0.5) * Math.PI) / rows
    if (land.habitable[r] === 1) {
      land.habList.push(r)
      land.habArea += land.area[r]
    }
  }
  for (const r of land.habList) {
    const mild = land.temp[r] > 268 && land.temp[r] < 305 ? 1 : 0.4
    land.weight[0][r] = land.area[r] * (0.02 + land.fert[r] * (1 + 0.8 * Math.min(1, 4 * land.river[r])))
    land.weight[1][r] = land.area[r] * (0.1 + 0.5 * land.fert[r] + 0.6 * land.ore[r] + 0.5 * land.coast[r] + 0.5 * Math.min(1, 4 * land.river[r]))
    land.weight[2][r] = land.area[r] * (0.1 + 0.3 * land.fert[r] + 0.6 * land.coast[r] + 0.5 * mild)
  }
}

function landEdges(input: LandInput, land: Land): void {
  const { cols, rows, hab } = input
  const pairs = new Map<number, number[]>()
  const add = (a: number, b: number, rough: number): void => {
    const key = Math.min(a, b) * R + Math.max(a, b)
    const v = pairs.get(key)
    if (v === undefined) {
      pairs.set(key, [1, rough])
    } else {
      v[0]++
      v[1] += rough
    }
  }
  for (let cell = 0; cell < cols * rows; cell++) {
    const a = land.cellRegion[cell]
    if (hab[cell] !== 1 || land.habitable[a] !== 1) {
      continue
    }
    const col = cell % cols
    const row = (cell - col) / cols
    const right = row * cols + ((col + 1) % cols)
    const down = row < rows - 1 ? cell + cols : -1
    for (const c of [right, down]) {
      const b = c < 0 ? a : land.cellRegion[c]
      if (c >= 0 && b !== a && hab[c] === 1 && land.habitable[b] === 1) {
        add(a, b, Math.max(input.rough[cell], input.rough[c]))
      }
    }
  }
  const { start, to, cols: v } = csr(pairs, 2)
  land.eStart = start
  land.eTo = to
  land.eLen = Uint16Array.from(v[0])
  land.eRough = Float32Array.from(v[1].map((x, i) => x / Math.max(1, v[0][i])))
}

/* Sea links: one BFS over open water from every coast at once, labelled by the region it left; two labels meeting give a link at the summed distance (design 3.2). */
function seaLinks(input: LandInput, land: Land): void {
  const { cols, rows, hab, water } = input
  const n = cols * rows
  const label = new Int16Array(n).fill(-1)
  const dist = new Uint16Array(n)
  const queue = new Int32Array(n)
  let head = 0
  let tail = 0
  const nb = new Int32Array(4)
  for (let cell = 0; cell < n; cell++) {
    const r = land.cellRegion[cell]
    if (hab[cell] !== 1 || land.habitable[r] !== 1) {
      continue
    }
    const k = neighbours(cell, cols, rows, nb)
    for (let j = 0; j < k; j++) {
      const c = nb[j]
      if (water[c] === 1 && hab[c] === 0 && (label[c] < 0 || (dist[c] === 1 && r < label[c]))) {
        if (label[c] < 0) {
          queue[tail++] = c
        }
        label[c] = r
        dist[c] = 1
      }
    }
  }
  while (head < tail) {
    const cell = queue[head++]
    const k = neighbours(cell, cols, rows, nb)
    for (let j = 0; j < k; j++) {
      const c = nb[j]
      if (water[c] === 1 && hab[c] === 0 && label[c] < 0) {
        label[c] = label[cell]
        dist[c] = dist[cell] + 1
        queue[tail++] = c
      }
    }
  }
  const pairs = new Map<number, number[]>()
  const link = (a: number, b: number, d: number): void => {
    if (a === b) {
      return
    }
    const key = Math.min(a, b) * R + Math.max(a, b)
    const v = pairs.get(key)
    if (v === undefined || d < v[0]) {
      pairs.set(key, [d])
    }
  }
  for (let cell = 0; cell < n; cell++) {
    if (label[cell] < 0) {
      continue
    }
    const k = neighbours(cell, cols, rows, nb)
    for (let j = 0; j < k; j++) {
      const c = nb[j]
      if (label[c] >= 0) {
        link(label[cell], label[c], dist[cell] + dist[c])
      } else if (hab[c] === 1 && land.habitable[land.cellRegion[c]] === 1) {
        link(label[cell], land.cellRegion[c], dist[cell])
      }
    }
  }
  const { start, to, cols: v } = csr(pairs, 1)
  land.sStart = start
  land.sTo = to
  land.sDist = Uint16Array.from(v[0])
}

function once(start: Int32Array, to: Uint8Array, value: Uint16Array): { a: Uint8Array; b: Uint8Array; v: Uint16Array } {
  const a: number[] = []
  const b: number[] = []
  const v: number[] = []
  for (let r = 0; r < R; r++) {
    for (let e = start[r]; e < start[r + 1]; e++) {
      if (r < to[e]) {
        a.push(r)
        b.push(to[e])
        v.push(value[e])
      }
    }
  }
  return { a: Uint8Array.from(a), b: Uint8Array.from(b), v: Uint16Array.from(v) }
}

export function buildLand(input: LandInput, partition: Partition = buildPartition(input.seed)): Land {
  const f = (): Float64Array => new Float64Array(R)
  const land: Land = {
    seed: input.seed,
    cols: input.cols,
    rows: input.rows,
    mode: input.mode,
    partition,
    cellRegion: cellRegions(partition, input.cols, input.rows),
    hab: input.hab,
    water: input.water,
    frozen: input.frozen ?? new Uint8Array(input.hab.length),
    habCells: new Int32Array(R),
    habitable: new Uint8Array(R),
    habList: [],
    habArea: 0,
    area: f(),
    fert: f(),
    ore: f(),
    coast: f(),
    harbour: f(),
    river: f(),
    temp: f(),
    rain: f(),
    timber: f(),
    fish: f(),
    defence: f(),
    rough: f(),
    rare: new Uint8Array(R),
    sacred: new Uint8Array(R),
    site: new Int32Array(R).fill(-1),
    lat: f(),
    weight: [f(), f(), f()],
    eStart: new Int32Array(R + 1),
    eTo: new Uint8Array(0),
    eLen: new Uint16Array(0),
    eRough: new Float32Array(0),
    sStart: new Int32Array(R + 1),
    sTo: new Uint8Array(0),
    sDist: new Uint16Array(0),
    uA: new Uint8Array(0),
    uB: new Uint8Array(0),
    uLen: new Uint16Array(0),
    vA: new Uint8Array(0),
    vB: new Uint8Array(0),
    vDist: new Uint16Array(0),
    hops: new Map(),
  }
  attributes(input, land)
  landEdges(input, land)
  seaLinks(input, land)
  const u = once(land.eStart, land.eTo, land.eLen)
  land.uA = u.a
  land.uB = u.b
  land.uLen = u.v
  const v = once(land.sStart, land.sTo, land.sDist)
  land.vA = v.a
  land.vB = v.b
  land.vDist = v.v
  return land
}

/* Region hops from `from` over land edges and sea links of at most `sea` water cells, 255 where unreachable; memoised on the land (a pure function of it). */
export function hopsFrom(land: Land, from: number, sea: number): Uint8Array {
  const key = from * 128 + Math.min(sea, 127)
  const hit = land.hops.get(key)
  if (hit !== undefined) {
    return hit
  }
  const out = new Uint8Array(R).fill(255)
  const queue = new Uint8Array(R)
  let head = 0
  let tail = 0
  out[from] = 0
  queue[tail++] = from
  while (head < tail) {
    const r = queue[head++]
    const next = out[r] + 1
    for (let e = land.eStart[r]; e < land.eStart[r + 1]; e++) {
      const s = land.eTo[e]
      if (out[s] === 255) {
        out[s] = next
        queue[tail++] = s
      }
    }
    for (let e = land.sStart[r]; e < land.sStart[r + 1]; e++) {
      const s = land.sTo[e]
      if (land.sDist[e] <= sea && out[s] === 255) {
        out[s] = next
        queue[tail++] = s
      }
    }
  }
  land.hops.set(key, out)
  return out
}
