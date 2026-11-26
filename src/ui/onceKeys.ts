import type { KeyValueStorage } from './onboarding'

const LEGACY_PLANET_PREFIX = 'lifeborn.planetToast.'
const LEGACY_GALAXY_PREFIX = 'lifeborn.galaxyToast.'
const LEGACY_FIRST_PREFIX = 'lifeborn.galaxyFirst.'

export const PLANET_IDS = ['system', 'habitable', 'lava'] as const
export const GALAXY_FIRST_KEYS = ['disc', 'merger'] as const

export function planetOnceKey(id: string): string {
  return `planet.${id}`
}

export const GALAXY_FORMED_ONCE = 'galaxy.formed'

export function galaxyFirstOnceKey(key: string): string {
  return `galaxy.first.${key}`
}

/* The once-keys a browser wrote before they moved into the universe's own page state: the planet firsts (one set for the whole browser), and the galaxy ones under this universe's key, or under none from before they were scoped. Read only to seed a save that has no once-keys of its own. */
export function legacyOnceKeys(store: KeyValueStorage, universe: string): string[] {
  const found: string[] = []
  for (const id of PLANET_IDS) {
    if (store.get(LEGACY_PLANET_PREFIX + id) !== null) {
      found.push(planetOnceKey(id))
    }
  }
  const scopes = [`${LEGACY_GALAXY_PREFIX}${universe}.`, LEGACY_GALAXY_PREFIX]
  if (scopes.some((scope) => store.get(`${scope}formed`) !== null)) {
    found.push(GALAXY_FORMED_ONCE)
  }
  const firstScopes = [`${LEGACY_FIRST_PREFIX}${universe}.`, LEGACY_FIRST_PREFIX]
  for (const key of GALAXY_FIRST_KEYS) {
    if (firstScopes.some((scope) => store.get(`${scope}${key}`) !== null)) {
      found.push(galaxyFirstOnceKey(key))
    }
  }
  return found
}

/* The firsts this universe has already told (the first planetary system, the first galaxy, a first disc), kept in its own page state so a new universe in the same browser tells its own. A save from before they were kept here has no list; its list is seeded once from what the browser remembered, so an old save does not tell them again. */
export class OnceKeys {
  private readonly keys = new Set<string>()
  private readonly inherit: () => string[]

  constructor(inherit: () => string[] = () => []) {
    this.inherit = inherit
  }

  has(key: string): boolean {
    return this.keys.has(key)
  }

  add(key: string): void {
    this.keys.add(key)
  }

  list(): string[] {
    return [...this.keys]
  }

  load(saved: readonly string[] | undefined): void {
    this.keys.clear()
    for (const key of saved ?? this.inherit()) {
      this.keys.add(key)
    }
  }
}
