import { isCurrentSave } from '../../save/format'
import { putMade, takePacked } from './madeStore'
import { unpackMade, type Made } from './pack'
import { PLAYED_KEY, SHELF } from './ready.constants'

export interface ShelfIndex {
  format: number
  rules: number
  universes: { seed: number; file: string; stage: number }[]
}

export function playedSeeds(): number[] {
  try {
    const seeds: unknown = JSON.parse(localStorage.getItem(PLAYED_KEY) ?? '[]')
    return Array.isArray(seeds) ? seeds.filter((seed) => typeof seed === 'number') : []
  } catch {
    return []
  }
}

function notePlayed(seeds: readonly number[]): void {
  try {
    localStorage.setItem(PLAYED_KEY, JSON.stringify(seeds))
  } catch {
    return
  }
}

/* One of those not played yet; when all have been, they begin over. */
export function nextOf(seeds: readonly number[], played: readonly number[], roll: number): { seed: number; played: number[] } | null {
  const unplayed = seeds.filter((seed) => !played.includes(seed))
  const from = unplayed.length > 0 ? unplayed : seeds
  if (from.length === 0) {
    return null
  }
  const seed = from[Math.min(from.length - 1, Math.floor(roll * from.length))]
  return { seed, played: [...(unplayed.length > 0 ? played : []), seed] }
}

/* Whether the answer is no longer waited for: what would be taken then stays where it was. */
export type Late = () => boolean

/* The one made while he last played, which is taken out of the store. */
async function ownMade(kept: readonly number[], late: Late): Promise<Made | null> {
  const packed = await takePacked()
  if (packed === undefined) {
    return null
  }
  const made = await unpackMade(packed)
  if (made === null || kept.includes(made.seed)) {
    return null
  }
  if (late()) {
    await putMade(packed)
    return null
  }
  return made
}

async function fetched(path: string): Promise<Response> {
  const response = await fetch(`${import.meta.env.BASE_URL}${SHELF.folder}/${path}`, { cache: 'no-cache' })
  if (!response.ok) {
    throw new Error(`no ${path}`)
  }
  return response
}

async function shelved(kept: readonly number[], late: Late): Promise<Made | null> {
  const index = (await (await fetched(SHELF.index)).json()) as ShelfIndex
  if (!isCurrentSave(index)) {
    return null
  }
  const open = index.universes.filter((one) => !kept.includes(one.seed))
  const next = nextOf(open.map((one) => one.seed), playedSeeds(), Math.random())
  if (next === null) {
    return null
  }
  const file = open.find((one) => one.seed === next.seed)!.file
  const made = await unpackMade(new Uint8Array(await (await fetched(file)).arrayBuffer()))
  if (made === null || late()) {
    return null
  }
  notePlayed(next.played)
  return made
}

/* A universe ready to begin from, or null: his own first, then one of those that come with the game. `kept`: the seeds of the universes he keeps, which none may take the place of. */
export async function takeMade(kept: readonly number[], late: Late = () => false): Promise<Made | null> {
  for (const from of [ownMade, shelved]) {
    try {
      const made = await from(kept, late)
      if (made !== null) {
        return made
      }
    } catch {
      /* A missing or broken one is no fault of his: the next place is asked, then the seed is run up. */
    }
  }
  return null
}
