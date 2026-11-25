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

function counted(value: number, unit: string): string {
  const shown = round(value)
  return `${shown} ${unit}${shown === '1' ? '' : 's'}`
}

/* A turning period in plain words, from the true value in seconds: years above two years, days above two days, then hours and minutes. */
export function periodText(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 'not turning'
  }
  const days = seconds / DAY_S
  if (days >= 2 * YEAR_DAYS) {
    return counted(days / YEAR_DAYS, 'year')
  }
  if (days >= 2) {
    return counted(days, 'day')
  }
  if (seconds >= 2 * HOUR_S) {
    return counted(seconds / HOUR_S, 'hour')
  }
  return seconds >= 120 ? counted(seconds / 60, 'minute') : counted(seconds, 'second')
}

export function neutronSpinText(seconds: number): string {
  if (!(seconds > 0)) {
    return 'not spinning'
  }
  if (seconds <= 1) {
    const rate = round(1 / seconds)
    return rate === '1' ? 'once a second' : `${rate} times a second`
  }
  const every = round(seconds)
  return every === '1' ? 'once every second' : `once every ${every} seconds`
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

export function feedWordOf(lambda: number, jet: boolean): string {
  const m = Math.abs(lambda)
  if (jet && m >= FLOW_FROM) {
    return 'JETS'
  }
  return m >= FLOW_FROM ? 'FEEDING' : 'QUIET'
}

/* The card's line for what a body's close-up turns on: a star or white dwarf's true period, a neutron star's spin and whether it still beams, a hole's feeding. */
export function selfCardLine(kind: number, spin: Rotation, feed: number, jet: boolean): string | undefined {
  switch (kind) {
    case Kind.Star:
    case Kind.WhiteDwarf:
      return `TURNS EVERY ${periodText(spin.periodS).toUpperCase()}`
    case Kind.NeutronStar:
      return `SPIN ${neutronSpinText(spin.periodS).toUpperCase()} · ${spin.pulsar ? 'BEAMING' : 'NO LONGER BEAMING'}`
    case Kind.BlackHole:
      return Math.abs(feed) < FLOW_FROM ? 'QUIET · NOT FEEDING' : `FEEDING ${feedingText(feed, jet).toUpperCase()}`
    default:
      return undefined
  }
}
