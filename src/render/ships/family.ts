import { hash32 } from '../../sim/rng'
import { BODIES, ENGINES_MOST, FAMILY_SALT, FINS, GLOWS, MARKS, METALS } from './ships.constants'

/* A people's family look (LB-143): every ship and station of a people carries the same few traits, dealt from the world's seed and its id, so it is the same after a reload. Ten peoples in a row have ten bodies, and no body meets the same fins twice within sixty; only the colour of its trim is the hue the map gives it, as on its shield. */
export interface Family {
  body: number
  fin: number
  metal: number
  mark: number
  engines: number
  glow: number
  hue: number
}

function deal(seed: number, salt: number, n: number): number[] {
  const out = Array.from({ length: n }, (_, k) => k)
  let h = hash32(seed, salt)
  for (let i = n - 1; i > 0; i--) {
    h = hash32(h, i)
    const j = h % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

interface Deck {
  seed: number
  bodies: number[]
  fins: number[]
  metals: number[]
}

let deck: Deck | null = null
/* The families of the deck's seed by id and hue, made once. */
const made = new Map<number, Family>()
const HUE_SPAN = 64

function lookOf(dealt: Deck, civ: number, hue: number): Family {
  const own = hash32(hash32(dealt.seed, FAMILY_SALT + 3), civ)
  return {
    body: dealt.bodies[civ % BODIES],
    fin: dealt.fins[(civ + Math.floor(civ / BODIES)) % FINS],
    metal: dealt.metals[civ % METALS],
    mark: hash32(own, 0) % MARKS,
    engines: 1 + (hash32(own, 1) % ENGINES_MOST),
    glow: hash32(own, 2) % GLOWS,
    hue,
  }
}

export function familyOf(seed: number, civ: number, hue: number): Family {
  if (deck === null || deck.seed !== seed) {
    deck = { seed, bodies: deal(seed, FAMILY_SALT, BODIES), fins: deal(seed, FAMILY_SALT + 1, FINS), metals: deal(seed, FAMILY_SALT + 2, METALS) }
    made.clear()
  }
  const key = civ * HUE_SPAN + hue
  let family = made.get(key)
  if (family === undefined) {
    family = lookOf(deck, civ, hue)
    made.set(key, family)
  }
  return family
}
