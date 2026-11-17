import { hash32 } from '../sim/rng'

const ONSETS: readonly string[] = [
  'V', 'Ash', 'Mir', 'Kel', 'Or', 'Sel', 'Tal', 'Im', 'Dra', 'Yen',
  'Zor', 'Ven', 'Lum', 'Cas', 'Ev', 'Nah', 'Quen', 'Bel', 'Fen', 'Rhu',
]
const VOWELS: readonly string[] = ['e', 'a', 'i', 'o', 'u', 'ai', 'ei']
const MIDDLES: readonly string[] = ['ir', 'ka', 'el', 'or', 'an', 'ul', 'is', 'ev', 'ar', 'om']
const ENDINGS: readonly string[] = [
  'lor', 'ka', 'ran', 'vex', 'da', 'rin', 'os', 'ith', 'mo', 'tar', 'ne', 'ix', 'ven', 'el', 'sa', 'on',
]
const TAG_MODULUS = 10000

export interface Identity {
  name: string
  tag: string
}

function take(list: readonly string[], seed: number): { text: string; rest: number } {
  return { text: list[seed % list.length], rest: Math.floor(seed / list.length) }
}

export function identityOf(worldSeed: number, anchorId: number): Identity {
  const h = hash32(worldSeed, anchorId)
  const threeSyllables = h % 2 === 1
  const onset = take(ONSETS, h)
  const vowel = take(VOWELS, onset.rest)
  let name = onset.text + vowel.text
  let rest = vowel.rest
  if (threeSyllables) {
    const middle = take(MIDDLES, rest)
    name += middle.text
    rest = middle.rest
  }
  name += take(ENDINGS, rest).text
  const tagNumber = hash32(h, 1) % TAG_MODULUS
  return { name, tag: `LBG-${String(tagNumber).padStart(4, '0')}` }
}
