import type { SimEvent } from '../../engine/events'
import { Kind } from '../../sim/bodies'
import { ringSpecFor } from '../../surface/rings'
import type { FrameData } from '../../worker/protocol'
import { starFactsAt, type PlanetFacts, type StarFacts } from '../system/starFacts'
import { storySystemOf, type StorySystem } from '../system/storySystem'
import { lasts, yearsToEnd, yearsToTurn } from '../system/turn'
import { WATCH } from './play.constants'

export const systemOf = (facts: StarFacts): StorySystem => storySystemOf(facts, (p) => ringSpecFor(p.spec, p.state.cls)?.outer ?? 0)

/* Whatever of a planet changes its picture: every rung of its life, and where life brought to it spreads from. */
const looksOf = ({ slot, state, look }: PlanetFacts): string => `${slot}${state.cls}${look.sown ?? ''}@${look.life ?? 0}:${Math.round(state.tempK / WATCH.warm)}`

const TOLD: readonly SimEvent['type'][] = ['actDone', 'lifeRose', 'lifeFell']

type Fate = 'burns' | 'dead' | 'gone'

const indexIn = (frame: FrameData, starId: number): number => frame.id.subarray(0, frame.count).indexOf(starId)
const fateOf = (frame: FrameData, index: number): Fate => (index < 0 ? 'gone' : frame.kind[index] === Kind.Star ? 'burns' : 'dead')

/* The star she is at, as the newest frame of the simulation has it. It is read again only when something has happened there. */
export class StarWatch {
  star: Fate

  constructor(private readonly latest: () => FrameData | null, private readonly seed: number, public facts: StarFacts, private readonly since: number) {
    const frame = latest()
    this.star = frame === null ? 'burns' : fateOf(frame, indexIn(frame, facts.starId))
  }

  /* Something befell this star or a world of it. */
  concerns(event: SimEvent): boolean {
    return TOLD.includes(event.type) && 'hostId' in event && event.hostId === this.facts.starId
  }

  look(): void {
    const frame = this.latest()
    if (frame === null) {
      return
    }
    const index = indexIn(frame, this.facts.starId)
    this.star = fateOf(frame, index)
    this.facts = index < 0 ? { ...this.facts, planets: [] } : starFactsAt(frame, this.seed, index, this.since)
  }

  /* The world in that slot stays fit for life for so many years more. */
  lasts(slot: number, years: number): boolean {
    const frame = this.latest()
    const planet = this.facts.planets.find((p) => p.slot === slot)
    const index = frame === null ? -1 : indexIn(frame, this.facts.starId)
    return frame !== null && planet !== undefined && index >= 0 && lasts(frame, this.seed, index, planet.spec, Math.max(0, years))
  }

  /* Years until the world in that slot is lost (`yearsToTurn`), null if it is not in sight. */
  turn(slot: number, bare: boolean): number | null {
    const frame = this.latest()
    const planet = this.facts.planets.find((p) => p.slot === slot)
    const index = frame === null ? -1 : indexIn(frame, this.facts.starId)
    return frame === null || planet === undefined || index < 0 ? null : yearsToTurn(frame, this.seed, index, planet.spec, bare)
  }

  /* Years until the star goes out, null if it burns no more. */
  get end(): number | null {
    const frame = this.latest()
    const index = frame === null ? -1 : indexIn(frame, this.facts.starId)
    return frame === null || index < 0 ? null : yearsToEnd(frame, this.seed, index)
  }

  /* Whether its worlds look otherwise than `facts` has them, and whether they are other worlds altogether. */
  against(facts: StarFacts): 'same' | 'changed' | 'others' {
    const now = this.facts.planets
    if (this.star !== 'burns' || now.length !== facts.planets.length || now.some((p, k) => p.slot !== facts.planets[k].slot || p.spec.moons.length !== facts.planets[k].spec.moons.length)) {
      return 'others'
    }
    return now.some((p, k) => looksOf(p) !== looksOf(facts.planets[k])) ? 'changed' : 'same'
  }
}
