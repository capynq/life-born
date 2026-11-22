import { hash32 } from '../sim/rng'

export const HEADS: readonly string[] = [
  'Ve', 'O', 'Mi', 'Ke', 'Tha', 'A', 'Sy', 'Lu', 'No', 'Ri', 'Ca', 'El', 'I', 'Za', 'Bre', 'Du',
  'Fa', 'Ha', 'Jo', 'Qui', 'Pe', 'Sa', 'Te', 'U', 'Wy', 'Xa', 'Ny', 'Ga', 'Cy', 'Ae', 'Me', 'Lo',
]

export const MIDS: readonly string[] = [
  'ra', 'li', 'no', 'the', 'ma', 'ri', 'sa', 'te', 'lu', 'ka', 'de', 'vi',
  'ne', 'so', 'ta', 'mu', 'ro', 'la', 'he', 'zi', 'do', 'pa', 'ya', 'ce',
]

export const TAILS: readonly string[] = [
  'la', 'rin', 'ra', 'na', 'lis', 'ron', 'mi', 'dra', 'thos', 'ris', 'va', 'nor', 'ka', 'lo', 'sei', 'phe',
  'tis', 'mar', 'len', 'dus', 'ne', 'ko', 'ya', 'zar', 'bel', 'rus', 'nix', 'dor', 'vyn', 'sha', 'tor', 'mos',
]

export type Tier = 'short' | 'long' | 'deep'

export const NAME_MAX = 20
export const NAME_CHARS = /^[A-Za-z0-9 '\-]+$/
export const MAX_ATTEMPTS = 16

export const BLOCKED_WORDS: readonly string[] = [
  'nazi', 'shit', 'cunt', 'dick', 'cock', 'rape', 'slut', 'porn', 'kike', 'none',
]

export const BLOCKED_STEMS: readonly string[] = [
  'fuck', 'hitler', 'whore', 'bitch', 'faggot', 'nigg',
]

/* Letters are the only word characters, so start, end, space, apostrophe, hyphen and digit all separate words; a trailing s is allowed for plurals. */
const BLOCKED_WORD_PATTERN = new RegExp(`(?<![a-z])(?:${BLOCKED_WORDS.join('|')})s?(?![a-z])`)

const NAME_SALT = 0x6e5a1d3b
const SHORT_POOL_LIMIT = 768
const LONG_ATTEMPTS = 8

function take(list: readonly string[], seed: number): { text: string; rest: number } {
  return { text: list[seed % list.length], rest: Math.floor(seed / list.length) }
}

export function candidateName(seed: number, id: number, attempt: number, tier: Tier): string {
  let h = hash32(hash32(hash32(seed, NAME_SALT), id), attempt)
  const head = take(HEADS, h)
  h = head.rest
  if (tier === 'short') {
    return head.text + take(TAILS, h).text
  }
  let name = head.text
  const middles = tier === 'long' ? 1 : 2
  for (let i = 0; i < middles; i++) {
    const middle = take(MIDS, h)
    name += middle.text
    h = middle.rest
  }
  return name + take(TAILS, h).text
}

export function tierFor(attempt: number, shortUsed: number): Tier {
  if (attempt < 2 && shortUsed < SHORT_POOL_LIMIT) {
    return 'short'
  }
  if (attempt < LONG_ATTEMPTS) {
    return 'long'
  }
  return 'deep'
}

export function isBlocked(name: string): boolean {
  const lower = name.toLowerCase()
  return BLOCKED_WORD_PATTERN.test(lower) || BLOCKED_STEMS.some((stem) => lower.includes(stem))
}

export function isUsableName(name: string, used: ReadonlySet<string>, allow?: string): boolean {
  const lower = name.toLowerCase()
  if (isBlocked(name)) {
    return false
  }
  return lower === allow || !used.has(lower)
}

export function cleanGiven(text: string): string {
  return text.trim().replace(/\s+/g, ' ')
}
