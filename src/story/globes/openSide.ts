import { closeLightInto } from '../../render/closeGlobeShade'
import { projectGlobeCell } from '../../render/worldGlobe'
import type { PortraitSurface } from '../../render/surfaceSlot'
import { BIOME } from '../../surface/biomes'
import { TAU } from '../base/math'
import { OPEN_SIDE } from './globes.constants'

const ICE: readonly number[] = [BIOME.seaIce, BIOME.iceSheet, BIOME.alpine]
const SEA: readonly number[] = [BIOME.ocean, BIOME.lake]

/* What the lit half before the viewer holds: open sea and bare land, more in its middle than at its rim. */
function worthOf({ cols, rows }: { cols: number; rows: number }, biomes: ArrayLike<number>, globe: Parameters<typeof projectGlobeCell>[0]): number {
  const at = { x: 0, y: 0, front: false, lit: 0 }
  let sea = 0
  let land = 0
  for (let row = 0; row < rows; row += OPEN_SIDE.stride) {
    const area = Math.sin(((row + 0.5) / rows) * Math.PI)
    for (let cell = row * cols; cell < (row + 1) * cols; cell += OPEN_SIDE.stride) {
      if (ICE.includes(biomes[cell])) {
        continue
      }
      const { front, lit, x, y } = projectGlobeCell(globe, cols, rows, 0.5, cell, at)
      const seen = front && lit > 0 ? area * Math.sqrt(Math.max(0, 1 - x * x - y * y)) * Math.min(1, lit * 2) : 0
      sea += SEA.includes(biomes[cell]) ? seen : 0
      land += SEA.includes(biomes[cell]) ? 0 : seen
    }
  }
  return sea * OPEN_SIDE.sea + land + OPEN_SIDE.both * Math.min(sea, land)
}

/* How far a world is to be turned, in radians, so that its open sea and its bare land lie in the light toward the viewer: the side with most of both. A world that shows its star one face is left as it is. */
export function openSide(slot: PortraitSurface, light: { x: number; y: number }, time: number): number {
  const { current: surface, climateMap: climate } = slot
  if (surface === null || climate === null || slot.locked) {
    return 0
  }
  const { cols, rows } = surface
  const lit = closeLightInto({ x: 0, y: 0, z: 0 }, light, slot.tilt, slot.orbitSeasonAt(time))
  const spin = time / slot.day
  let best = -1
  let turn = 0
  for (let k = 0; k < OPEN_SIDE.ways; k++) {
    const way = k / OPEN_SIDE.ways
    const worth = worthOf({ cols, rows }, climate.biome, { R: 1, rotTurns: spin + way, lx: lit.x, ly: lit.y, lz: lit.z })
    if (worth > best) {
      best = worth
      turn = way * TAU
    }
  }
  return turn
}
