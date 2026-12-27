import type { Cell } from '../../land/here'
import { FORE } from '../../land/ground/ground.constants'
import { apart } from '../../village/lay/lie'
import type { Beasts } from '../beasts'
import type { Beast, Led } from '../herd/beast'
import type { Land } from '../herd/footing'
import { HABITS } from '../herd/herd.constants'
import { TAME } from './tools.constants'
import { minds, walksTo } from './walks'

/* Those that know him: now and then one comes and looks at him, and one of a kind that follows goes where he goes. */
export class Friends {
  constructor(private readonly beasts: Beasts) {}

  step(): void {
    const { herds, pilot } = this.beasts
    if (pilot === null || herds.some((k) => k.leader !== null)) {
      return
    }
    for (const herd of herds) {
      if (herd.runs) {
        continue
      }
      for (const who of herd.beasts) {
        if (who.tame && who.led === null && who.shuns <= 0 && apart(who, pilot) < TAME.sees) {
          who.led = who.kind.quirk === 'follows' ? this.follows(who) : this.visits(who)
        }
      }
    }
  }

  /* Beside him on its own side, so that two of them do not stand in one place. */
  private beside(who: Beast, him: Cell, far: number): Cell {
    const side = who.col < him.col ? -1 : 1
    return { col: him.col + side * far, row: him.row + ((who.id % 3) - 1) * 6 * FORE }
  }

  private visits(who: Beast): Led {
    const { walk } = HABITS[who.kind.plan]
    let left = who.draws.within(TAME.stays)
    let s = 0
    who.shuns = who.draws.within(TAME.every)
    return {
      is: 'comes',
      step: (dt: number, land: Land): boolean => {
        const { pilot } = this.beasts
        s += dt
        if (pilot === null || left <= 0 || s > 20) {
          return false
        }
        who.heeds = pilot
        if (apart(who, pilot) > TAME.beside + (who.does === 'watch' ? TAME.room : 2)) {
          return walksTo(dt, who, land, this.beside(who, pilot, TAME.beside), walk * 1.3) < Infinity
        }
        left -= dt
        minds(dt, who, land, pilot)
        return true
      },
    }
  }

  private follows(who: Beast): Led {
    const { walk, run } = HABITS[who.kind.plan]
    return {
      is: 'comes',
      step: (dt: number, land: Land): boolean => {
        const { pilot } = this.beasts
        if (pilot === null || apart(who, pilot) > TAME.sees * 1.4) {
          return false
        }
        who.heeds = pilot
        const far = apart(who, pilot)
        if (far > TAME.heels + (who.does === 'walk' ? 0 : TAME.room)) {
          return walksTo(dt, who, land, this.beside(who, pilot, TAME.beside), far > TAME.run ? run : Math.max(walk * 1.5, Math.min(run, this.beasts.speed * 1.05))) < Infinity || far < TAME.run
        }
        minds(dt, who, land, pilot)
        return true
      },
    }
  }
}
