import { auroraSeen } from './aurora'
import type { DeckSpot } from './deckStorms'
import type { Lightning, Thunder } from './lightning'
import { FROM_R, OVAL, STEPS_S } from './living.constants'
import { newSpot, spotInto, type LivingFrame } from './livingFrame'
import type { LivingWorld } from './livingWorld'
import { meteorAt, meteorShows } from './meteors'
import type { SeaStorm } from './seaStorms'
import { workOf } from './vents'

/* The weather of one moment, as it is drawn. */
export interface Weather {
  storms: readonly SeaStorm[]
  spots: readonly DeckSpot[]
  clouds: () => readonly Thunder[]
}

const spot = newSpot()

/* A number that moves on only when what is drawn has moved: a picture made on demand is made again for what is in view and at work, not for a quiet volcano, a storm behind the globe or a flash by day. */
export function stepOf(f: LivingFrame, world: LivingWorld, weather: Weather | null, lightning: Lightning, seed: number, changing: boolean): number {
  const { seconds, s } = f
  const { R } = s
  let step = 7
  const add = (n: number): void => {
    step = (Math.imul(step, 31) + n) | 0
  }
  const moves = (what: number, shown: boolean, perS: number): void => {
    if (shown) {
      add(what)
      add(Math.floor(seconds * perS))
    }
  }
  const near = (o: { lon: number; lat: number }): number => spotInto(spot, s, o.lon, o.lat).z
  moves(1, changing, STEPS_S.change)
  moves(2, auroraSeen(f, seed, world.polar), STEPS_S.aurora)
  if (weather === null) {
    return step
  }
  moves(3, R >= FROM_R.storm && weather.storms.some((o) => near(o) > -o.r), STEPS_S.storm)
  moves(4, R >= FROM_R.oval && world.deck !== null && world.deck.ovals.some((o) => o.r * R >= OVAL.leastPx && near(o) > -o.r), STEPS_S.oval)
  moves(5, R >= FROM_R.storm && weather.spots.some((o) => near(o) > 0), STEPS_S.spot)
  moves(6, R >= FROM_R.plume && world.vents.some((o) => workOf(o, seconds) > 0 && near(o) > -0.6), STEPS_S.vent)
  const meteor = R >= FROM_R.meteor && world.meteorS > 0 ? meteorAt(seed, seconds, world.meteorS) : null
  moves(7, meteor !== null && meteorShows(f, meteor), STEPS_S.meteor)
  const flash = R >= FROM_R.bolt ? lightning.at(f, seed, weather.clouds) : null
  if (flash !== null) {
    add(flash.bolt.key)
    add(Math.ceil(flash.bolt.level * STEPS_S.flash))
  }
  return step
}
