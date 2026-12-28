import { hash } from '../base/math'
import { PARTS } from '../flight/ship.constants'
import { groundAt, seenAt } from '../hands/bench'
import { GROWTHS } from '../grow/grow.constants'
import { isPiece, type Piece } from '../grow/grown'
import type { Load, Thing } from '../hands/things/load'
import type { Growing } from '../grow/growing'
import type { Works } from '../hands/works'
import { HULK } from '../hands/yard/wreck.constants'
import { knobPlace } from '../knob/knobPlace'
import { knobSeed } from '../knob/knobSpot'
import { oldKnobSight } from '../knob/oldKnob'
import { FORE } from '../land/ground/ground.constants'
import { damSights } from '../river/hints/sight'
import { isGarb, type Garb } from '../suit/suit.constants'
import type { Look, Sight } from './pick'
import { AGE_INK, GLASS, HURT, IRON, LIFE, OLD, OWN, OWN_ID, STUFF, WATER, WORDS } from './scan.constants'
import type { Stuff } from './stuffs'
import { yonderSights } from '../yonder/yonderSights'

/* Half the old ship's length in cells. */
const LONG = 40
/* A look along the ground for water: from, and in steps of. */
const ALONG = { from: 14, step: 4 } as const
const MARGIN = 20

type Pool = 'water' | 'green'

const poolSight = (at: { x: number; y: number }, kind: Pool, cover: Sight['cover']): Sight => ({
  ...at, id: kind, rx: 13, ry: 9, seed: 0, use: 'air', wide: true, cover,
  ...(kind === 'green' ? { model: 'sprout', c: LIFE, word: WORDS.life } : { model: 'drop', c: WATER, word: WORDS.water }),
})

/* What is in it. */
const HOLDS: Record<Exclude<Load, 'iron' | 'hoops' | 'glove' | 'line' | 'rod' | Garb | Piece>, Pool> = { water: 'water', jar: 'water', green: 'green', sheaf: 'green', gourd: 'green' }

function thingSight(k: Thing, y: number): Sight {
  const at = { x: k.col, y: y - (k.air?.z ?? 0) - 2 }
  if (k.kind === 'hoops') {
    return { ...at, id: 'hoops', rx: 8, ry: 6, model: 'hoops', seed: 0, c: AGE_INK, word: WORDS.hoops }
  }
  if (k.kind === 'glove') {
    return { ...at, id: 'glove', rx: 8, ry: 7, model: 'pod', seed: 0, c: GLASS, word: WORDS.glove }
  }
  if (k.kind === 'line') {
    return { ...at, id: 'line', rx: 9, ry: 7, model: 'pod', seed: 0, c: GLASS, word: WORDS.line }
  }
  if (k.kind === 'rod') {
    return { ...at, y: at.y - 10, id: 'rod', rx: 7, ry: 13, model: 'pod', seed: 0, c: GLASS, word: WORDS.rod }
  }
  if (isGarb(k.kind)) {
    return { ...at, id: k.kind, rx: 9, ry: 7, model: k.kind, seed: 0, c: GLASS, word: WORDS[k.kind] }
  }
  if (isPiece(k.kind)) {
    return { ...at, id: `piece-${k.kind}`, rx: 9, ry: 8, model: k.kind, seed: 0, c: GLASS, word: WORDS[k.kind] }
  }
  return k.kind === 'iron' ? { ...at, id: `iron${k.id}-${k.shape}`, rx: 8, ry: 4.5, model: 'plate', seed: k.shape, c: IRON, word: WORDS.iron, use: 'hull' } : { ...poolSight(at, HOLDS[k.kind], undefined), wide: false, rx: 6, ry: 6 }
}

/* The parts of the old ship; only what is hull of a part is run over by the light. */
function oldSights({ bench, hulk }: Works): Sight[] {
  const { wreck } = bench.yard
  if (wreck === null) {
    return []
  }
  const x = wreck.col
  const y = seenAt(bench.here, wreck)
  return OLD.map(({ id, u, up, r, model, word }) => {
    const dx = u * Math.cos(wreck.heading) * LONG
    const dy = u * Math.sin(wreck.heading) * LONG * FORE - up
    return { id, x: x + dx, y: y + dy, rx: r, ry: r, model, seed: 0, c: GLASS, word, cover: (i: number, j: number) => hulk.holds(Math.round(dx + i), Math.round(dy + j)), of: { x, y } }
  })
}

/* What is broken on her own ship. */
const ownSights = ({ bench, hands }: Works): Sight[] => PARTS.filter((k) => bench.needs.hurt(k) || hands.spots.seams.some((s) => s.part === k)).map((k) => ({ ...hands.spots.at(k), id: `${OWN_ID}${k}`, rx: 8, ry: 7, model: OWN[k].model, seed: 0, c: HURT, word: OWN[k].word, use: 'hull' }))

/* The knobs of the seams she wears, each the size of a plate in the glass. */
const knobSights = (works: Works): Sight[] => works.bench.finds.lore.knobs.list.map((k) => ({ ...knobPlace(works, k), id: `knob-${k.part}-${knobSeed(k)}`, rx: 5, ry: 5, model: 'knob', seed: knobSeed(k), c: IRON, word: WORDS.knob }))

/* What she will grow next, as it will be. */
function grownSight({ hands }: Works, { sockets, limb }: Growing): Sight[] {
  if (limb === null || sockets === null) {
    return []
  }
  const { model, word } = GROWTHS[limb]
  return [{ ...hands.spots.at(limb), id: `${OWN_ID}${limb}`, rx: 7, ry: 6, model, seed: 0, c: GLASS, word, sockets }]
}

/* Water and green are found by looking along the ground, or lie under the pointer. */
function poolSights({ bench }: Works, l: Look): Sight[] {
  const kindAt = (x: number, y: number): Pool | null => bench.water(groundAt(bench.here, x, y))
  const { aim } = l
  const out: Sight[] = []
  const look = (x: number, y: number): void => {
    const kind = kindAt(x, y)
    if (kind !== null && !out.some((s) => s.id === kind)) {
      out.push(poolSight({ x, y }, kind, (i, j) => kindAt(x + i, y + j) === kind))
    }
  }
  if (aim !== null && Math.hypot(aim.x - l.x, aim.y - l.y) < l.reach) {
    look(aim.x, aim.y)
  }
  const a = aim === null ? l.dir : Math.atan2(aim.y - l.y, aim.x - l.x)
  for (let d = ALONG.from; d < l.reach; d += ALONG.step) {
    look(l.x + Math.cos(a) * d, l.y + Math.sin(a) * d)
  }
  return out
}

/* All the glass can find about him, each made of what the world made it of. */
export function sightsOf(works: Works, growing: Growing, stuffs: readonly Stuff[], l: Look): Sight[] {
  const { here, yard } = works.bench
  const stones = (here.ground?.stones ?? []).map((k, n): Sight => {
    const word = stuffs[Math.floor(hash(n, 91) * stuffs.length)]
    return { id: `stone${n}`, x: k.col, y: seenAt(here, k) + k.r * 0.2, rx: Math.max(3, k.r), ry: Math.max(2.5, k.r * 0.85), model: 'stone', seed: n, c: STUFF[word], word }
  })
  const free = stones.filter((s) => yard.wreck === null || Math.hypot(s.x - yard.wreck.col, s.y - seenAt(here, yard.wreck)) > HULK.round * 0.7)
  const all = [...free, ...yard.things.map((k) => thingSight(k, seenAt(here, k))), ...oldSights(works), ...ownSights(works), ...grownSight(works, growing), ...knobSights(works), ...poolSights(works, l), ...yonderSights(works, l), ...damSights(here, l), ...oldKnobSight(works)]
  return all.filter((s) => Math.abs(s.x - l.x) < l.reach + MARGIN && Math.hypot(s.x - l.x, s.y - l.y) - Math.max(s.rx, s.ry) < l.reach)
}
