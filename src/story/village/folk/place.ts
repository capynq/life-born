import { Draws } from '../../../render/closer/draws'
import { hash32 } from '../../../sim/rng'
import type { Ground } from '../../land/ground/ground'
import type { Here } from '../../land/here'
import { apart, offBy } from '../lay/lie'
import { Giving } from '../meet/giving'
import { Greeting } from '../meet/greeting'
import { mannerOf, type Manner } from '../meet/manner'
import type { Memory } from '../meet/memory'
import { Crafts } from '../roles/crafts'
import type { Kin } from '../roles/role'
import type { Sparks } from '../roles/sparks'
import { keyOf } from '../gifts'
import type { Hamlet, People } from '../village'
import { boatsOf, type Boat } from './boats'
import { errand, placeOf, type Spot } from './errands'
import { ABOUT, COUNT } from './folk.constants'
import { looksOf } from './looks'
import { Person } from './person'

/* A village and how it takes a stranger. */
export interface Place extends Spot {
  /* Whose village it is. */
  key: string
  memory: Memory
  manner: Manner
  greeting: Greeting
  giving: Giving
  crafts: Crafts
  boats: Boat[]
  /* Time it has not lived through yet: far off the picture it goes on in longer steps. */
  owed: number
}

/* The ground they live on, and who they are. */
interface Settling {
  g: Ground
  people: People
  here: Here
  sparks: Sparks
  /* Who is what there today. */
  kin: () => Kin
}

const headsOf = ({ huts }: Hamlet): number => Math.min(COUNT.most, Math.round(huts.length * COUNT.hut))

/* As many as its houses hold, the new ones each before his door. */
function fill({ hamlet, folk }: Place, { people, kin }: Pick<Settling, 'people' | 'kin'>): void {
  for (let id = folk.length; id < headsOf(hamlet); id++) {
    const draws = new Draws(hash32(hamlet.seed, id + 100))
    const who = new Person(id, looksOf(people, draws), { hamlet, hut: hamlet.huts[id % hamlet.huts.length] }, draws)
    who.put(offBy(who.home.hut.out, (draws.next() - 0.5) * ABOUT.door[0], draws.next() * ABOUT.door[1]))
    folk.push(who)
  }
  const now = kin()
  for (const who of folk) {
    who.role = who.looks.child ? null : (now[who.id] ?? null)
  }
}

/* All of a village, each in the middle of something. */
export function settle(hamlet: Hamlet, memory: Memory, { g, people, here, sparks, kin }: Settling): Place {
  const spot = placeOf(hamlet, g.trees, here)
  const crafts = new Crafts(spot, here, sparks)
  const host = Object.assign(spot, { crafts })
  const place: Place = Object.assign(host, { key: keyOf(people, hamlet), memory, manner: mannerOf(people.lean, memory.trust), greeting: new Greeting(spot, here), giving: new Giving(host, memory, kin, { here, sparks }), boats: boatsOf(hamlet, people, here), owed: 0 })
  fill(place, { people, kin })
  for (const who of place.folk) {
    const todo = place.crafts.todo(who) ?? errand(who, place)
    who.todo = todo.slice(Math.floor(who.draws.next() * todo.length))
    if (who.stop !== undefined) {
      who.put(who.stop.at)
      who.since = who.draws.next() * who.stop.lasts * 0.8
    }
  }
  return place
}

/* The same village on the ground as it is now. Only one whose house is another leaves what he was at there. */
export function renew(place: Place, hamlet: Hamlet, { g, people, here, kin }: Settling): Place {
  const { hamlet: { huts: before }, folk } = place
  Object.assign(place, placeOf(hamlet, g.trees, here), { folk: folk.filter((k, n) => n < headsOf(hamlet) || k.called) })
  for (const who of place.folk) {
    const { out } = who.home.hut
    const same = hamlet.huts.find((k) => apart(k.out, out) < 1)
    who.home = { hamlet, hut: same ?? hamlet.huts[who.id % hamlet.huts.length] }
    if (same === undefined && !who.called) {
      who.put(who.hidden ? who.home.hut.out : who)
      who.set([])
    }
  }
  if (before.length !== hamlet.huts.length) {
    place.boats = boatsOf(hamlet, people, here)
  }
  fill(place, { people, kin })
  return place
}
