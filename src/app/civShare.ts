import { civName } from '../names/civNames'
import type { ShareView } from '../ui/shareBar'
import type { CivBook, CivInfo } from './civBook'

/* Who holds a galaxy (LB-124 share bar): each live civ's settled stars among the galaxy's members, in founding order (civ ids rise as civs are founded, so a segment never jumps place as shares move), and the stars nobody holds. A civ's stars are counted as the rail counts them: its settled lights, or its home star while it holds none (`railStars`); a light counts here when its host star is one of the galaxy's members, so a civ with lights outside the galaxy's outline shows part of its rail count, and its tip says so. */

export interface CivShare {
  civ: number
  here: number
  total: number
}

export interface GalaxyShare {
  civs: CivShare[]
  settled: number
  rest: number
}

/* A civ's star count as the rail shows it. */
export function railStars(lights: number): number {
  return Math.max(1, lights)
}

/* The home of a people that holds no star yet, by its host's body id; -1 for one that does, or whose home is not known. */
export function homeOnlyHost(info: CivInfo): number {
  return info.lights > 0 ? -1 : info.seatHost >= 0 ? info.seatHost : info.homeHost
}

export function galaxyShares(book: CivBook, members: ReadonlySet<number>, stars: number): GalaxyShare {
  const here = new Map<number, number>()
  for (let r = 0; r < book.count; r++) {
    const civ = book.civ[r]
    if (!book.isMark(r) && book.civs.has(civ) && members.has(book.host[r])) {
      here.set(civ, (here.get(civ) ?? 0) + 1)
    }
  }
  for (const info of book.civs.values()) {
    const home = homeOnlyHost(info)
    if (home >= 0 && members.has(home)) {
      here.set(info.id, 1)
    }
  }
  const civs: CivShare[] = []
  let settled = 0
  for (const [civ, n] of here) {
    civs.push({ civ, here: n, total: railStars(book.civs.get(civ)?.lights ?? 0) })
    settled += n
  }
  civs.sort((a, b) => a.civ - b.civ)
  return { civs, settled, rest: Math.max(0, stars - settled) }
}

export interface ShareLook {
  seed: number
  hueOf(civ: number): string
  patternOf(civ: number): number
  emblemOf(civ: number): string
}

/* A segment shows its emblem from this share of the bar. */
const EMBLEM_FROM = 0.09

const starsWord = (n: number): string => (n === 1 ? '1 star' : `${n} stars`)

/* The bar's picture of a share: null for a galaxy no civ holds. */
export function shareViewOf(share: GalaxyShare, look: ShareLook): ShareView | null {
  if (share.civs.length === 0) {
    return null
  }
  const whole = share.settled + share.rest
  return {
    segments: share.civs.map((c) => {
      const name = `The ${civName(look.seed, c.civ)}`
      const tip = c.here < c.total ? `${name}: ${starsWord(c.here)} here, ${c.total} in all` : `${name}: ${starsWord(c.here)}`
      return { civ: c.civ, count: c.here, hue: look.hueOf(c.civ), pattern: look.patternOf(c.civ), emblem: c.here / whole >= EMBLEM_FROM ? look.emblemOf(c.civ) : '', tip }
    }),
    rest: share.rest,
    restTip: `${starsWord(share.rest)} nobody holds`,
  }
}
