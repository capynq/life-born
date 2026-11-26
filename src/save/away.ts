import type { StoryEntry } from '../names/book'
import { rateLabel } from '../ui/rateLabel'
import { DEFAULT_SPEED, RESUME_SPEED_MAX, snapToRung } from '../ui/speed'
import { formatYears, yearsOf } from '../ui/timeScale'
import type { FeedRecord } from '../worker/feed'
import type { SaveSummary } from './format'

export interface AwayTally {
  sinceSimTime: number
  starsBorn: number
  supernovae: number
  starsLost: number
  holeMerges: number
  novae: number
}

export interface AwayInput {
  nowMs: number
  savedAt: number
  summary: SaveSummary
  tally: AwayTally
  stories: readonly { name: string; entry: StoryEntry }[]
  savedSpeed?: number
  leftAt?: number
}

export interface AwayNote {
  heading: string
  lines: string[]
}

const MAX_STORIES = 2
const MINUTE_MS = 60_000
const MINUTES_PER_HOUR = 60
const HOURS_PER_DAY = 24

export function emptyTally(simTime: number): AwayTally {
  return { sinceSimTime: simTime, starsBorn: 0, supernovae: 0, starsLost: 0, holeMerges: 0, novae: 0 }
}

export function tallyRecords(tally: AwayTally, records: readonly FeedRecord[]): void {
  for (const record of records) {
    switch (record.type) {
      case 'starBorn':
        tally.starsBorn++
        break
      case 'starDied':
        if (record.extra?.supernova === true) {
          tally.supernovae++
        } else {
          tally.starsLost++
        }
        break
      case 'typeIa':
        tally.supernovae++
        break
      case 'blackHoleCapture':
        tally.starsLost++
        break
      case 'nova':
        tally.novae++
        break
      case 'holesMerged':
        tally.holeMerges++
        break
      default:
        break
    }
  }
}

function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`
}

function durationText(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / MINUTE_MS)
  if (minutes < MINUTES_PER_HOUR) {
    return `${minutes} min`
  }
  const hours = Math.floor(minutes / MINUTES_PER_HOUR)
  if (hours < HOURS_PER_DAY) {
    return `${hours} h ${minutes % MINUTES_PER_HOUR} min`
  }
  return `${Math.floor(hours / HOURS_PER_DAY)} d ${hours % HOURS_PER_DAY} h`
}

function universeLine(summary: SaveSummary): string {
  const age = formatYears(yearsOf(summary.epochTime)).toLowerCase()
  const parts = [`Your universe is ${age} old`, plural(summary.stars, 'star', 'stars')]
  if (summary.galaxies > 0) {
    parts.push(plural(summary.galaxies, 'galaxy', 'galaxies'))
  }
  if (summary.yourStars > 0) {
    parts.push(`${summary.yourStars.toLocaleString('en-US')} of your stars shining`)
  }
  return parts.join(' · ')
}

function tallyParts(tally: AwayTally): string[] {
  const parts: string[] = []
  if (tally.starsBorn > 0) {
    parts.push(plural(tally.starsBorn, 'star ignited', 'stars ignited'))
  }
  if (tally.supernovae > 0) {
    parts.push(plural(tally.supernovae, 'supernova', 'supernovae'))
  }
  if (tally.starsLost > 0) {
    parts.push(plural(tally.starsLost, 'star lost', 'stars lost'))
  }
  if (tally.holeMerges > 0) {
    parts.push(plural(tally.holeMerges, 'hole merger', 'hole mergers'))
  }
  if (tally.novae > 0) {
    parts.push(plural(tally.novae, 'nova', 'novae'))
  }
  return parts
}

function pickUpLine(savedAt: number, leftAt: number | undefined): string {
  if (leftAt === undefined || leftAt < savedAt) {
    return 'Picks up from your last save.'
  }
  const gap = leftAt - savedAt
  const span = gap < MINUTE_MS ? `${Math.round(gap / 1000)} s` : durationText(gap)
  return `Picks up from your last save, ${span} before you left.`
}

export function awayNote(input: AwayInput): AwayNote {
  const { summary, tally, stories } = input
  const lines = [universeLine(summary)]
  for (const story of stories.slice(0, MAX_STORIES)) {
    lines.push(story.entry.text)
  }
  const parts = tallyParts(tally)
  if (parts.length > 0) {
    const passed = formatYears(yearsOf(summary.simTime - tally.sinceSimTime)).toLowerCase()
    lines.push(`While you were away, ${passed} passed · ${parts.join(' · ')}`)
  } else if (stories.length === 0) {
    lines.push('Time stood still while you were away.')
    lines.push(pickUpLine(input.savedAt, input.leftAt))
  }
  if (input.savedSpeed !== undefined && input.savedSpeed <= 0) {
    lines.push('It resumes paused, as you left it · press Space to run.')
  }
  if (input.savedSpeed !== undefined && input.savedSpeed > RESUME_SPEED_MAX) {
    lines.push(`It resumes at ${rateLabel(DEFAULT_SPEED)}, not the ${rateLabel(snapToRung(input.savedSpeed))} you left it at.`)
  }
  const elapsed = input.nowMs - input.savedAt
  const heading = elapsed < MINUTE_MS ? 'Welcome back' : `Welcome back · away ${durationText(elapsed)}`
  return { heading, lines }
}
