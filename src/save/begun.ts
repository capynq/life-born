import { GAME_MODES, type GameMode } from './format'

const BEGUN_KEY = 'lifeborn.begun'

/* What the player chose for a new universe that no save holds yet, so that a reload before its first save goes on with it. */
export interface Begun {
  seed: number
  mode: GameMode
  /* The kept universe given up for it, by its key. */
  replaces?: string
}

export function noteBegun(begun: Begun): void {
  try {
    window.sessionStorage.setItem(BEGUN_KEY, JSON.stringify(begun))
  } catch {
    return
  }
}

export function begunWith(seed: number): Begun | null {
  try {
    const begun = JSON.parse(window.sessionStorage.getItem(BEGUN_KEY) ?? 'null') as Begun | null
    return begun?.seed === seed && GAME_MODES.includes(begun.mode) ? begun : null
  } catch {
    return null
  }
}

export function forgetBegun(): void {
  try {
    window.sessionStorage.removeItem(BEGUN_KEY)
  } catch {
    return
  }
}
