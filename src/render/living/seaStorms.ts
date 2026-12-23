import { BIOME } from '../../surface/biomes'
import type { Climate, Surface } from '../../surface/types'
import { TERRAIN } from '../../surface/terrain'
import { hash32 } from '../../sim/rng'
import { SKY_TURN_S } from '../relief/cloud.constants'
import { ramp01, TAU, unit } from '../relief/groundGrid'
import { GROW, SALT, SEA, SEA_SIZE, WARM, WAY } from './living.constants'

/* A storm as it stands now. */
export interface SeaStorm {
  key: number
  lon: number
  lat: number
  /* 0 to 1; it is born and ends at nothing. */
  power: number
  /* Its reach over the globe at full strength, and now, in radii. */
  size: number
  r: number
  age: number
}

/* A storm's whole life, found when it is born: where it is at each step of it and how strong. */
interface Track {
  key: number
  size: number
  lon: Float32Array
  lat: Float32Array
  power: Float32Array
}

const STEPS = Math.ceil(SEA.life / SEA.step) + 1
const LAND = -1
const ICE = 0
/* The sea of a world drawn with no climate, in the labs. */
const MILD_K = 290

export function reachOf(size: number, power: number): number {
  return size * (SEA_SIZE.least + (1 - SEA_SIZE.least) * power)
}

/* What lies under a place: the sea's own warmth in kelvin where it is open, or land, or ice. */
function underAt({ terrain, cols, rows }: Surface, climate: Climate | undefined, lon: number, lat: number): number {
  const turns = lon / TAU + 0.5
  const col = Math.min(cols - 1, Math.floor((turns - Math.floor(turns)) * cols))
  const row = Math.min(rows - 1, Math.max(0, Math.floor((0.5 - lat / Math.PI) * rows)))
  const cell = row * cols + col
  const biome = climate?.biome[cell]
  if (biome === BIOME.seaIce || biome === BIOME.iceSheet) {
    return ICE
  }
  if (terrain[cell] !== TERRAIN.deepWater && terrain[cell] !== TERRAIN.shallowWater) {
    return LAND
  }
  return climate === undefined ? MILD_K : climate.temp[cell]
}

/* What a second over water this warm does to a storm. */
function feeds(kelvin: number): number {
  return GROW.cold + (GROW.warm - GROW.cold) * ramp01(WARM.coldK, WARM.hotK, kelvin)
}

/* Whether a storm can be born here: open water all about, warm enough to feed it, so none is born in a bay or at the ice. */
function bears(surface: Surface, climate: Climate | undefined, lon: number, lat: number): boolean {
  const off = WARM.about
  return feeds(underAt(surface, climate, lon, lat)) > 0 && [[off, 0], [-off, 0], [0, off], [0, -off]].every(([x, y]) => underAt(surface, climate, lon + x, lat + y) > ICE)
}

/* The place one storm is born at: the first of its tries that can bear it; null where none can. */
function birthOf(surface: Surface, climate: Climate | undefined, key: number): { key: number; lon: number; lat: number } | null {
  for (let k = 0; k < SEA.tries; k++) {
    const side = unit(key, 3 * k) < 0.5 ? -1 : 1
    const lat = side * (WARM.bornFrom + (WARM.bornTo - WARM.bornFrom) * unit(key, 3 * k + 1))
    const lon = unit(key, 3 * k + 2) * TAU - Math.PI
    if (bears(surface, climate, lon, lat)) {
      return { key: hash32(key, k), lon, lat }
    }
  }
  return null
}

function trackOf(surface: Surface, climate: Climate | undefined, place: number, gen: number): Track | null {
  const birth = birthOf(surface, climate, hash32(surface.seed ^ SALT.track, place * 7919 + gen))
  if (birth === null) {
    return null
  }
  const { key } = birth
  const track: Track = { key, size: SEA_SIZE.from + SEA_SIZE.more * unit(key, 91), lon: new Float32Array(STEPS), lat: new Float32Array(STEPS), power: new Float32Array(STEPS) }
  const side = Math.sign(birth.lat)
  const phase = unit(key, 92) * TAU
  const pace = (TAU / SKY_TURN_S) * WAY.with * (0.8 + 0.4 * unit(key, 93))
  let { lon, lat } = birth
  /* The last step before its way meets the ice: it has died away by then. */
  let end = STEPS - 1
  const under = new Float32Array(STEPS)
  for (let k = 0; k < STEPS; k++) {
    const age = k * SEA.step
    track.lon[k] = lon
    track.lat[k] = lat
    under[k] = underAt(surface, climate, lon, lat)
    end = under[k] === ICE ? Math.min(end, k - 1) : end
    lon -= (pace * SEA.step) / Math.cos(lat)
    lat += SEA.step * (side * (WAY.pole + WAY.poleMore * age) + WAY.sway * Math.sin(phase + (TAU * age) / WAY.swayS))
  }
  let power: number = GROW.first
  for (let k = 0; k < end && power > 0; k++) {
    track.power[k] = power
    const change = under[k] === LAND ? GROW.land : feeds(under[k])
    power = Math.min(1, ((end - k - 1) * SEA.step) / GROW.last, power + change * SEA.step)
  }
  return track
}

/* Whether any sea of a world could feed a storm. */
export function hasWarmSea(surface: Surface, climate: Climate | undefined): boolean {
  if (climate === undefined) {
    return surface.waterFraction > 0
  }
  const { cols, rows } = surface
  let warm = 0
  for (let row = Math.floor((0.5 - WARM.bornTo / Math.PI) * rows); row < (0.5 + WARM.bornTo / Math.PI) * rows; row++) {
    for (let cell = row * cols; cell < (row + 1) * cols; cell++) {
      warm += climate.biome[cell] === BIOME.ocean && feeds(climate.temp[cell]) > 0 ? 1 : 0
    }
  }
  return warm > WARM.leastShare * cols * rows
}

/* The storms of one world. Each of its places is taken by one storm after another; which, where and how strong follows from the world's seed, its seas and the clock alone. */
export class SeaStorms {
  private readonly tracks: { gen: number; track: Track | null }[] = []
  private readonly now: SeaStorm[] = []

  constructor(private readonly surface: Surface, private readonly climate: Climate | undefined, private readonly places: number) {}

  at(seconds: number): readonly SeaStorm[] {
    this.now.length = 0
    for (let place = 0; place < this.places; place++) {
      const clock = seconds / SEA.every + unit(this.surface.seed ^ SALT.storm, place) * 0.5 + (place + 0.2) / this.places
      const gen = Math.floor(clock)
      const age = (clock - gen) * SEA.every
      if (this.tracks[place]?.gen !== gen) {
        this.tracks[place] = { gen, track: trackOf(this.surface, this.climate, place, gen) }
      }
      const { track } = this.tracks[place]
      const k = age / SEA.step
      const i = Math.floor(k)
      if (track === null || i >= STEPS - 1) {
        continue
      }
      const f = k - i
      const power = track.power[i] + (track.power[i + 1] - track.power[i]) * f
      if (power > 0) {
        this.add({ key: track.key, lon: track.lon[i] + (track.lon[i + 1] - track.lon[i]) * f, lat: track.lat[i] + (track.lat[i + 1] - track.lat[i]) * f, power, size: track.size, r: reachOf(track.size, power), age })
      }
    }
    return this.now
  }

  /* Two storms never lie over each other: the weaker one gives way. */
  private add(storm: SeaStorm): void {
    const near = this.now.findIndex((o) => Math.sin(o.lat) * Math.sin(storm.lat) + Math.cos(o.lat) * Math.cos(storm.lat) * Math.cos(o.lon - storm.lon) > Math.cos(o.r + storm.r))
    if (near < 0) {
      this.now.push(storm)
    } else if (this.now[near].power < storm.power) {
      this.now[near] = storm
    }
  }
}
