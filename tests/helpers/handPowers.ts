import { expect } from 'bun:test'
import { handDigestOf, handPreview, handStateOf, type HandPreview, type HandTarget } from '../../src/features/hand'
import { civDigestOf } from '../../src/features/civs'
import { lifeDigestOf } from '../../src/features/life'
import { SYSTEM_COMPONENT, type SystemRecord } from '../../src/features/planetSystems'
import { Kind } from '../../src/sim/bodies'
import { bodyStateHash } from '../../src/sim/stateHash'
import { TRAIT_SLOTS } from '../../src/systems/bombardment'
import type { HandPower } from '../../src/systems/hand'
import { specFor } from '../../src/systems/specMemo'
import type { SimHost } from '../../src/worker/simHost'

/* Test helpers for LB-8's hand on a running universe: find a planet target by its preview, send a power the way the page does (the preview's key as `expect`) and step once, and read every digest a resume must keep. */

export interface PowerTarget {
  target: HandTarget
  arg: number
  preview: HandPreview
}

/* The first planet slot (below the trait word) of a star whose preview of `power` with one of `args` passes `pick`, with the slot's life entry; null for none. */
export function findPower(host: SimHost, power: HandPower, args: readonly number[], pick: (p: HandPreview, record: SystemRecord, slot: number) => boolean): PowerTarget | null {
  const { region } = host
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  for (let i = 0; i < region.bodies.count; i++) {
    const record = region.bodies.kind[i] === Kind.Star ? records.get(region.bodies.id[i]) : undefined
    if (record === undefined) {
      continue
    }
    for (const planet of specFor(region.seed, record.sysId).planets) {
      if (planet.index >= TRAIT_SLOTS) {
        continue
      }
      const target = { hostId: region.bodies.id[i], sysId: record.sysId, slot: planet.index, moon: -1 }
      for (const arg of args) {
        const preview = handPreview(region, 1, power, target, arg, 2)
        if (pick(preview, record, planet.index)) {
          return { target, arg: power === 'shield' ? (preview.shield?.fromBin ?? arg) : arg, preview }
        }
      }
    }
  }
  return null
}

/* Sends the power and steps once; the command runs at the start of that step, at the time returned. */
export function sendPower(host: SimHost, seq: number, power: HandPower, found: PowerTarget): number {
  const at = host.region.time
  host.handle({ type: 'command', command: { type: 'hand', seq, power, ...found.target, arg: found.arg, expect: [...found.preview.key] } })
  host.region.step()
  return at
}

/* One comet (a delivery or a reset on a world no civ is seated on), one shield and one climate step (one that changes what a world carries when there is such a world), each previewed on the state it lands on and applied as previewed. Returns the sparks spent. */
export function applyEachPower(host: SimHost, seq = 1): number {
  const picks: [HandPower, () => PowerTarget | null][] = [
    ['comet', () => findPower(host, 'comet', [0], (p) => p.refusal === 0 && p.civ === null)],
    ['shield', () => findPower(host, 'shield', [0], (p) => p.refusal === 0)],
    ['climate', () => findPower(host, 'climate', [-1, 1], (p) => p.refusal === 0 && p.before.mode !== p.after.mode) ?? findPower(host, 'climate', [-1, 1], (p) => p.refusal === 0)],
  ]
  let spent = 0
  picks.forEach(([power, pick], k) => {
    const found = pick()
    if (found === null) {
      throw new Error(`no ${power} target`)
    }
    sendPower(host, seq + k, power, found)
    expect(handStateOf(host.region).last).toEqual([seq + k, 1, 0])
    spent += found.preview.cost
  })
  expect(handStateOf(host.region).spent).toBe(spent)
  return spent
}

/* What a resume must give back: the step, the bodies, life, the civs and the hand. */
export function digestsOf(host: SimHost): { steps: number; bodies: string; life: string; civs: string; hand: string } {
  const { region } = host
  region.civ?.runTo(Infinity)
  return { steps: region.steps, bodies: bodyStateHash(region.bodies), life: lifeDigestOf(region), civs: civDigestOf(region), hand: handDigestOf(region) }
}
