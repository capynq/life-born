import type { SlotCondition } from '../systems/lost'
import type { PlanetSpec, PlanetState } from '../systems/types'
import { isHabitable } from '../systems/habitability'
import { planetClassLabel } from './describe'
import { FORMING_PHRASE, LOSS_PHRASE } from './messages'
import { lowerFirst } from './sentence'

export const STRIP_MAX_SLOTS = 8
export const STRIP_COLS = 4

export type SlotStatus = 'present' | 'forming' | 'lost' | 'engulfed' | 'stripped' | 'supernova' | 'blackHole'
export type GhostStatus = 'stripped' | 'engulfed'
export type HabitableMark = 'none' | 'zone' | 'habitable'

export interface SlotStyle {
  filled: boolean
  cross: boolean
  note: string
}

const SLOT_STYLE: Record<SlotStatus, SlotStyle> = {
  present: { filled: true, cross: false, note: '' },
  forming: { filled: false, cross: false, note: FORMING_PHRASE },
  lost: { filled: false, cross: true, note: LOSS_PHRASE.lost },
  engulfed: { filled: false, cross: true, note: LOSS_PHRASE.engulfed },
  stripped: { filled: false, cross: false, note: 'stripped (now a rogue)' },
  supernova: { filled: false, cross: true, note: LOSS_PHRASE.supernova },
  blackHole: { filled: false, cross: true, note: LOSS_PHRASE.blackHole },
}

export function slotStyleFor(status: SlotStatus): SlotStyle {
  return SLOT_STYLE[status]
}

export function lostSlotStatus(lost: SlotCondition | null, cause: string | undefined, rogue: boolean): SlotStatus {
  if (lost === null) {
    return 'present'
  }
  if (lost === 'forming') {
    return 'forming'
  }
  if (lost === 'engulfed') {
    return 'engulfed'
  }
  if (rogue) {
    return 'stripped'
  }
  if (cause === 'supernova') {
    return 'supernova'
  }
  if (cause === 'swallowed') {
    return 'blackHole'
  }
  return 'lost'
}

export function slotCount(planets: number): number {
  return Math.max(0, Math.min(planets, STRIP_MAX_SLOTS))
}

export function slotPlacement(index: number, cols = STRIP_COLS): { row: number; col: number } {
  return { row: Math.floor(index / cols), col: index % cols }
}

export function habitableMark(state: Pick<PlanetState, 'inHabitableZone' | 'cls'>, status: SlotStatus = 'present'): HabitableMark {
  if (!state.inHabitableZone || status !== 'present') {
    return 'none'
  }
  return isHabitable(state) ? 'habitable' : 'zone'
}

export function slotTooltip(name: string, state: Pick<PlanetState, 'cls' | 'tempK'>, status: SlotStatus = 'present'): string {
  const note = SLOT_STYLE[status].note
  const base = `${name} · ${lowerFirst(planetClassLabel(state.cls, state.tempK))} · ${Math.round(state.tempK)} K`
  return note === '' ? base : `${base} · ${note}`
}

export function isPickable(status: SlotStatus): boolean {
  return status === 'present'
}

export function ghostTooltip(name: string, status: GhostStatus): string {
  const letter = name.slice(name.lastIndexOf(' ') + 1)
  return `${letter} · ${SLOT_STYLE[status].note}`
}

export function isGhostStatus(status: SlotStatus): status is GhostStatus {
  return status === 'stripped' || status === 'engulfed'
}

export class UpgradeSchedule {
  private readonly pending: boolean[] = new Array<boolean>(STRIP_MAX_SLOTS).fill(false)

  get remaining(): number {
    let total = 0
    for (const flag of this.pending) {
      if (flag) {
        total++
      }
    }
    return total
  }

  mark(index: number): void {
    if (index >= 0 && index < STRIP_MAX_SLOTS) {
      this.pending[index] = true
    }
  }

  markAll(count: number): void {
    for (let i = 0; i < slotCount(count); i++) {
      this.pending[i] = true
    }
  }

  clear(): void {
    this.pending.fill(false)
  }

  step(upgrade: (index: number) => void): boolean {
    for (let i = 0; i < STRIP_MAX_SLOTS; i++) {
      if (this.pending[i]) {
        this.pending[i] = false
        upgrade(i)
        break
      }
    }
    return this.remaining > 0
  }
}

export const STRIP_LEGEND = '× lost · hollow = rogue'
export const FORMING_LEGEND = 'dashed = forming'

export type SlotPaint = 'none' | 'globe' | 'disc'

export function refreshPaint(same: boolean, sameBody: boolean, status: SlotStatus): SlotPaint {
  if (!isPickable(status)) {
    return same ? 'none' : 'disc'
  }
  return sameBody ? 'globe' : 'disc'
}

export function legendFor(statuses: readonly SlotStatus[]): string {
  const forming = statuses.some((status) => status === 'forming')
  const lost = statuses.some((status) => status !== 'present' && status !== 'forming')
  return [lost ? STRIP_LEGEND : '', forming ? FORMING_LEGEND : ''].filter((part) => part !== '').join(' · ')
}

/* A strip slot's place in the strip is not the planet's place in its system: slots that never formed are left out of the strip, so the click selects by the planet's own index. */
export function planetIndexOfSlot(planets: readonly PlanetSpec[], slot: number): number {
  return planets[slot].index
}

