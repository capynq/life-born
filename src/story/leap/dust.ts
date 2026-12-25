import { hash, TAU } from '../base/math'
import type { Puffs } from '../land/craft/puffs'
import { FORE } from '../land/ground/ground.constants'
import type { Here } from '../land/here'
import { SPRAY } from '../land/land.constants'
import type { Pilot } from '../land/pilot/pilot'
import type { Tracks } from '../land/view/tracks'

/* What his boots throw up all round when they leave the ground or strike it, `hard` 0 to 1: a flat ring of dust, or water. */
export function kick(pilot: Pilot, here: Here, puffs: Puffs, tracks: Tracks, hard: number): void {
  const { col, row } = pilot
  const wet = here.wet(col, row) > 0
  const salt = Math.round(col * 7 + row * 13)
  const many = Math.round(6 + 16 * hard)
  for (let k = 0; k < many; k++) {
    const a = ((k + hash(salt + k, 91)) / many) * TAU
    const v = (18 + 34 * hard) * (0.7 + 0.6 * hash(salt + k, 92))
    const out = { x: col + Math.cos(a) * 3, y: row + Math.sin(a) * 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * FORE }
    puffs.add(
      wet
        ? { ...out, z: 1, vz: (20 + 34 * hash(salt + k, 93)) * (0.5 + hard), life: 0.8, r: 0.8, grow: 0.4, c: SPRAY[k % 2], a: 0.85, fall: 90 }
        : { ...out, z: 0, vz: 3 + 6 * hard, life: 0.45 + 0.6 * hard, r: 1.3, grow: 2 + 3 * hard, c: puffs.dust, a: 0.6 },
    )
  }
  if (wet) {
    tracks.ring(col, row)
  } else {
    tracks.print(col - 2, row)
    tracks.print(col + 2, row)
  }
}
