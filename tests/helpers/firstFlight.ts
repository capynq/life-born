import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from 'bun:test'
import { configUniverseDefaults } from '../../src/save/boot'
import { MadeSeeker } from '../../src/story/ready/madeSeeker'
import { unpackMade } from '../../src/story/ready/pack'
import { MADE_AT_S, SHELF } from '../../src/story/ready/ready.constants'
import type { ShelfIndex } from '../../src/story/ready/shelf'
import type { SkyView } from '../../src/story/sky/view'
import { Castaway } from '../../src/story/start/castaway'
import type { Found } from '../../src/story/start/cradle'
import { SimHost } from '../../src/worker/simHost'
import { storyRig, type Rig } from './storyRig'
import { openAge600 } from './storyStar'

export type From = NonNullable<Parameters<typeof storyRig>[2]>

/* She comes out of the bang there, and lies cold off her first world. */
export function out(from: From): Rig {
  const r = storyRig(false, {}, from)
  const arrive = r.journey as unknown as { arrive(found: Found, view: SkyView, ship: Castaway): void }
  arrive.arrive(r.found, { u: 0.5, v: 0.5, box: 400 }, new Castaway(false))
  expect(r.until(() => r.loop.now?.place === 'cold')).toBe(true)
  return r
}

/* The even numbers from 0 to 1 of a seed. */
export function dice(seed: number): () => number {
  let s = seed * 7919 + 11
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

export const ofSeed = (k: number): From => {
  const { host, frame, seed } = openAge600()
  return { host, frame, seed: seed + k }
}

const shelf = join(import.meta.dir, '..', '..', 'public', SHELF.folder)
export async function readyMade(): Promise<From[]> {
  const { universes } = JSON.parse(readFileSync(join(shelf, SHELF.index), 'utf8')) as ShelfIndex
  return Promise.all(universes.map(async ({ file }) => {
    const made = (await unpackMade(new Uint8Array(readFileSync(join(shelf, file)))))!
    const { scale, voidContrast, spin, fate } = configUniverseDefaults()
    const host = new SimHost({ seed: made.seed, threads: 0, world: { scale, voidContrast }, spin: spin ?? undefined, fate, resume: made.state })
    const { frame } = host.snapshot(0)
    return { host, frame, seed: made.seed, found: new MadeSeeker(made, () => Promise.resolve(null)).look(frame, MADE_AT_S)! }
  }))
}
