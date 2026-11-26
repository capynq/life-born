import type { LifeCause } from '../../systems/life'

/* A world's step on the ladder: `from` and `to` are rungs (a tick may climb several at once), `mode` is the ladder it was on (1 surface, 2 under ice) when it rose or fell, `cause` why it fell. `index` is the world's life slot: a planet index below 8, a moon's 64 + 8 x slot + moon (`hostId` its parent's host), a rogue's 128 + its origin slot (`hostId` the rogue itself, `sysId` its origin's); systems/moons.ts reads it (lifeSlotKind, isPlanetLifeSlot). */
export interface LifeStep {
  sysId: number
  hostId: number
  index: number
  from: number
  to: number
  mode: number
  x: number
  y: number
}

declare module '../../engine/events' {
  interface EventMap {
    lifeRose: LifeStep
    lifeFell: LifeStep & { cause: LifeCause }
  }
}

export const LIFE_SYSTEM_ID = 'life.tick'
export const LIFE_TICK_ORDER = 29
/* A host is read once every LIFE_STRIDE ticks (about 33 Myr of a world's time): spells and rungs move on scales of hundreds of game seconds, and the stride keeps the tick's cost well under 1% of a step. */
export const LIFE_STRIDE = 12
