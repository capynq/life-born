import { ANSWER } from '../dash/answer/answer.constants'
import type { Act } from '../hints/cue'
import { isFirstMending } from './firstMending'

export type WishId = 'air' | 'fuel' | 'wound' | 'dusk' | 'ground' | 'mend' | 'up' | 'people' | 'mask' | 'cloak' | 'old' | 'station' | 'yard' | 'leap' | 'sow' | 'wait' | 'star' | 'look'

export type Garbed = 'none' | 'seen' | 'had'

export type Tank = 'air' | 'fuel'

/* All the list asks about him, her and the star they are at. */
export interface Known {
  times(act: string): number
  air: number
  fuel: number
  /* How many of her parts are hurt, and that she flies on safely all the same. */
  hurt: number
  flies: boolean
  /* Iron: in his sight or his hands, known to lie somewhere here, only to be looked for, or nowhere left; and that there is water to go to. */
  iron: 'sight' | 'known' | 'guess' | 'none'
  water: boolean
  /* She stands on a ground, or hangs low over it. */
  down: boolean
  /* He may know that people live on this world, or read of them on another here. */
  people: boolean
  /* A world here that he looked at would bear life if he brought it; or life grows on one, and nobody lives there yet. */
  sow: boolean
  grows: boolean
  /* The old ship's world is known, or her lens is in her hold and she is ripe for it; and she has her eye. */
  old: boolean
  eye: boolean
  /* What stands at this star: none that he has seen, seen, or he had from it what it is there for. */
  station: 'none' | 'seen' | 'had'
  /* It is alive: makers live there. */
  yard: boolean
  /* The same of the gleam in the cleft as of the lens. */
  cleft: boolean
  leaps: boolean
  /* A piece for his suit: he saw it lie here, or those who live here may sew it for him; and he has it. */
  mask: Garbed
  cloak: Garbed
  /* Something here was not looked at yet; and he has read something new since he wished to. */
  fresh: boolean
  looked: boolean
  /* The star is near its end: nothing comes of its worlds any more. */
  ends: boolean
  /* A mark on him that does not go by itself; and it grows dark while he is out, on a ground where something comes with it. */
  wound: boolean
  dark: boolean
  /* What he sees or passes just now. */
  hand: WishId | null
}

export interface Wish {
  id: WishId
  /* It came true. */
  done(k: Known): boolean
  /* It can be had from here. */
  can(k: Known): boolean
  /* Deeds that send him somewhere, and serve it where it is; and that it is had on a ground, so that from space he goes down for it. */
  serves: readonly Act[]
  below: boolean
}

/* Down to a ground, and back into her and up from one: what cannot be had here leads over these. */
const DOWN: readonly Act[] = ['go', 'land']
const AWAY: readonly Act[] = ['aboard', 'rise']
const PARTED: readonly Act[] = ['take', 'set', 'weld']
/* All deeds that send him somewhere. */
const SENDS: ReadonlySet<Act> = new Set<Act>([...DOWN, ...AWAY, ...PARTED, 'visit', 'dock', 'map', 'leap'])

const did = (act: Act) => (k: Known): boolean => k.times(act) > 0
const always = (): boolean => true
const never = (): boolean => false

/* Below this a tank goes before all else: until he first mended her, all of her, only one that is all but empty does, so that the first thing he does on a ground is one he can finish. */
export const lowOf = ({ times, hurt }: Pick<Known, 'times' | 'hurt'>): number => (isFirstMending(times, hurt > 0) ? ANSWER.last : ANSWER.low)

export const TANKS: Record<Tank, Wish> = {
  air: { id: 'air', done: (k) => k.air >= ANSWER.well, can: (k) => k.water, serves: ['scoop', 'stow'], below: true },
  fuel: { id: 'fuel', done: (k) => k.fuel >= ANSWER.well, can: always, serves: ['skim', 'go'], below: false },
}

/* What else can not wait: he is hurt, and the dark comes. */
export const CARES: readonly Wish[] = [
  { id: 'wound', done: (k) => !k.wound, can: always, serves: ['mend', 'aboard'], below: true },
  { id: 'dusk', done: (k) => !k.dark, can: always, serves: ['aboard', 'sleep'], below: true },
]

const PRESSES: ReadonlySet<WishId> = new Set([...Object.values(TANKS), ...CARES].map((k) => k.id))
/* It goes before what he wished for, which waits beneath it until this one is done. */
export const presses = (id: WishId): boolean => PRESSES.has(id)

/* All he wishes for, one after the other. What is done is passed over, and what cannot be had here is not wished for. */
export const WISHES: readonly Wish[] = [
  { id: 'ground', done: did('land'), can: always, serves: DOWN, below: true },
  { id: 'up', done: did('rise'), can: always, serves: AWAY, below: false },
  { id: 'people', done: did('visit'), can: (k) => k.people, serves: ['visit'], below: true },
  { id: 'mask', done: (k) => k.mask === 'had', can: (k) => k.down && k.mask === 'seen', serves: ['take'], below: true },
  { id: 'cloak', done: (k) => k.cloak === 'had', can: (k) => k.down && k.cloak === 'seen', serves: ['visit', 'take'], below: true },
  /* Nobody lives here: until he has met the first people he makes a world of his own ready for one. */
  { id: 'sow', done: (k) => k.grows || k.people, can: (k) => k.sow && !k.fresh && k.times('visit') === 0, serves: [], below: true },
  { id: 'wait', done: (k) => k.people, can: (k) => k.grows && !k.fresh && k.times('visit') === 0, serves: ['aboard', 'sleep'], below: true },
  { id: 'old', done: (k) => k.eye, can: (k) => k.old, serves: PARTED, below: true },
  { id: 'station', done: (k) => k.station === 'had', can: (k) => k.station === 'seen' && !k.yard, serves: ['dock'], below: false },
  { id: 'yard', done: (k) => k.station === 'had', can: (k) => k.station === 'seen' && k.yard, serves: ['dock'], below: false },
  /* While she can not fly on, or iron lies before him, it goes before all these (`urgent`). */
  { id: 'mend', done: (k) => k.hurt === 0, can: (k) => k.iron === 'sight' || k.iron === 'known', serves: PARTED, below: true },
  { id: 'leap', done: (k) => k.leaps, can: (k) => k.eye && k.cleft, serves: PARTED, below: true },
  /* Once he has been at another star, this one is looked at first. */
  { id: 'star', done: never, can: (k) => k.leaps && (k.times('leap') === 0 || !k.fresh), serves: ['map', 'leap'], below: false },
  { id: 'look', done: (k) => k.looked, can: (k) => k.fresh, serves: DOWN, below: false },
]

const byId = new Map<WishId, Wish>([...Object.values(TANKS), ...CARES, ...WISHES].map((k) => [k.id, k]))
export const wishBy = (id: WishId): Wish => byId.get(id) ?? WISHES[0]

/* The tank that goes before all else; one that is wished for stays so until there is enough of it. */
function tankOf(k: Known, now: WishId | null): Wish | null {
  const line = lowOf(k)
  const low = (['air', 'fuel'] as const).filter((of) => TANKS[of].can(k) && (k[of] < line || (now === of && !TANKS[of].done(k))))
  const [first] = low.sort((a, b) => k[a] - k[b])
  return now !== null && low.some((of) => of === now) && k[first] > ANSWER.bare ? wishBy(now) : first === undefined ? null : TANKS[first]
}

/* What can not wait. The one he is at stays, but what is the more deadly goes before it: air that runs out before a wound or the dark, and any tank that is as good as empty. */
function pressOf(k: Known, now: WishId | null): Wish | null {
  const tank = tankOf(k, now)
  if (tank !== null && (tank.id === now || k[tank.id as Tank] < (tank.id === 'air' ? ANSWER.gasps : ANSWER.last))) {
    return tank
  }
  const cares = CARES.filter((w) => !w.done(k))
  return cares.find((w) => w.id === now) ?? cares[0] ?? tank
}

/* What is at hand goes before the order, once he stood on a ground, but not before his first mending, nor while she can not fly on. */
function handOf(k: Known): Wish | null {
  const { hand, times, hurt, iron, flies } = k
  if (hand === null || times('land') === 0 || (iron !== 'none' && (!flies || isFirstMending(times, hurt > 0)))) {
    return null
  }
  const wish = wishBy(hand)
  return wish.done(k) || !wish.can(k) ? null : wish
}

/* She is hurt, and can not fly on safely or has the iron before her. */
const urgent = (k: Known): boolean => k.times('land') > 0 && k.hurt > 0 && (k.iron === 'sight' || (!k.flies && k.iron !== 'none'))

/* Until he met his first people he looks from world to world: what else is there calls him only in passing (`handOf`), or once all is read, or when the star has no time left. */
const LATER: ReadonlySet<WishId> = new Set(['old', 'station', 'yard', 'leap', 'star'])
const searches = (k: Known): boolean => k.fresh && !k.looked && !k.ends && k.times('visit') === 0

/* Where all is read and nothing calls him, he goes on for what would open the way out. */
const lastOf = ({ eye }: Known): Wish => wishBy(eye ? 'leap' : 'old')

/* What he wishes for now: there is always one. `now` is what he wished for so far. */
export const wishOf = (k: Known, now: WishId | null = null): Wish => pressOf(k, now) ?? handOf(k) ?? (urgent(k) ? wishBy('mend') : WISHES.find((w) => !w.done(k) && w.can(k) && !(LATER.has(w.id) && searches(k))) ?? lastOf(k))

/* Whether a deed that sends him somewhere is on the way to what he wishes for: `down`: he is on a ground, `here`: it can be had on this one. All other deeds are free. */
export const leadsTo = ({ serves, below }: Wish, act: Act, { down, here }: { down: boolean; here: boolean }): boolean =>
  !SENDS.has(act) || serves.includes(act) || (down ? !here && AWAY.includes(act) : below && DOWN.includes(act))
