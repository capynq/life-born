import { ValueNoise3 } from './noise'
import { TERRAIN } from './terrain'
import { unitFrom } from './seed'
import type { Slices } from './slices'

export type GiantKind = 'gas-giant' | 'ice-giant' | 'greenhouse'

export interface GiantMap {
  height: Float32Array
  terrain: Uint8Array
  storm: boolean
}

const GAS_BANDS = [TERRAIN.gasDark, TERRAIN.gasMid, TERRAIN.gasLight, TERRAIN.gasDeep, TERRAIN.gasPale, TERRAIN.gasMid]
const ICE_BANDS = [TERRAIN.iceDark, TERRAIN.iceMid, TERRAIN.iceLight, TERRAIN.iceMid]
const DECK_BANDS = [TERRAIN.deckDark, TERRAIN.deckLight, TERRAIN.deckDark, TERRAIN.deckLight]
const STORM_LAT_SPAN = 0.9
const STORM_SIZE_MIN = 0.12
const STORM_SIZE_RANGE = 0.08
const STORM_CHANCE = 0.45
const TURB_COARSE = 0.05
const TURB_FINE = 0.02
const ROWS_A_SLICE = 24

function bandsFor(kind: GiantKind): readonly number[] {
  if (kind === 'gas-giant') {
    return GAS_BANDS
  }
  if (kind === 'ice-giant') {
    return ICE_BANDS
  }
  return DECK_BANDS
}

export function* giantSlices(kind: GiantKind, seed: number, cols: number, rows: number): Slices<GiantMap> {
  const noise = new ValueNoise3(seed ^ 0x6a17)
  const height = new Float32Array(cols * rows)
  const terrain = new Uint8Array(cols * rows)
  const bands = bandsFor(kind)
  const storm = kind !== 'greenhouse' && unitFrom(seed, 0x51) < STORM_CHANCE
  const stormLat = (unitFrom(seed, 0x52) - 0.5) * STORM_LAT_SPAN
  const stormLon = unitFrom(seed, 0x53) * 2 * Math.PI - Math.PI
  const stormSize = STORM_SIZE_MIN + STORM_SIZE_RANGE * unitFrom(seed, 0x54)
  const stormCode = kind === 'gas-giant' ? TERRAIN.gasStorm : TERRAIN.iceStorm
  for (let row = 0; row < rows; row++) {
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    for (let col = 0; col < cols; col++) {
      const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
      const cl = Math.cos(lat)
      const px = cl * Math.cos(lon)
      const py = Math.sin(lat)
      const pz = cl * Math.sin(lon)
      const turb = noise.sample(px * 3.1, py * 3.1, pz * 3.1) * TURB_COARSE + noise.sample(px * 9.3, py * 9.3, pz * 9.3) * TURB_FINE
      const warped = lat + turb
      const b = noise.sample(0.3, warped * 5.5, 1.7) * 0.7 + noise.sample(2.1, warped * 13.0, 0.4) * 0.3
      const bandIndex = Math.min(bands.length - 1, Math.max(0, Math.floor(((b * 2.4 + 1) / 2) * bands.length)))
      const i = row * cols + col
      height[i] = b * 0.4
      terrain[i] = bands[bandIndex]
      if (storm) {
        let dlon = lon - stormLon
        dlon = Math.atan2(Math.sin(dlon), Math.cos(dlon))
        const dlat = lat - stormLat
        const ex = dlon / (stormSize * 2.2)
        const ey = dlat / stormSize
        if (ex * ex + ey * ey < 1) {
          terrain[i] = stormCode
        }
      }
    }
    if (row % ROWS_A_SLICE === ROWS_A_SLICE - 1) {
      yield
    }
  }
  return { height, terrain, storm }
}
