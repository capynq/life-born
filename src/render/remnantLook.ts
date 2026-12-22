import {
  COOL_AGES, FEED_FROM, HOLE_REACH, MAGNETAR_AGE, MAGNETAR_PROGENITOR, NEWBORN_AGE, NEWBORN_FADE, NS_REACH,
  PULSAR_TURN, SIP_FROM, SLOW_TURN_S, SPUN_UP_MASS,
} from './remnant.constants'
import { ease01 } from './remnantPaint'

/* Which version of a black hole or neutron star the page's facts call for (LB-134). The painters never branch on the version: they read the strengths, which change smoothly; the name is what the card is framed by and what tests check. */

export type HoleVersion = 'quiet' | 'sipping' | 'feeding' | 'jets' | 'torn'

export interface HoleFacts {
  /* FrameData.feed, the signed Eddington ratio: how brightly it eats, and which way its disc turns. */
  lambda: number
  /* FrameData.holeJet, or a jet the page saw leave it a moment ago. */
  jet: boolean
  /* A star was torn apart here lately. */
  torn: boolean
}

export function holeVersion(f: HoleFacts): HoleVersion {
  if (f.torn) {
    return 'torn'
  }
  if (f.jet) {
    return 'jets'
  }
  const m = Math.abs(f.lambda)
  return m >= FEED_FROM ? 'feeding' : m >= SIP_FROM ? 'sipping' : 'quiet'
}

export function holeReach(jet: number, torn: number): number {
  return torn > 0 ? HOLE_REACH.torn : jet > 0 ? HOLE_REACH.jet : HOLE_REACH.disc
}

export type NeutronVersion = 'newborn' | 'pulsar' | 'spunUp' | 'magnetar' | 'quiet'

export interface NeutronFacts {
  mass: number
  /* Game seconds since the star it was died. */
  age: number
  /* The mass of that star, 0 when it is not known (then it is never a magnetar). */
  progenitor: number
  pulsar: boolean
  /* 1 for a strong pulsar, falling to 0 at the death line. */
  beam: number
  /* Its true period and the sign of its spin. */
  periodS: number
  sense: number
}

export function neutronVersion(f: NeutronFacts): NeutronVersion {
  if (f.pulsar && f.mass > SPUN_UP_MASS) {
    return 'spunUp'
  }
  if (f.age < NEWBORN_AGE) {
    return 'newborn'
  }
  if (f.progenitor >= MAGNETAR_PROGENITOR && f.age < MAGNETAR_AGE) {
    return 'magnetar'
  }
  return f.pulsar ? 'pulsar' : 'quiet'
}

/* How strongly each part of a neutron star is drawn, 0 to 1; `cool` runs from 2 (just quiet) to 0 (ages old). */
export interface NeutronParts {
  hot: number
  nebula: number
  beam: number
  loops: number
  fan: number
  ring: number
  wings: number
  cool: number
}

export const NEUTRON_PARTS = ['hot', 'nebula', 'beam', 'loops', 'fan', 'ring', 'wings'] as const
const BEAM_MIN = 0.45
const NEWBORN_BEAM = 0.9

export function coolStage(age: number): number {
  const [from, to] = COOL_AGES
  return 2 * (1 - Math.min(1, Math.max(0, Math.log(Math.max(age, 1) / from) / Math.log(to / from))))
}

export function neutronParts(f: NeutronFacts): NeutronParts {
  const cool = coolStage(f.age)
  const none = { hot: 1, nebula: 0, beam: 0, loops: 0, fan: 0, ring: 0, wings: 0, cool }
  const version = neutronVersion(f)
  if (version === 'spunUp') {
    return { ...none, fan: 1, ring: 1 }
  }
  const nebula = 1 - ease01(NEWBORN_FADE[0], NEWBORN_FADE[1], f.age)
  if (version === 'magnetar') {
    return { ...none, nebula, wings: 1 }
  }
  const beam = f.pulsar ? BEAM_MIN + (1 - BEAM_MIN) * Math.min(1, Math.max(0, f.beam)) : 0
  if (version === 'newborn') {
    return { ...none, nebula, beam: NEWBORN_BEAM }
  }
  return version === 'pulsar' ? { ...none, nebula, beam, loops: 1 - nebula } : { ...none, hot: 0, nebula }
}

/* Wall seconds a drawn turn takes: a slower pulsar turns a little slower, a magnetar and a cold star slowest. */
export function neutronTurnS(f: NeutronFacts): number {
  const version = neutronVersion(f)
  if (version === 'magnetar' || version === 'quiet' || !Number.isFinite(f.periodS)) {
    return SLOW_TURN_S
  }
  const t = PULSAR_TURN.seconds * Math.pow(f.periodS / PULSAR_TURN.at, PULSAR_TURN.power)
  return Math.min(PULSAR_TURN.max, Math.max(PULSAR_TURN.min, t))
}

/* The length of a neutron star's longest light, in px, for a star of radius R: at least what makes it readable as a dot on the map. */
export function neutronReachPx(R: number, share: number): number {
  return Math.max(NS_REACH.smallPx, share * R)
}

/* How far anything drawn round it may reach. */
export function neutronBoundPx(R: number, p: NeutronParts): number {
  if (p.nebula + p.beam + p.loops + p.fan + p.wings === 0) {
    return NS_REACH.body * Math.max(2, R) + 1
  }
  const share = Math.max(p.nebula > 0 ? NS_REACH.nebula : 0, p.beam > 0 ? NS_REACH.beam : 0, p.fan > 0 ? NS_REACH.fan : 0, p.wings > 0 ? NS_REACH.wings : 0)
  return neutronReachPx(R, share) * 1.2 + 3
}
