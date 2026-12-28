import type { Flight } from '../flight/flight'
import { PARTS } from '../flight/ship.constants'
import { GROWTHS } from '../grow/grow.constants'
import type { Finds } from '../hands/finds'
import type { LandScene } from '../land/landScene'
import type { FlightScene } from '../play/flightScene'
import type { Post } from '../station/post'
import { isWorth } from '../rounds/facts'
import type { World } from '../system/storySystem'
import type { Hope } from '../system/sown'
import { HEARD_OF } from '../village/village.constants'
import type { Lack } from '../hands/yard/trodden'
import { offered } from '../suit/offer/first'
import type { Garb } from '../suit/suit.constants'
import type { AtHand } from './where/hand'
import type { Search } from './where/search'
import type { Spells } from './spells'
import { ANSWER } from '../dash/answer/answer.constants'
import { SAFE, SCRATCHED } from './wish.constants'
import type { Garbed, Known } from './wishes'

/* Where all he may know of is found. */
export interface About {
  readonly land: LandScene
  readonly down: boolean
  readonly scene: Pick<FlightScene, 'glint' | 'rift' | 'rounds'> & { readonly flight: Flight }
  readonly finds: Finds
  readonly post: Post | null
  /* It is in his sight on this ground, or was a moment ago. */
  readonly sight: Readonly<Record<Lack, boolean>>
  readonly search: Search
  readonly spells: Spells
  readonly hand: AtHand
  leaps(): boolean
  /* He saw it lie on this ground. */
  lies(garb: Garb): boolean
}

/* He was on a living yard: the one time of all. */
export const YARD = 'wish/yard'

/* The worlds here that are worth a look and have not had one. */
export const unread = ({ scene: { flight: { system } }, finds }: Pick<About, 'scene' | 'finds'>): World[] => system.worlds.filter((w) => isWorth(w) && !finds.scanned(system.facts.planets[w.planet].slot, w.moon))

/* She can go on flying safely as she is. */
export const fliesOn = ({ parts }: Pick<Flight['needs'], 'parts'>): boolean => PARTS.every((k) => parts[k] > (k === 'engine' ? SAFE.engine : SAFE.part))

function stationOf({ post, finds: { station, lore }, spells: { passed } }: About): Pick<Known, 'station' | 'yard'> {
  const yard = station?.kind === 'yard'
  const had = yard ? lore.times(YARD) > 0 : station?.got.some((k) => k === 'chart' || k === 'tip') === true
  return { station: post === null || !post.berth.known || (passed && !had) ? 'none' : had ? 'had' : 'seen', yard }
}

/* What she bears of it counts as seen while he is down: it is only to be set. */
function ironOf({ down, scene: { flight: { needs } }, sight, search }: About, hurt: number): Known['iron'] {
  if (hurt === 0) {
    return 'none'
  }
  const { to, known } = search.look('iron')
  return sight.iron || (down && needs.hold.length > 0) ? 'sight' : needs.hold.length > 0 || (known && to !== null) ? 'known' : to === null ? 'none' : 'guess'
}

/* It grows dark or is dark where he is. */
export const isDark = ({ hunters: { evening: { hour } } }: Pick<LandScene, 'hunters'>): boolean => hour === 'dusk' || hour === 'night'
/* The world he is down on. */
export const worldKey = ({ works: { bench: { yard: { key } } } }: Pick<LandScene, 'works'>): string | null => (key === null ? null : `${key.slot}/${key.moon}`)

/* He is out in the dark, and has not been in from it this night; under the mask it is no danger to him. */
const darkOn = ({ land, down, spells }: About): boolean => down && land.phase === 'foot' && isDark(land) && !land.works.hands.gear.suit.wears('mask') && !spells.sheltered(worldKey(land))

/* A piece for his suit; the cloak also where a village is, once he has been with one. */
function garbedOf({ land: { works: { bench, hands: { gear: { suit } } }, villages: { afar } }, down, finds: { lore }, lies }: About, garb: Garb): Garbed {
  const sewn = garb === 'cloak' && down && afar.whose !== null && lore.times('visit') > 0 && offered(bench, suit, garb)
  return suit.wore(garb) ? 'had' : lies(garb) || sewn ? 'seen' : 'none'
}

/* What the list of his wishes asks, read from the game as it is now. */
export function knownOf(about: About): Known {
  const { land, down, scene: { glint, rift, rounds, flight: { needs } }, finds, leaps, sight, search, spells, hand } = about
  const { lore } = finds
  const { grown } = needs
  const nearly = (limb: 'eye' | 'jump'): boolean => grown.owns(GROWTHS[limb].piece) && grown.ripe(limb, lore.finds)
  const minds = down || lore.times('rise') === 0 || PARTS.some((k) => needs.parts[k] <= SCRATCHED)
  const hurt = minds ? PARTS.filter((k) => needs.hurt(k)).length : 0
  const hoping = (hope: Hope): boolean => (rounds?.hoping(hope).length ?? 0) > 0
  search.roam()
  return {
    times: (act) => lore.times(act),
    air: needs.air, fuel: needs.fuel, hurt, down,
    flies: fliesOn(needs),
    iron: ironOf(about, hurt), water: needs.air < ANSWER.well && (sight.water || search.look('water').to !== null),
    people: hoping('people') || (down && land.villages.afar.whose !== null && (HEARD_OF.some((k) => lore.times(k) > 0) || land.villages.afar.sees(land.near))),
    sow: hoping('sow'), grows: hoping('wait'),
    eye: grown.has('eye'), old: (glint?.sought ?? null) !== null || nearly('eye'),
    cleft: (rift?.sought ?? null) !== null || nearly('jump'), leaps: leaps(),
    mask: garbedOf(about, 'mask'), cloak: garbedOf(about, 'cloak'),
    ...stationOf(about), fresh: unread(about).length > 0, looked: spells.looked, ends: rounds?.ends ?? false,
    wound: needs.hurts.lasting, dark: darkOn(about), hand: hand.id,
  }
}
