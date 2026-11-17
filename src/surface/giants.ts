import { ValueNoise3 } from './noise'
import { TERRAIN } from './terrain'
import { unitFrom } from './seed'

export interface GiantMap {
  height: Float32Array
  terrain: Uint8Array
}

export function buildGiantMap(
  cls: 'gas-giant' | 'ice-giant',
  seed: number,
  cols: number,
  rows: number,
): GiantMap {
  const noise = new ValueNoise3(seed ^ 0x6a17)
  const height = new Float32Array(cols * rows)
  const terrain = new Uint8Array(cols * rows)
  const gas = cls === 'gas-giant'
  const bands = gas
    ? [TERRAIN.gasDark, TERRAIN.gasMid, TERRAIN.gasLight, TERRAIN.gasMid]
    : [TERRAIN.iceDark, TERRAIN.iceMid, TERRAIN.iceLight, TERRAIN.iceMid]
  const storm = unitFrom(seed, 0x51) < 0.45
  const stormLat = (unitFrom(seed, 0x52) - 0.5) * 0.9
  const stormLon = unitFrom(seed, 0x53) * 2 * Math.PI - Math.PI
  const stormSize = 0.12 + 0.08 * unitFrom(seed, 0x54)
  const stormCode = gas ? TERRAIN.gasStorm : TERRAIN.iceStorm
  for (let row = 0; row < rows; row++) {
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    for (let col = 0; col < cols; col++) {
      const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
      const cl = Math.cos(lat)
      const px = cl * Math.cos(lon)
      const py = Math.sin(lat)
      const pz = cl * Math.sin(lon)
      const turb = noise.sample(px * 3.1, py * 3.1, pz * 3.1) * 0.05
      const warped = lat + turb
      const b = noise.sample(0.3, warped * 5.5, 1.7) * 0.7 + noise.sample(2.1, warped * 13.0, 0.4) * 0.3
      const bandIndex = Math.min(3, Math.max(0, Math.floor(((b * 2.4 + 1) / 2) * 4)))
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
  }
  return { height, terrain }
}
