import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { Flag, Kind } from '../../sim/bodies'
import { active } from '../planetSystems/record'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { hostFacts } from './facts'
import { readMoonsOf } from './moonRead'
import { readHost } from './read'
import { readRogue } from './rogueRead'
import { LIFE_STRIDE, LIFE_SYSTEM_ID, LIFE_TICK_ORDER } from './types'

const PHASE_SHIFT = 0.25

/* The life tick (LB-7): runs every second of game time and reads each star and white dwarf with a record (its planets, then its moons, LB-8 P2c) and each rogue planet once every LIFE_STRIDE ticks, on a grid fixed by the system's id and the tick's number (a white dwarf keeps its star's system id, so its phase holds), so the speed cost stays a fraction of a step. Reads between the grid's (a hit on a world, a flip of its traits) come from the hooks and move the record's `lifeAt`, which each read starts from. It reads only sim state through keyed hashes and never draws an Rng or touches a body, so the universe's state hashes stay put. */
export const lifeSystem: System = {
  id: LIFE_SYSTEM_ID,
  phase: 'post',
  order: LIFE_TICK_ORDER,
  rateHz: 1,
  update(region: Region): void {
    if (!active(region)) {
      return
    }
    const { bodies } = region
    const { kind, id, flags } = bodies
    const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
    const now = region.time
    const tick = Math.floor(now + PHASE_SHIFT)
    for (let i = 0; i < bodies.count; i++) {
      const rogue = kind[i] === Kind.Planet && (flags[i] & Flag.Rogue) !== 0
      if (kind[i] !== Kind.Star && kind[i] !== Kind.WhiteDwarf && !rogue) {
        continue
      }
      const record = records.get(id[i])
      if (record === undefined) {
        continue
      }
      const late = (tick + record.sysId) % LIFE_STRIDE
      if (rogue) {
        if (late === 0) {
          readRogue(region, i, record, now)
        }
        continue
      }
      if (record.life === undefined || late !== 0) {
        continue
      }
      const facts = hostFacts(region, i, record)
      if (facts !== undefined) {
        readHost(region, facts, now, facts.traits)
      }
      readMoonsOf(region, i, record, now, facts)
    }
  },
}
