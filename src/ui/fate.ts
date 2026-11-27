import { fateMilestones, type Fate, type FateEnd, type FateKind } from '../features/fate'
import { formatCount } from './describe'
import { say, type Message, type MessageKey } from './messages'
import type { PinKey } from './feedTypes'
import { formatYears, yearsOf } from './timeScale'

export interface FateChoice {
  fate: Fate
  label: string
  tip: string
}

export type PageEnd = FateEnd | 'freeze'

export const FATE_CHOICES: readonly FateChoice[] = [
  { fate: 'lambda', label: 'Realistic', tip: 'Expansion keeps speeding up forever, so the universe never ends' },
  { fate: 'freeze', label: 'Freeze', tip: 'Expansion slows but never stops, so the universe thins into cold dark and goes quiet' },
  { fate: 'crunch', label: 'Crunch', tip: 'Expansion stops, and then everything falls back together' },
  { fate: 'rip', label: 'Rip', tip: 'Expansion tears galaxies apart, then star systems, then everything' },
]

export const RIP_BORDER_FADE_MS = 3000
export const CRUNCH_CAP_SCALE = 1.25
export const CRUNCH_CAP_RATE = 4
export const FINALE_RATE = 1

export interface FateEndView {
  title: string
  line: string
  again: string
  lookAround: string
}

const END_VIEWS: Record<PageEnd, FateEndView> = {
  crunch: { title: 'The Big Crunch', line: 'Everything has fallen back together.', again: 'Begin again', lookAround: 'Look around' },
  rip: { title: 'The Big Rip', line: 'Space has torn everything apart.', again: 'Begin again', lookAround: 'Look around' },
  freeze: { title: 'The Big Freeze', line: 'The last stars have faded into the cold.', again: 'Begin again', lookAround: 'Look around' },
}

export const END_MESSAGE = { crunch: 'fateEndCrunch', rip: 'fateEndRip', freeze: 'fateEndFreeze' } as const satisfies Record<PageEnd, MessageKey>

export const END_PIN = { crunch: 'endCrunch', rip: 'endRip', freeze: 'endFreeze' } as const satisfies Record<PageEnd, PinKey>

export function fateEndView(end: PageEnd): FateEndView {
  return END_VIEWS[end]
}

export function fateStatLines(epochTime: number, stars: number, galaxies: number, worlds: number): string[] {
  return [`Age ${formatYears(yearsOf(epochTime))}`, `Stars ${formatCount(stars)}`, `Galaxies ${formatCount(galaxies)}`, `Worlds ${formatCount(worlds)}`]
}

export function fateSearch(search: string, fate: Fate): string {
  const query = new URLSearchParams(search)
  query.set('fate', fate)
  return `?${query.toString()}`
}

export interface FateBeat {
  messages: Message[]
  rate?: number
}

export class FateDirector {
  private readonly fired = new Set<FateKind>()
  private capped = false
  private turned = false
  private ripFadeFrom: number | null = null

  constructor(private readonly fate: Fate) {}

  private at(kind: FateKind): number | undefined {
    return fateMilestones(this.fate).find((stone) => stone.kind === kind)?.at
  }

  onEvent(kind: FateKind): FateBeat {
    if (this.fired.has(kind)) {
      return { messages: [] }
    }
    this.fired.add(kind)
    if (kind === 'turnaround') {
      this.turned = true
      return { messages: [say('fateTurnaround')] }
    }
    if (kind === 'ripGalaxies') {
      return { messages: [say('fateRipGalaxies'), say('fateSlowing')], rate: FINALE_RATE }
    }
    if (kind === 'ripSystems') {
      return { messages: [say('fateRipSystems')] }
    }
    return { messages: [] }
  }

  onFrame(frame: { hubble: number; scale: number }, speed: number): FateBeat | null {
    if (this.fate !== 'crunch' || this.capped || speed <= 0 || !(frame.hubble < 0) || !(frame.scale < CRUNCH_CAP_SCALE)) {
      return null
    }
    this.capped = true
    if (speed <= CRUNCH_CAP_RATE) {
      return { messages: [] }
    }
    return { messages: [say('fateSlowing')], rate: CRUNCH_CAP_RATE }
  }

  borderFade(epochTime: number, nowMs: number): number {
    const tear = this.at('ripGalaxies')
    if (tear === undefined || epochTime < tear) {
      return 1
    }
    if (this.ripFadeFrom === null) {
      this.ripFadeFrom = nowMs
    }
    return Math.max(0, 1 - (nowMs - this.ripFadeFrom) / RIP_BORDER_FADE_MS)
  }

  scaleNote(epochTime: number, hubble?: number): string | undefined {
    if (this.fate === 'crunch' && (this.turned || (hubble !== undefined && hubble < 0))) {
      return 'shrinking'
    }
    const tear = this.at('ripGalaxies')
    if (this.fate === 'rip' && tear !== undefined && epochTime >= tear) {
      return 'tearing'
    }
    return undefined
  }
}

export class FateEndLatch {
  private end: PageEnd | null = null
  private dismissed = false

  observe(end: PageEnd | null): boolean {
    if (end === null || this.end !== null) {
      return false
    }
    this.end = end
    return true
  }

  get isOpen(): boolean {
    return this.end !== null && !this.dismissed
  }

  get ended(): boolean {
    return this.end !== null
  }

  lookAround(): void {
    this.dismissed = true
  }
}

export function restartSearch(search: string, fate: Fate, rate: number): string {
  const query = new URLSearchParams(fateSearch(search, fate).slice(1))
  query.set('speed', String(rate))
  return `?${query.toString()}`
}
