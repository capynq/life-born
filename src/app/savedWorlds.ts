import { HabitableHold, habitabilityLostNote } from '../render/planetOverlay'
import { isHabitable } from '../systems/habitability'
import { hostSystemId } from '../systems'
import type { FeedDraft, FocusTarget } from '../ui/feedTypes'
import { say } from '../ui/messages'
import type { ToastSink } from '../ui/toastPolicy'
import type { FrameData } from '../worker/protocol'
import { hostIndexOf } from './savedRows'
import { refKey, type SavedBook } from './savedBodies'
import type { WorldLookup } from './worldLookup'

export const SAVED_WORLD_CHECK_MS = 250
export const SAVED_WORLD_HOLD_MS = 3000
export const SAVED_WORLD_GAP_MS = 60000

export interface SavedWorldsDeps {
  book: Pick<SavedBook, 'rows'>
  lookup: Pick<WorldLookup, 'slotAt' | 'worldStateOf' | 'hostLightOf'>
  log: { push(draft: FeedDraft): unknown }
  toasts: Pick<ToastSink, 'push'>
  restored?: readonly string[] | undefined
  lifeTold?: (sysId: number, planet: number, nowMs: number) => boolean
  holdMs?: number
  gapMs?: number
}

interface Watch {
  stays: HabitableHold
  returns: HabitableHold
  inside: boolean
  announcedAt: number
}

/* Saved planets and moons that leave the habitable zone, or come back, get one toast and one Story row (none when the life on a world was just told to end: that toast already says what happened). A change must hold for a while before it is told, and one world is told at most once per gap, because a class can flip back and forth at the zone edge. The keys of the worlds told as outside are saved, so a reload does not tell them again. */
export class SavedWorlds {
  private readonly watches = new Map<string, Watch>()
  private readonly outside: Set<string>
  private nextAt = Number.NEGATIVE_INFINITY
  private readonly d: SavedWorldsDeps

  constructor(deps: SavedWorldsDeps) {
    this.d = deps
    this.outside = new Set(deps.restored ?? [])
  }

  exportState(): string[] {
    const saved = new Set(this.d.book.rows.map(refKey))
    return [...this.outside].filter((key) => saved.has(key))
  }

  observe(frame: FrameData, nowMs: number): void {
    if (nowMs < this.nextAt) {
      return
    }
    this.nextAt = nowMs + SAVED_WORLD_CHECK_MS
    const seen = new Set<string>()
    for (const ref of this.d.book.rows) {
      if (ref.kind === 'star') {
        continue
      }
      const at = hostIndexOf(frame, ref.id)
      const reading = at < 0 ? undefined : this.d.lookup.slotAt(frame, at, ref.planet)
      const planet = reading?.state === 'present' ? reading.planet : undefined
      const moon = ref.kind === 'moon' ? planet?.moons[ref.moon] : undefined
      if (planet === undefined || (ref.kind === 'moon' && moon === undefined)) {
        continue
      }
      const key = refKey(ref)
      seen.add(key)
      const state = this.d.lookup.worldStateOf(planet, frame, at)
      const habitable = ref.kind === 'moon' ? state.inHabitableZone : isHabitable(state)
      const watch = this.watchOf(key, habitable, nowMs)
      const next = this.update(watch, habitable, nowMs)
      if (next === watch.inside) {
        continue
      }
      watch.inside = next
      watch.announcedAt = nowMs
      this.setOutside(key, !next)
      const name = moon === undefined ? planet.name : moon.name
      const text = next ? say('savedWorldBack', name) : say('savedWorldLeft', name, habitabilityLostNote(state, this.d.lookup.hostLightOf(frame, at)))
      if (this.d.lifeTold?.(hostSystemId(frame, at), ref.planet, nowMs) === true) {
        continue
      }
      this.tell(text, { subject: { kind: 'planet', id: ref.id, sysId: ref.id, planetIndex: ref.planet }, x: frame.x[at], y: frame.y[at], time: frame.time })
    }
    for (const key of this.watches.keys()) {
      if (!seen.has(key)) {
        this.watches.delete(key)
      }
    }
    this.forgetUnsaved()
  }

  private forgetUnsaved(): void {
    if (this.outside.size === 0) {
      return
    }
    const saved = new Set(this.d.book.rows.map(refKey))
    for (const key of this.outside) {
      if (!saved.has(key)) {
        this.outside.delete(key)
      }
    }
  }

  private watchOf(key: string, habitable: boolean, nowMs: number): Watch {
    const known = this.watches.get(key)
    if (known !== undefined) {
      return known
    }
    const inside = this.outside.has(key) ? false : habitable
    const holdMs = this.d.holdMs ?? SAVED_WORLD_HOLD_MS
    const watch: Watch = { stays: new HabitableHold(holdMs), returns: new HabitableHold(holdMs), inside, announcedAt: Number.NEGATIVE_INFINITY }
    watch.stays.update(inside ? 1 : 0, nowMs)
    watch.returns.update(inside ? 0 : 1, nowMs)
    this.watches.set(key, watch)
    this.setOutside(key, !inside)
    return watch
  }

  /* The state the world is in once the change has held: it stays inside until it was outside for the hold, and stays outside until it was inside for the hold. */
  private update(watch: Watch, habitable: boolean, nowMs: number): boolean {
    const stillInside = watch.stays.update(habitable ? 1 : 0, nowMs)
    const stillOutside = watch.returns.update(habitable ? 0 : 1, nowMs)
    const settled = watch.inside ? stillInside : stillOutside
    const quiet = nowMs - watch.announcedAt >= (this.d.gapMs ?? SAVED_WORLD_GAP_MS)
    return settled || !quiet ? watch.inside : !watch.inside
  }

  private setOutside(key: string, outside: boolean): void {
    if (outside) {
      this.outside.add(key)
    } else {
      this.outside.delete(key)
    }
  }

  private tell(message: ReturnType<typeof say>, where: FocusTarget): void {
    this.d.toasts.push([{ ...message, where }])
    this.d.log.push({ tier: 'notable', text: message.text, time: where.time, subject: where.subject, x: where.x, y: where.y, source: 'world' })
  }
}
