import { hash32 } from '../sim/rng'
import { HEADS, isBlocked, MIDS } from './generate'

const CIV_SALT = 0x63766e6d
const PEOPLE_TAILS: readonly string[] = ['ni', 'ri', 'li', 'shi', 'ran', 'lan', 'dar', 'tei', 'vi', 'sai', 'mor', 'kan', 'thi', 'ren', 'lo', 'zu']

type GivenName = (civ: number) => string | null

const given = new Map<number, GivenName>()

/* The one place a people's name can be set from outside (LB-134): `name` is asked first for every people of this universe, wherever its name is shown or written, and answers null for a people that keeps its own. Its answer for a people must never change. */
export function giveCivNames(seed: number, name: GivenName): void {
  given.set(seed, name)
}

/* A civilisation's people name: the one it was given, else one from the world seed and the sim's civ id (deterministic, so a reload shows the same name): a head, a middle and a people ending, "Kelani". Not stored, not renamable yet (LB-101). */
export function civName(seed: number, civ: number): string {
  const name = given.get(seed)?.(civ)
  if (name !== undefined && name !== null) {
    return name
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    let h = hash32(hash32(hash32(seed, CIV_SALT), civ), attempt)
    const head = HEADS[h % HEADS.length]
    h = Math.floor(h / HEADS.length)
    const mid = MIDS[h % MIDS.length]
    h = Math.floor(h / MIDS.length)
    const name = head + mid + PEOPLE_TAILS[h % PEOPLE_TAILS.length]
    if (!isBlocked(name)) {
      return name
    }
  }
  return `Civ ${civ}`
}

/* "The Kelani", the form the cards, the panel and the HUD use. */
export function civTitle(seed: number, civ: number): string {
  return `The ${civName(seed, civ)}`
}

/* "the Kelani", the form a sentence uses. */
export function civWord(seed: number, civ: number): string {
  return `the ${civName(seed, civ)}`
}
