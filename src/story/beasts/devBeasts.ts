import type { RigPrep } from '../../render/closeBodyRig'
import { LAND_RUNG } from '../../surface/lifeGate'
import { planetSeed } from '../../surface/seed'
import { bakeGround } from '../land/ground/bakeGround'
import { MIDDLE } from '../land/ground/ground.constants'
import { Here } from '../land/here'
import { Lands } from '../land/lands'
import { MAP } from '../land/spot'
import { SOUGHT } from './herd/herd.constants'
import { herdsOn } from './herd/place'

const CELLS = MAP.cols * MAP.rows

function living(prep: RigPrep): RigPrep {
  const { cls, look } = prep
  return look !== undefined && (cls === 'temperate' || cls === 'ocean') ? { ...prep, look: { ...look, life: Math.max(LAND_RUNG, look.life ?? 0) } } : prep
}

/* `&beasts` in the address: what is wet and warm bears life on land already, and she comes down where a herd lives; if none is found, where she was sent. */
export function seekBeasts(): void {
  const { open, step } = Lands.prototype
  Lands.prototype.step = function (dt, prep, ship, turn) {
    step.call(this, dt, prep === null ? null : living(prep), ship, turn)
  }
  Lands.prototype.open = function (sent, cell, how, news) {
    const fall = { ...sent, prep: living(sent.prep) }
    const { starSeed, seedIndex } = fall.prep
    for (let k = 0; k < SOUGHT.most; k++) {
      const here = new Here()
      const at = (cell + k * SOUGHT.apart) % CELLS
      here.ground = bakeGround({ ...fall, cell: at, find: true, people: news.people, ship: MIDDLE })
      if (herdsOn({ here, ship: MIDDLE, wreck: null }, MIDDLE, planetSeed(starSeed, seedIndex), here.ground.spot).length > 0) {
        return open.call(this, fall, at, { ...how, home: null, marks: false }, news)
      }
    }
    open.call(this, fall, cell, how, news)
  }
}
