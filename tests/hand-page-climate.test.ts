import { describe, expect, test } from 'bun:test'
import { WorldLookup } from '../src/app/worldLookup'
import { HabitabilityCache } from '../src/render/planetOverlay'
import { effectiveSpec, hostTraits, systemOfStar } from '../src/systems'
import { handBookOf, hostClimate } from '../src/systems/handRows'
import { summarizeStar } from '../src/systems/habitability'
import { pairAt } from '../src/systems/pairDisplay'
import { handPreview } from '../src/features/hand'
import { indexOfId } from '../src/ui/selection'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import type { FrameData } from '../src/worker/protocol'
import { findPower, sendPower } from './helpers/handPowers'
import { FIXTURE_MINDS, openSave } from './helpers/civSim'

/* The page reads a nudged world as the sim does (LB-8 page): after a climate step lands, the frame's hand rows carry the climate word, and the page's class of that world (WorldLookup, the habitable cache) equals the sim's own reading, where climate 0 would have kept the class from before the step. */

const TIMEOUT = 300_000

function lookupOf(seed: number, frame: FrameData): WorldLookup {
  return new WorldLookup({
    seed,
    client: { latest: frame },
    naming: { hostSpecOf: (sysId) => systemOfStar(seed, sysId) },
    names: { recordOfBody: () => undefined },
    galaxies: { galaxyNameOfBody: () => undefined },
    rogueCauses: { get: () => undefined },
  })
}

describe('the page reads the climate a nudge set', () => {
  test(
    'the page class of a nudged world equals the sim class, and climate 0 would not',
    () => {
      const host = openSave(FIXTURE_MINDS)
      const { region } = host
      const found = findPower(host, 'climate', [-1, 1], (p) => p.refusal === 0 && p.before.cls !== p.after.cls)
      expect(found).not.toBeNull()
      if (found === null) {
        return
      }
      sendPower(host, 1, 'climate', found)
      const frame = allocateFrame(region.bodies.count + 16)
      fillFrame(region, frame)
      const at = indexOfId(frame.id, frame.count, found.target.hostId)
      const climate = hostClimate(frame, at)
      expect(climate).not.toBe(0)
      expect(handBookOf(frame.hand).last).toEqual([1, 1, 0])
      const sim = handPreview(region, 2, 'climate', found.target, found.arg, 1).before.cls
      expect(sim).toBe(found.preview.after.cls)
      const lookup = lookupOf(region.seed, frame)
      const planet = lookup.hostAt(frame, at).planets.find((p) => p.index === found.target.slot)
      expect(planet).toBeDefined()
      if (planet === undefined) {
        return
      }
      expect(lookup.worldStateOf(planet, frame, at).cls as string).toBe(sim ?? '')
      const unnudged = effectiveSpec(systemOfStar(region.seed, found.target.sysId), hostTraits(frame, at), 0).planets.find((p) => p.index === found.target.slot)
      expect(unnudged === undefined ? '' : (lookup.worldStateOf(unnudged, frame, at).cls as string)).toBe(found.preview.before.cls ?? '')
      const seen: number[] = []
      const cache = new HabitabilityCache(
        (_id, mass, sysId, mask, cut, pair, forming, traits, word) => {
          if (sysId === found.target.sysId) {
            seen.push(word)
          }
          return summarizeStar(region.seed, sysId, mass, mask, cut, pair, forming, traits, word)
        },
        (f, index) => pairAt(region.seed, f, index, f.id[index]),
      )
      cache.refresh(frame, 0, true)
      expect(seen).toEqual([climate])
    },
    TIMEOUT,
  )
})
