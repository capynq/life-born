import type { Field } from '../../../render/closer/land/field'
import { wallFacing } from '../../../render/closer/light/normals'
import { M, WATERS } from '../../../render/closer/mats.constants'
import { clamp } from '../../base/math'
import { FORE, MIDDLE } from '../../land/ground/ground.constants'
import { ROCK } from '../yonder.constants'
import type { CleftPlan } from './cleftPlan'

/* From here on it is solid rock, however ragged its shore. */
const SOLID = ROCK.ragged + ROCK.beach

/* How far a place lies within the rock the cleft needs about it: along the old prints, round the landing, and on both its sides with all its islands (`inside`). At 0 and below that it stays sea. The nearest prints are only looked for beside them, and nothing is asked where it is solid already. */
function rockOf(plan: CleftPlan): (inside: number, col: number, row: number) => number {
  const { trail, noise } = plan
  const [cols, rows] = [trail.map((o) => o.col), trail.map((o) => o.row)]
  const [left, right] = [Math.min(...cols) - ROCK.prints, Math.max(...cols) + ROCK.prints]
  const [above, below] = [Math.min(...rows) - ROCK.prints * FORE, Math.max(...rows) + ROCK.prints * FORE]
  return (inside, col, row) => {
    let rock = ROCK.sides + inside
    const far = Math.hypot(col - MIDDLE.col, (row - MIDDLE.row) / FORE)
    if (rock < SOLID && far < ROCK.landing + ROCK.wide / 2) {
      rock = Math.max(rock, ROCK.landing + (noise.fbm(col / ROCK.bays, row / ROCK.bays + 5) - 0.5) * ROCK.wide - far)
    }
    if (rock < SOLID && col > left && col < right && row > above && row < below) {
      rock = trail.reduce((most, o) => Math.max(most, ROCK.prints - Math.hypot(col - o.col, (row - o.row) / FORE)), rock)
    }
    return rock
  }
}

const stuffAt = (n: number): number => (n > 0.56 ? M.rockA : n > 0.42 ? M.rockB : M.rockC)

/* A cleft runs through rock. Where the sea or molten rock would lie about it, land rises out of that: he can go wherever the cleft asks him to. */
export function raiseDry(f: Field, plan: CleftPlan, inside: Float32Array): void {
  const { noise } = plan
  const rockAt = rockOf(plan)
  for (let row = 0; row < f.h; row++) {
    for (let col = 0; col < f.w; col++) {
      const o = row * f.w + col
      if (!WATERS.has(f.matTop[o])) {
        continue
      }
      const rock = rockAt(inside[o], col, row)
      const up = rock <= 0 || rock >= SOLID ? rock : rock - noise.fbm(col / ROCK.waves, row / ROCK.waves + 21) * ROCK.ragged
      if (up <= 0) {
        continue
      }
      const high = clamp(up / ROCK.beach) * ROCK.high + (noise.at(col / 7, row / 7 + 13) - 0.5) * ROCK.uneven
      f.top[o] = f.ground[o] = f.base[o] = f.eave[o] = Math.max(1, Math.round(high))
      f.matTop[o] = up < ROCK.wet ? M.sandDark : up < ROCK.sand ? M.sand : stuffAt(noise.fbm(col / 23, row / 23))
      f.matWall[o] = M.rockB
      f.wallTo[o] = wallFacing(col - MIDDLE.col, row - MIDDLE.row)
    }
  }
}
