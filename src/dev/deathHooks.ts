import type { SimEvent } from '../engine/events'
import { effectsFor } from '../render/effects'
import { worldRadius } from '../render/deathStore'
import type { SceneRenderer } from '../render/scene'

/* A death to look at: `end` 'typeIa' is a white dwarf's explosion, `age` how many seconds ago it was. */
export interface StagedDeath {
  x: number
  y: number
  end: 'whiteDwarf' | 'neutronStar' | 'blackHole' | 'typeIa'
  mass: number
  id: number
  age: number
  /* The sim's seconds since, for a cloud that has settled; `age` when not given. */
  lived?: number
  fast?: boolean
}

export interface DeathReadout {
  x: number
  y: number
  age: number
  lived: number
  life: number
  shown: boolean
  galaxy: number
  shape: string
  mass: number
  bodyId: number
  /* Its half span in world units once grown, and now; its galaxy's radius. */
  size: number
  radius: number
  galaxyRadius: number
}

export interface DeathHooks {
  /* Drops every death on the page and shows these instead; null gives the page back the clouds its own remnants tell of. The page only: no star dies in the sim. */
  stageDeaths(deaths: readonly StagedDeath[] | null): void
  deaths(): DeathReadout[]
}

export function installDeathHooks(scene: Pick<SceneRenderer, 'effects'>, now: () => number): void {
  const target = window as Window & { __lifeborn?: Partial<DeathHooks> }
  const store = scene.effects.deaths
  Object.assign((target.__lifeborn ??= {}), {
    stageDeaths: (deaths) => {
      const time = now() / 1000
      store.clear()
      store.census = deaths === null
      for (const d of deaths ?? []) {
        const base = { time: 0, id: d.id, x: d.x, y: d.y }
        const event = d.end === 'typeIa' ? { type: 'typeIa', core: d.mass, ...base } : { type: 'starDied', mass: d.mass, end: d.end, remnantId: d.id, ejectaMass: 0, supernova: d.end !== 'whiteDwarf', ...base }
        for (const effect of effectsFor(event as SimEvent, time - d.age, { fast: d.fast === true })) {
          scene.effects.add(effect.kind === 'death' ? { ...effect, simAge: d.lived ?? d.age } : effect)
        }
      }
    },
    deaths: () => store.list.map((s) => ({ x: s.x, y: s.y, age: s.age, lived: s.lived, life: s.lifeS, shown: s.chosen, galaxy: s.home?.uid ?? -1, shape: s.death.shape, mass: s.death.mass, bodyId: s.bodyId, size: s.size, radius: worldRadius(s), galaxyRadius: s.home?.radius ?? 0 })),
  } satisfies DeathHooks)
}
