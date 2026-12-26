import type { Draws } from '../../../render/closer/draws'
import type { Cell, Here } from '../../land/here'
import { WET } from '../../land/ground/ground.constants'
import type { Tree } from '../../land/ground/ground'
import { inHomes } from '../homes'
import { onPlot } from '../lay/plot'
import { apart, footway, offBy } from '../lay/lie'
import { logsOf } from '../lay/raise'
import type { Hamlet } from '../village'
import { HEARTH, WELL } from '../village.constants'
import { DEEDS, LASTS, WOOD_REACH, type Deed } from './folk.constants'
import type { Person, Stop } from './person'

/* What there is to do about a village: the same for all who live in it. */
export interface Spot {
  hamlet: Hamlet
  /* Places on the logs, and about the fire where one may stand. */
  seats: Cell[]
  woods: readonly Tree[]
  /* Shallow places by the shore where they fill their jars. */
  shore: Cell[]
  /* Places about the well, if they have one. */
  well: Cell[]
  folk: Person[]
}

export function placeOf(hamlet: Hamlet, trees: readonly Tree[], here: Here): Spot {
  const { hearth, seed, water } = hamlet
  const seats = logsOf(hearth, seed).flatMap(({ col, row, turn }) => [-3, 2.5].map((k) => offBy({ col, row }, Math.cos(turn) * k, Math.sin(turn) * k)))
  const woods = trees.filter((t) => apart(t, hearth) < WOOD_REACH).sort((a, b) => apart(a, hearth) - apart(b, hearth)).filter((t) => footway((col, row) => here.wet(col, row), hearth, t, WET.shallow)).slice(0, 26)
  const shore: Cell[] = []
  for (let k = 0; water !== null && k < 90; k++) {
    const at = offBy(water, Math.cos(k * 2.4) * k * 0.4, Math.sin(k * 2.4) * k * 0.4)
    if (here.wet(at.col, at.row) === 1) {
      shore.push(at)
    }
  }
  const ring = hamlet.keepsakes?.well ?? null
  const well = ring === null ? [] : Array.from({ length: WELL.places }, (_, k) => offBy(ring, Math.cos(k * 0.9) * (ring.r + 3), Math.sin(k * 0.9) * (ring.r + 3))).filter((at) => !inHomes([hamlet], at) && here.wet(at.col, at.row) === 0)
  return { hamlet, seats, woods, shore, well, folk: [] }
}

const some = <T>(all: readonly T[], draws: Draws): T => all[Math.floor(draws.next() * all.length)]

/* Along a row or two of a field, a few strokes at each place, with a rest now and then. */
function field(who: Person, { hamlet }: Spot): Stop[] {
  const { draws } = who
  const p = some(hamlet.plots, draws)
  let a = (draws.next() * 1.8 - 0.9) * p.long
  let b = (draws.next() * 1.7 - 0.85) * p.wide
  const way = a > 0 ? -1 : 1
  const stops: Stop[] = []
  for (let k = 3 + Math.floor(draws.next() * 5); k > 0; k--) {
    const at = onPlot(p, a, b)
    const on = onPlot(p, a + way * 6, b)
    stops.push({ at, does: 'hoe', lasts: draws.within(LASTS.hoe), to: on, takes: 'hoe' })
    if (draws.next() < 0.45) {
      stops.push({ at, does: 'stand', lasts: draws.within(LASTS.rest), to: offBy(at, draws.next() - 0.5, draws.next() - 0.5) })
    }
    a += way * (5 + draws.next() * 9)
    if (Math.abs(a) > p.long * 0.92) {
      a -= way * 16
      b += b > 0 ? -p.strip : p.strip
    }
  }
  const { home } = who
  return draws.next() < 0.5 ? [...stops, { at: home.hut.out, does: 'lay', lasts: draws.within(LASTS.lay), to: home.hut, takes: 'sheaf' }] : stops
}

/* What was carried is laid down before one's own door, or by the fire. */
function bring(who: Person, { hamlet }: Spot, takes: Stop['takes']): Stop {
  const { draws, home } = who
  const fire = takes === 'wood' && draws.next() < 0.5
  const a = draws.next() * Math.PI * 2
  const at = fire ? offBy(hamlet.hearth, Math.cos(a) * (HEARTH.r + 5), Math.sin(a) * (HEARTH.r + 5)) : offBy(home.hut.out, draws.next() * 6 - 3, draws.next() * 3)
  return { at, does: 'lay', lasts: draws.within(LASTS.lay), to: fire ? hamlet.hearth : home.hut, takes }
}

/* From the well they were given, now and then still from the shore. */
function water(who: Person, place: Spot): Stop[] {
  const { draws } = who
  const { shore, well, hamlet } = place
  if (well.length > 0 && (shore.length === 0 || draws.next() < WELL.drawn)) {
    return [{ at: some(well, draws), does: 'draw', lasts: draws.within(LASTS.draw), to: hamlet.keepsakes?.well ?? hamlet.hearth, takes: 'jar' }, bring(who, place, 'jar')]
  }
  const at = some(shore, draws)
  return [{ at, does: 'draw', lasts: draws.within(LASTS.draw), to: { col: at.col * 2 - place.hamlet.hearth.col, row: at.row * 2 - place.hamlet.hearth.row }, takes: 'jar' }, bring(who, place, 'jar')]
}

function wood(who: Person, place: Spot): Stop[] {
  const { draws } = who
  const tree = some(place.woods, draws)
  const side = tree.col > place.hamlet.hearth.col ? -1 : 1
  return [{ at: { col: tree.col + side * 5, row: tree.row + 1 }, does: 'chop', lasts: draws.within(LASTS.chop), to: tree, takes: 'hoe' }, bring(who, place, 'wood')]
}

/* On a log if there is room, else on one's feet by the fire. */
function fire(who: Person, { hamlet, seats, folk }: Spot): Stop[] {
  const { draws } = who
  const free = seats.filter((s) => folk.every((f) => f.stop === undefined || apart(f.stop.at, s) > 3))
  const a = draws.next() * Math.PI * 2
  const by = HEARTH.log + 5 + draws.next() * 6
  return free.length > 0 && draws.next() < 0.8
    ? [{ at: some(free, draws), does: 'sit', lasts: draws.within(LASTS.sit), to: hamlet.hearth }]
    : [{ at: offBy(hamlet.hearth, Math.cos(a) * by, Math.sin(a) * by), does: 'stand', lasts: draws.within(LASTS.talk), to: hamlet.hearth }]
}

const inside = ({ home, draws }: Person): Stop[] => [{ at: home.hut.out, does: 'stand', lasts: 0 }, { at: home.hut.door, does: 'inside', lasts: draws.within(LASTS.inside) }, { at: home.hut.out, does: 'stand', lasts: draws.next() * 2 }]

/* Over to one who stands still, for a talk. */
function talk(who: Person, { folk }: Spot): Stop[] {
  const { draws } = who
  const idle = folk.filter((f) => f !== who && !f.hidden && f.gait === 0 && f.does !== 'draw')
  if (idle.length === 0) {
    return []
  }
  const other = some(idle, draws)
  const at = offBy(other, draws.next() < 0.5 ? -8 : 8, draws.next() * 6 - 3)
  const lasts = draws.within(LASTS.talk)
  if (other.does === 'stand' && other.stop !== undefined) {
    other.stop.lasts = Math.max(other.stop.lasts, lasts)
  }
  return [{ at, does: 'stand', lasts, to: other }]
}

/* A child runs about between the houses, or after another one. */
function play(who: Person, { hamlet, folk }: Spot): Stop[] {
  const { draws } = who
  const other = some(folk, draws)
  const chase = other !== who && other.looks.child && !other.hidden
  const from: Cell = chase ? other : hamlet.hearth
  return Array.from({ length: 1 + Math.floor(draws.next() * 3) }, () => {
    const a = draws.next() * Math.PI * 2
    const d = chase ? 6 + draws.next() * 12 : HEARTH.log + 8 + draws.next() * (hamlet.reach - HEARTH.log)
    return { at: offBy(from, Math.cos(a) * d, Math.sin(a) * d), does: 'stand' as const, lasts: draws.within(LASTS.play), run: draws.next() < 0.8 }
  })
}

const can: Record<Deed, (p: Spot) => boolean> = { field: (p) => p.hamlet.plots.length > 0, water: (p) => p.shore.length + p.well.length > 0, wood: (p) => p.woods.length > 0, fire: () => true, home: () => true, talk: (p) => p.folk.length > 1, play: () => true }
const DO: Record<Deed, (who: Person, p: Spot) => Stop[]> = { field, water, wood, fire, home: inside, talk, play }

/* What one does next: each has things he does more often than others do. */
export function errand(who: Person, place: Spot): Stop[] {
  const { draws, looks, id, role } = who
  const weights = looks.child ? DEEDS.child : role === null ? DEEDS.day : DEEDS.craft
  const deeds = (Object.keys(weights) as Deed[]).filter((d) => can[d](place))
  const worth = deeds.map((d, k) => weights[d] * (0.35 + ((id * 7 + k * 5) % 11) / 6))
  let at = draws.next() * worth.reduce((a, b) => a + b, 0)
  const nth = worth.findIndex((w) => (at -= w) < 0)
  return DO[deeds[Math.max(0, nth)]](who, place)
}
