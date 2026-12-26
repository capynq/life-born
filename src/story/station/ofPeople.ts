import { homeKindAt } from '../../app/homeKind'
import { CIV_FLAG, CIV_ROW_COLUMNS } from '../../features/civs/frame'
import { hueOf } from '../../render/closer/fromWorld'
import { STAGE } from '../../systems/civ/config'
import { ChargeBook } from '../../ui/shieldCharge'
import { chargeRowsOf } from '../../ui/shieldPixels'
import type { FrameData } from '../../worker/protocol'
import type { StorySystem } from '../system/storySystem'
import { dyeOf } from '../village/dyes'
import type { StationKept } from './kept'
import { newYard } from './yard/growth'
import type { Makers } from './yard/yard'
import { stationSlot } from './where'

/* Where each of these stands in a people's row of the frame. */
const AT = { id: 0, parent: 1, slot: 3, stage: 6, since: 7, born: 8, flags: 12, home: 25 } as const
/* Whoever is far on by now left its world somewhere between its birth and that. */
const LONG_AGO = 0.5

type Rows = Pick<FrameData, 'civRows'>

/* The living people whose first world is at this star, if it has reached the stars. */
export function makersAt({ civRows: rows }: Rows, seed: number, sysId: number): Makers | null {
  for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
    const of = (at: number): number => rows[o + at]
    const stage = of(AT.stage)
    if (of(AT.home) === sysId && stage >= STAGE.spacefaring && stage < STAGE.ended) {
      const [civ, slot, since, born] = [of(AT.id), of(AT.slot), of(AT.since), of(AT.born)]
      const home = of(AT.parent) >= 0 ? null : homeKindAt(seed, sysId, slot, (of(AT.flags) & CIV_FLAG.ice) !== 0)
      return {
        civ, slot, dye: dyeOf({ hue: hueOf(seed, civ) }),
        sign: chargeRowsOf(new ChargeBook(seed).of(civ, home), true),
        risen: stage === STAGE.spacefaring ? since : born + (since - born) * LONG_AGO,
      }
    }
  }
  return null
}

/* What stands at this star: what already did, or else the yard of the people that rose here. Another people than the one before it builds its own. */
export function standsAt(was: StationKept | undefined, makers: Makers | null, system: StorySystem): StationKept | undefined {
  if (makers === null || (was !== undefined && (was.kind !== 'yard' || was.yard?.civ === makers.civ))) {
    return was
  }
  const slot = system.facts.planets.some((p) => p.slot === makers.slot) ? makers.slot : stationSlot(system)
  return slot === null ? undefined : { kind: 'yard', slot, got: [], spent: false, small: null, yard: newYard(makers.civ, makers.risen) }
}
