import { hash32 } from '../sim/rng'
import { HEADS, isBlocked, MIDS } from './generate'

const CIV_SALT = 0x63766e6d
const PEOPLE_TAILS: readonly string[] = ['ni', 'ri', 'li', 'shi', 'ran', 'lan', 'dar', 'tei', 'vi', 'sai', 'mor', 'kan', 'thi', 'ren', 'lo', 'zu']

/* A civilisation's people name, from the world seed and the sim's civ id (deterministic, so a reload shows the same name): a head, a middle and a people ending, "Kelani". Not stored, not renamable yet (LB-101). */
export function civName(seed: number, civ: number): string {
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

/* "THE KELANI", the form the cards, the panel and the HUD use. */
export function civTitle(seed: number, civ: number): string {
  return `THE ${civName(seed, civ).toUpperCase()}`
}

/* "the Kelani", the form a sentence uses. */
export function civWord(seed: number, civ: number): string {
  return `the ${civName(seed, civ)}`
}
