import { loneDiscOf } from '../../render/birthDisc/loneBook'
import { rogueClassOf, ROGUE_TEMP_K } from '../../render/closeRogue'
import { Flag, Kind } from '../../sim/bodies'
import { hostSystemId, starSystemSeed } from '../../systems'
import { trojanSeed } from '../../systems/trojans'
import type { SunIndex } from '../../systems/pairStars'
import type { RareLook } from '../../ui/rarePicture'
import { cardMarks } from '../../ui/markedStar'
import { starLook, type StarLook } from '../../ui/starPortrait'
import { indexOfId } from '../../ui/selection'
import type { FrameData } from '../../worker/protocol'
import { portraitLookOf } from '../portraitLook'
import { pairFactsAt } from '../selfFocus'
import { originSpecOf } from '../originSpec'
import type { WorldLookup } from '../worldLookup'
import { RARE_DISCED_RADIUS, RARE_STAR_RADIUS } from './rare.constants'
import { entryOf, type RareBody } from './rareKinds'
import type { RareKind } from '../../ui/rareKinds.constants'

/* A star that fills its picture, whatever its size, as two that share a skin do by themselves; what it wears still fits the frame (markedStar.ts). */
function filling(look: StarLook): StarLook {
  return look.face === undefined || look.pair?.touch !== undefined ? look : { ...look, radius: (look.face.lone ?? null) === null ? RARE_STAR_RADIUS : RARE_DISCED_RADIUS }
}

/* The sun of a small world picture: a pair as two stars side by side, without their paths, or as the one body they share. */
function smallSun(look: StarLook): StarLook {
  return look.pair === undefined ? filling(look) : { ...look, pair: { look: look.pair.look, close: false, touch: look.pair.touch } }
}

/* One star of a pair by itself. */
function sunLook(seed: number, frame: FrameData, index: number, sun: SunIndex): StarLook | undefined {
  const star = pairFactsAt(seed, frame, index, sun, false)?.suns[sun]
  return star === undefined ? undefined : starLook(star.dwarf ? Kind.WhiteDwarf : Kind.Star, star.giant ? Flag.Giant : 0, star.mass, star.age, 0, { id: star.id, omega: star.omega, disc: null, marks: star.dwarf ? undefined : cardMarks(star.id) })
}

/* A lost world is read as the card reads it, by the name its lost star gave it: a giant's clouds are dealt from its name.
   What the picture of a rare thing shows, by the game's own painters; null when it is gone. */
export function rareLookOf(seed: number, frame: FrameData, lookup: Pick<WorldLookup, 'slotAt' | 'hostSpecOf' | 'worldStateOf' | 'hostLookOf'>, kind: RareKind, body: RareBody, realTime: number): RareLook | null {
  const at = indexOfId(frame.id, frame.count, body.id)
  if (at < 0) {
    return null
  }
  const { view } = entryOf(kind)
  if (frame.kind[at] === Kind.Planet) {
    const sysId = hostSystemId(frame, at)
    const planet = originSpecOf(lookup, frame, at).planets.find((p) => p.index === frame.rogueIdx[at])
    return planet === undefined ? null : { world: { planet, cls: rogueClassOf(planet), starSeed: starSystemSeed(seed, sysId), tempK: ROGUE_TEMP_K, lone: loneDiscOf(body.id) } }
  }
  if (view === 'body') {
    const own = body.sun === null ? undefined : sunLook(seed, frame, at, body.sun)
    return { star: filling(own ?? portraitLookOf(seed, frame, at, undefined, realTime)) }
  }
  const slot = body.planet === null ? undefined : lookup.slotAt(frame, at, body.planet)
  const planet = slot?.state === 'present' ? slot.planet : undefined
  if (planet === undefined) {
    return null
  }
  const { cls, tempK } = lookup.worldStateOf(planet, frame, at)
  const world = { planet, cls, tempK, starSeed: starSystemSeed(seed, hostSystemId(frame, at)), look: lookup.hostLookOf(frame, at, planet.index) }
  if (view === 'world') {
    return { world }
  }
  const star = smallSun(portraitLookOf(seed, frame, at, undefined, realTime))
  return view === 'orbit' ? { world, star, swarms: trojanSeed(planet) } : { world, star }
}
