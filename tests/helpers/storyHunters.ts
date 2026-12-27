import type { Threat } from '../../src/story/beasts/herd/fright'
import { Danger } from '../../src/story/danger/danger'
import { Deeds } from '../../src/story/deeds/deeds'
import { Hunters } from '../../src/story/hunters/hunters'
import { kinOf } from '../../src/story/hunters/kin'
import { Stalk } from '../../src/story/hunters/ways/stalk'
import type { Ground } from '../../src/story/land/ground/ground'
import { offBy } from '../../src/story/village/lay/lie'
import { DT } from './storyAfoot'
import { MEADOW } from './storyBeasts'
import { sparked } from './storyRod'

const WORLDS = Array.from({ length: 200 }, (_, k) => k + 1)
/* The first worlds where one hunts alone, where some hunt together, and where none does. */
export const ALONE = WORLDS.find((k) => kinOf(k)?.many === 1) ?? 0
export const TOGETHER = WORLDS.find((k) => (kinOf(k)?.many ?? 0) > 2) ?? 0
export const NONE = WORLDS.find((k) => kinOf(k) === null) ?? 0

/* He among a herd with the rod, and the hunters of a world about them. */
export function hunted(world = ALONE, { ground = MEADOW, sunny = true }: { readonly ground?: Ground; readonly sunny?: boolean } = {}) {
  const foes: { all: readonly Threat[] } = { all: [] }
  const r = sparked(ground, false, false, { get foes() { return foes.all } })
  const { works, beasts, gear, ship, pilot } = r
  const deeds = new Deeds()
  const danger = new Danger({ works, deeds, calm: false, year: () => 100, folk: () => [] })
  const hunters = new Hunters({ works, beasts, danger, deeds, gear, folk: () => [], year: () => 100, sunny: () => sunny })
  const state = { asleep: false, there: true, out: true }
  /* She stands far off, so that her light holds nothing off. */
  Object.assign(ship, offBy(r.herd.home, 330, 0))
  hunters.arrive(world, 5, ship, { time: 0, first: true })
  const step = (f = false): void => {
    foes.all = hunters.threats
    r.step(f)
    hunters.step(DT, { guests: { pilot: state.out ? pilot : null, ship, aloft: false } as never, asleep: state.asleep, there: state.there })
  }
  /* Until `each` says so, and whether it did. */
  const run = (s: number, each: () => boolean | void = () => undefined, f = false): boolean => {
    for (let k = 0; k < s / DT; k++) {
      step(f)
      if (each() === true) {
        return true
      }
    }
    return false
  }
  /* It is night, they are out after him, and he stands alone far from her and from the herd. */
  const stalked = (seed = 3, nights = 1): Stalk => {
    const { evening, dens: { pack } } = hunters
    r.alone()
    Object.assign(evening, { hour: 'night', s: 2, nights, lasts: 1e4 })
    run(45)
    const stalk = new Stalk(seed, () => (hunters as unknown as { takes(): void }).takes())
    hunters.hunt = stalk
    Object.assign(pack ?? {}, { mood: 'hunt', night: nights, pluck: 3 })
    pack?.beasts.forEach((who, n) => {
      Object.assign(who, offBy(pilot, 74, n * 20), { crouch: 0 })
      who.sets(null)
    })
    return stalk
  }
  return { ...r, hunters, deeds, danger, state, step, run, stalked }
}
