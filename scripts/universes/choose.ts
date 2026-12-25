import { CRADLE_STAGE } from '../../src/features/acts/cradle.constants'
import { starFactsAt } from '../../src/story/system/starFacts'
import type { Made } from '../../src/story/ready/pack'
import { SimHost } from '../../src/worker/simHost'
import { configUniverseDefaults } from '../../src/save/boot'

/* What tells one first star from another. */
export interface Traits {
  stage: number
  year: number
  /* The class of the first world and of its star's mass, for variety. */
  look: string
}

export interface Candidate {
  seed: number
  traits: Traits | null
}

/* Resumes it as the page does and reads the star. */
export function traitsOf({ seed, cradle, state }: Made): Traits {
  const { scale, voidContrast, spin, fate } = configUniverseDefaults()
  const host = new SimHost({ seed, threads: 0, world: { scale, voidContrast }, spin: spin ?? undefined, fate, resume: state })
  const frame = host.snapshot(0).frame
  const index = frame.id.subarray(0, frame.count).indexOf(cradle.hostId)
  const facts = starFactsAt(frame, seed, index)
  const wet = facts.planets.find((p) => p.slot === cradle.wet)!
  return { stage: cradle.stage, year: frame.worldYear, look: `${wet.state.cls}/${Math.round(frame.mass[index])}/${facts.planets.length}` }
}

/* The best `count`: the least made do with, and among those of one stage a look not yet taken first, then the youngest. `good`: how many lack nothing. */
export function choose(candidates: readonly Candidate[], count: number): { picked: Candidate[]; good: number } {
  const found = candidates.filter((c) => c.traits !== null)
  const good = found.filter((c) => c.traits!.stage === CRADLE_STAGE.all).length
  const left = [...found].sort((a, b) => a.traits!.year - b.traits!.year || a.seed - b.seed)
  const picked: Candidate[] = []
  const looks = new Map<string, number>()
  const weight = ({ traits }: Candidate): number => traits!.stage * 100 + (looks.get(traits!.look) ?? 0)
  while (picked.length < count && left.length > 0) {
    const best = left.reduce((a, b) => (weight(b) < weight(a) ? b : a))
    left.splice(left.indexOf(best), 1)
    looks.set(best.traits!.look, (looks.get(best.traits!.look) ?? 0) + 1)
    picked.push(best)
  }
  return { picked, good }
}
