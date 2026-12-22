import { Flag, Kind } from '../sim/bodies'
import { isCentralHoleState } from '../galaxies/haloRows'
import { neutronFactsOf } from '../render/remnantFacts'
import { neutronVersion } from '../render/remnantLook'
import { QUIET_NEUTRON_FLAG } from '../ui/describeKind'
import { NEUTRON_WORDS } from '../ui/remnantWords.constants'
import { lowerFirst } from '../ui/sentence'
import { indexOfId } from '../ui/selection'

/* A remnant counts as fresh for this many game seconds after its body appears. */
export const FRESH_REMNANT_S = 240
/* The drawn radius a star stop's target never passes, in art pixels. */
export const STAR_STOP_PX = 14
/* A star stop zooms so the typical star around its target is drawn this many art pixels in radius: a little over a galaxy stop's TOUR_STAR_PX. A star is drawn no bigger than 5 px (a giant 10), so a smaller number is what keeps neighbours from all being capped discs while the target, a giant, still stands out. */
export const STAR_STOP_NEIGHBOUR_PX = 3.5

export type StarStopKind = 'giant' | 'whiteDwarf' | 'pulsar' | 'blackHole'

export interface StarFrame {
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  flags: ArrayLike<number>
  age: ArrayLike<number>
  radius: ArrayLike<number>
  holeState: ArrayLike<number>
}

export interface StarStop {
  kind: StarStopKind
  starId: number
  uid: number
  caption: string
  radius: number
}

export interface StarHome {
  uid: number
  name: string
  members: ReadonlySet<number>
}

const LABEL: Record<Exclude<StarStopKind, 'pulsar'>, string> = {
  giant: 'a red giant',
  whiteDwarf: 'a fresh white dwarf',
  blackHole: 'a new black hole',
}

function stopKindAt(frame: StarFrame, i: number): StarStopKind | null {
  const kind = frame.kind[i]
  if (kind === Kind.Star) {
    return (frame.flags[i] & Flag.Giant) !== 0 ? 'giant' : null
  }
  if (frame.age[i] >= FRESH_REMNANT_S) {
    return null
  }
  if (kind === Kind.WhiteDwarf) {
    return 'whiteDwarf'
  }
  if (kind === Kind.NeutronStar) {
    return (frame.flags[i] & QUIET_NEUTRON_FLAG) === 0 ? 'pulsar' : null
  }
  return kind === Kind.BlackHole && !isCentralHoleState(frame.holeState[i]) ? 'blackHole' : null
}

/* The next dying star worth a stop: a red giant first, else a fresh remnant, in an established galaxy, neither the star nor its galaxy seen lately. `turn` rotates through the candidates. */
export function pickStarStop(frame: StarFrame, homes: readonly StarHome[], seen: (key: string) => boolean, turn: number): StarStop | null {
  const giants: StarStop[] = []
  const remnants: StarStop[] = []
  for (let i = 0; i < frame.count; i++) {
    const kind = stopKindAt(frame, i)
    if (kind === null || seen(`s${frame.id[i]}`)) {
      continue
    }
    const home = homes.find((h) => h.members.has(frame.id[i]))
    if (home === undefined || seen(`g${home.uid}`)) {
      continue
    }
    const label = kind === 'pulsar' ? `a ${lowerFirst(NEUTRON_WORDS[neutronVersion(neutronFactsOf(frame, i))])}` : LABEL[kind]
    const stop = { kind, starId: frame.id[i], uid: home.uid, caption: `${home.name} · ${label}`, radius: frame.radius[i] }
    ;(kind === 'giant' ? giants : remnants).push(stop)
  }
  const pool = giants.length > 0 ? giants : remnants
  return pool.length === 0 ? null : pool[turn % pool.length]
}

/* Is the star still what its stop was about? A giant of a binary keeps its body when it dies, so for a giant stop the body must also still be a giant. */
export function starStopHolds(frame: Pick<StarFrame, 'count' | 'id' | 'kind' | 'flags'>, starId: number, stop: StarStopKind): boolean {
  const i = indexOfId(frame.id, frame.count, starId)
  if (i < 0) {
    return false
  }
  return stop !== 'giant' || (frame.kind[i] === Kind.Star && (frame.flags[i] & Flag.Giant) !== 0)
}

export function starStopZoom(radius: number, typical: number, maxZoom: number): number {
  const byNeighbours = typical > 0 ? STAR_STOP_NEIGHBOUR_PX / typical : Number.POSITIVE_INFINITY
  return Math.min(maxZoom, byNeighbours, STAR_STOP_PX / Math.max(radius, 1e-6))
}
