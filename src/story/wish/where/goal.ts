import type { Need } from '../../flight/needs'
import { Berth } from '../../station/berth'
import { GROWTHS } from '../../grow/grow.constants'
import type { Cell } from '../../land/here'
import type { Hope } from '../../system/sown'
import type { World } from '../../system/storySystem'
import { unread, type About } from '../known'
import type { WishId } from '../wishes'

/* A place on a world, by its cell of the map. */
export class Found {
  constructor(readonly world: World, readonly cell: number) {}
}

/* What the ring in space goes round: a world or a place on it, the sun, what stands at this star, the star map's button, or the nearest world that has a ground. */
export type Aim = World | Found | Berth | 'sun' | 'map' | 'ground'

/* The nearest world a scan has told of that helps with it. */
type Read = (need: Need) => World | null

export const isBerth = (k: Aim): k is Berth => k instanceof Berth
export const isFound = (k: Aim): k is Found => k instanceof Found

/* The one she is on her way past stays wished for until another is much nearer. */
export const STAYS = 0.6

function nearestOf(all: readonly World[], about: About, now: Aim | null): World | null {
  const { ship } = about.scene.flight
  const off = (w: World): number => Math.hypot(w.x - ship.x, w.y - ship.y) * (w === now ? STAYS : 1)
  return all.reduce<World | null>((k, w) => (k === null || off(w) < off(k) ? w : k), null)
}

/* Where in space it is to be had; null where the picture can not tell. */
export function aimOf(id: WishId, about: About, read: Read, now: Aim | null): Aim | null {
  const { scene: { glint, rift, rounds, flight: { needs } }, post, search } = about
  const hoping = (hope: Hope): readonly World[] => rounds?.hoping(hope) ?? []
  switch (id) {
    case 'ground':
      return 'ground'
    case 'mend':
      return needs.hold.length > 0 ? 'ground' : search.at('iron').to
    case 'air':
      return search.at('water').to
    case 'fuel':
      return read('fuel') ?? 'sun'
    case 'old':
      return glint?.sought ?? search.unstood ?? 'ground'
    case 'leap':
      return rift?.sought ?? search.unstood ?? 'ground'
    case 'station':
    case 'yard':
      return post?.berth ?? null
    case 'star':
      return 'map'
    case 'look':
      return nearestOf(unread(about), about, now)
    case 'people':
      return nearestOf(hoping('people'), about, now)
    case 'wait':
      return nearestOf(hoping('wait'), about, now)
    case 'sow':
      return search.on('water', hoping('sow'), now === null || typeof now === 'string' || isBerth(now) ? 'other' : now)
    default:
      return null
  }
}

/* What of it he knows on the ground he walks: the water and the iron in sight, and the piece for a part, once he saw it lie. */
export interface Sights {
  shore: Cell | null
  iron: Cell | null
  piece: Cell | null
  /* Life would take on this world. */
  hopes?: boolean
}

/* `cell`: where it is, null while he can not know. `here`: it can be had on this ground; else she is where he has to go. */
export interface Lies {
  cell: Cell | null
  here: boolean
}

/* The same on the ground he walks. What can only be had elsewhere leads to her first. */
export function liesOf(id: WishId, { land }: Pick<About, 'land'>, { shore, iron, piece, hopes }: Sights): Lies {
  const { ship, here: { ground }, ports: { finds, needs: { grown, hold } }, villages: { afar }, works: { hands: { held, spots }, bench: { yard } } } = land
  const [hers, away] = [{ cell: ship, here: true }, { cell: ship, here: false }]
  const seen = (cell: Cell | null): Lies => (cell === null ? away : { cell, here: true })
  /* She has the piece, and is ripe for it or not yet; or the place he came for is on this ground, though he has not seen yet what lies there. */
  const some = (limb: 'eye' | 'jump', there: boolean): Lies => (grown.owns(GROWTHS[limb].piece) ? (grown.ripe(limb, finds.lore.finds) ? hers : away) : piece === null && there ? { cell: null, here: true } : seen(piece))
  if (id === 'people') {
    return seen(afar.whose?.at ?? null)
  }
  /* While he sleeps the years go by on every world alike. */
  if (id === 'dusk' || id === 'wait') {
    return hers
  }
  if (id === 'sow') {
    return hopes ? seen(shore) : away
  }
  if (id === 'wound') {
    const { care } = land.ashore
    return care.cures ? { cell: null, here: true } : { cell: care.fire ?? ship, here: true }
  }
  if (held.item !== null) {
    return id === 'air' || id === 'mend' || id === 'old' || id === 'leap' ? hers : away
  }
  switch (id) {
    case 'mask':
      return seen(piece)
    case 'cloak':
      return seen(piece ?? afar.whose?.at ?? null)
    case 'air':
      return seen(shore)
    case 'mend':
      return hold.length > 0 || spots.seams.some((k) => k.left > 0) ? hers : seen(iron)
    case 'old':
      return some('eye', yard.wreck !== null)
    case 'leap':
      return some('jump', ground?.yonder !== undefined)
    default:
      return away
  }
}
