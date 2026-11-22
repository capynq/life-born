import { Kind } from '../sim/bodies'
import type { Rotation } from '../systems/spin'
import { DAY_S } from '../systems/spin'

const HOUR_S = 3600
const YEAR_DAYS = 365.25
const FLOW_FROM = 1e-4
const THIN_FROM = 0.01
const CAP_RATIO = 0.95

function round(value: number): string {
  return value < 10 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value).toLocaleString('en-US')
}

/* A turning period in plain words, from the true value in seconds: years above two years, days above two days, then hours and minutes. */
export function periodText(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 'not turning'
  }
  const days = seconds / DAY_S
  if (days >= 2 * YEAR_DAYS) {
    return `${round(days / YEAR_DAYS)} years`
  }
  if (days >= 2) {
    return `${round(days)} days`
  }
  if (seconds >= 2 * HOUR_S) {
    return `${round(seconds / HOUR_S)} hours`
  }
  return seconds >= 120 ? `${round(seconds / 60)} minutes` : `${round(seconds)} seconds`
}

export function neutronSpinText(seconds: number): string {
  if (!(seconds > 0)) {
    return 'not spinning'
  }
  return seconds <= 1 ? `${round(1 / seconds)} times a second` : `once every ${round(seconds)} seconds`
}

export function feedingText(lambda: number, jet: boolean): string {
  const m = Math.abs(lambda)
  let text = 'quiet'
  if (m >= CAP_RATIO) {
    text = 'at its limit'
  } else if (m >= THIN_FROM) {
    text = `${Math.round(m * 100)}% of its limit`
  } else if (m >= FLOW_FROM) {
    text = 'a trickle'
  }
  return jet && m >= FLOW_FROM ? `${text} · jets` : text
}

/* The card's line for what a body's close-up turns on: a star or white dwarf's true period, a neutron star's spin and whether it still beams, a hole's feeding. */
export function selfCardLine(kind: number, spin: Rotation, feed: number, jet: boolean): string | undefined {
  switch (kind) {
    case Kind.Star:
    case Kind.WhiteDwarf:
      return `TURNS every ${periodText(spin.periodS)}`
    case Kind.NeutronStar:
      return `SPIN ${neutronSpinText(spin.periodS)} · ${spin.pulsar ? 'beaming' : 'no longer beaming'}`
    case Kind.BlackHole:
      return `FEEDING ${feedingText(feed, jet)}`
    default:
      return undefined
  }
}
