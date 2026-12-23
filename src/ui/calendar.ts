import { LATE_FLIP } from './calendar.constants'
import { LATE_MARK_TEXT } from './calendarText'
import { element, setText } from './dom'
import { resolveSubject, type FeedEntry, type FeedWorld, type PinKey } from './feedPolicy'
import { ageAt, formatYearsShort, yearsOf, type CosmicClock } from './timeScale'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { LATE_PINS } from './lateEras'
import { ERA_TITLES } from './eras'

export const PIN_TITLE: Record<PinKey, string> = {
  starBorn: 'First star',
  supernova: 'First supernova',
  galaxyFormed: 'First galaxy',
  centralMerge: 'First central black hole merger',
  habitableWorld: 'First habitable world',
  metalRich: 'First metal-rich star',
  rockyWorld: 'First rocky world',
  firstLife: 'First life',
  firstMinds: 'First minds',
  firstDisc: 'First disc galaxy',
  firstMerger: 'First galaxy merger',
  firstQuasar: 'First quasar',
  firstKilonova: 'First kilonova',
  firstNova: 'First nova',
  firstTidal: 'First star torn apart',
  firstGiant: 'First red giant',
  eraPeak: ERA_TITLES.peak,
  eraWaning: ERA_TITLES.waning,
  eraDim: ERA_TITLES.dim,
  lastStar: 'The last star is born',
  halfWorlds: 'Half the habitable worlds are gone',
  lastWorld: 'The last habitable world is gone',
  endCrunch: 'The Big Crunch',
  endRip: 'The Big Rip',
  endFreeze: 'The Big Freeze',
  firstStarfarers: 'First starfarers',
  firstContact: 'First contact',
  firstMegastructure: 'First megastructure',
  galaxyUnited: 'A galaxy united',
  firstCivLost: 'First civilisation lost',
}

export const CALENDAR_REFRESH_MS = 1000

export const CALENDAR_NOTE_EARLY = 'the first moments, one tick each'
export const CALENDAR_NOTE_LATE = 'firsts and turning points'

export function calendarNote(hasLatePins: boolean): string {
  return hasLatePins ? CALENDAR_NOTE_LATE : CALENDAR_NOTE_EARLY
}

export function pinnedFirsts(entries: readonly FeedEntry[]): FeedEntry[] {
  return entries.filter((e) => e.pinned === true && e.pin !== undefined)
}

export function tickFraction(time: number, now: number): number {
  if (!(now > 0)) {
    return 0
  }
  return Math.min(1, Math.max(0, time / now))
}

export function tickTip(entry: FeedEntry, galaxyName: string | undefined, age: number): string {
  if (entry.pin === undefined) {
    return entry.text
  }
  const label: string | undefined = PIN_TITLE[entry.pin]
  if (label === undefined) {
    return entry.text
  }
  const title = galaxyName === undefined ? label : `${label} · ${galaxyName}`
  return `${title} · ${formatYearsShort(yearsOf(age))}`
}

export interface PickDeps {
  focus(entry: FeedEntry): void
  gone(entry: FeedEntry): void
}

export function pickCalendarEntry(entry: FeedEntry, world: FeedWorld, deps: PickDeps): void {
  if (entry.subject.kind === 'none') {
    return
  }
  if (!resolveSubject(entry.subject, world).present) {
    deps.gone(entry)
  }
  deps.focus(entry)
}

export class CosmicCalendar {
  readonly node: HTMLElement
  private readonly track: HTMLElement
  private readonly nowLabel: HTMLSpanElement
  private readonly lateRow: HTMLDivElement
  private readonly lateMark: HTMLSpanElement
  private readonly note: HTMLSpanElement
  private readonly list: HTMLDivElement
  private readonly ticks = new Map<number, HTMLButtonElement>()
  private readonly current = new Map<number, FeedEntry>()
  private open = false
  private dirty = true
  private listSignature = ''
  private nextAt = Number.NEGATIVE_INFINITY

  constructor(
    parent: HTMLElement,
    private readonly tips: TipLayer,
    private readonly onPick: (entry: FeedEntry) => void,
  ) {
    this.node = element('section', 'panel calendar')
    this.node.hidden = true
    this.node.setAttribute('aria-label', 'Timeline')
    const head = element('div', 'panel-head')
    this.note = element('span', 'calendar-note', calendarNote(false))
    head.append(element('span', 'title', 'Timeline'), this.note)
    this.track = element('div', 'calendar-track')
    this.track.append(element('span', 'calendar-line'))
    this.lateRow = element('div', 'calendar-late-row')
    this.lateRow.hidden = true
    this.lateMark = element('span', 'calendar-late', LATE_MARK_TEXT)
    this.lateRow.append(this.lateMark)
    const labels = element('div', 'calendar-labels')
    this.nowLabel = element('span', 'calendar-now')
    labels.append(element('span', undefined, 'Big Bang'), this.nowLabel)
    this.list = element('div', 'calendar-list')
    this.node.append(head, this.track, this.lateRow, labels, this.list)
    parent.append(this.node)
  }

  get isOpen(): boolean {
    return this.open
  }

  toggle(): boolean {
    this.setOpen(!this.open)
    return this.open
  }

  close(): void {
    this.setOpen(false)
  }

  setOpen(open: boolean): void {
    this.open = open
    this.node.hidden = !open
    this.dirty = true
  }

  update(entries: readonly FeedEntry[], clock: CosmicClock, nameOf: (entry: FeedEntry) => string | undefined, at: number): void {
    if (!this.open || (!this.dirty && at < this.nextAt)) {
      return
    }
    this.dirty = false
    this.nextAt = at + CALENDAR_REFRESH_MS
    const nowAge = clock.epochTime
    setText(this.nowLabel, `Now · ${formatYearsShort(yearsOf(nowAge))}`)
    const live = new Set<number>()
    const named: { id: number; age: number; tip: string; life: boolean }[] = []
    for (const entry of pinnedFirsts(entries)) {
      live.add(entry.id)
      this.current.set(entry.id, entry)
      let node = this.ticks.get(entry.id)
      if (node === undefined) {
        node = this.makeTick(entry.id)
        this.ticks.set(entry.id, node)
      }
      const age = ageAt(entry.time, clock)
      node.style.left = `${tickFraction(age, nowAge) * 100}%`
      const tip = tickTip(entry, nameOf(entry), age)
      named.push({ id: entry.id, age, tip, life: entry.pin === 'firstLife' || entry.pin === 'firstMinds' })
      if (node.dataset.tip !== tip) {
        node.dataset.tip = tip
        node.setAttribute('aria-label', tip)
        refreshElementTip(this.tips, node)
      }
    }
    for (const [id, node] of this.ticks) {
      if (!live.has(id)) {
        node.remove()
        this.ticks.delete(id)
        this.current.delete(id)
      }
    }
    this.placeLateMark(entries, clock, nowAge)
    this.renderList(named.sort((a, b) => Number(b.life) - Number(a.life) || a.age - b.age))
  }

  /* The ticks by name, the firsts of life and of minds on top in the accent colour and the rest oldest first: the axis alone cannot say which tick is which without hovering each one. */
  private renderList(rows: readonly { id: number; tip: string; life: boolean }[]): void {
    const signature = rows.map((row) => `${row.id}|${row.tip}`).join(',')
    if (signature === this.listSignature) {
      return
    }
    this.listSignature = signature
    this.list.replaceChildren(
      ...rows.map((row) => {
        const item = element('button', row.life ? 'calendar-row is-life' : 'calendar-row', row.tip)
        item.type = 'button'
        item.addEventListener('click', () => {
          const entry = this.current.get(row.id)
          if (entry !== undefined) {
            this.onPick(entry)
          }
        })
        return item
      }),
    )
  }

  private placeLateMark(entries: readonly FeedEntry[], clock: CosmicClock, nowAge: number): void {
    let earliest: number | null = null
    for (const entry of pinnedFirsts(entries)) {
      if (entry.pin !== undefined && LATE_PINS.has(entry.pin)) {
        const age = ageAt(entry.time, clock)
        earliest = earliest === null ? age : Math.min(earliest, age)
      }
    }
    this.lateRow.hidden = earliest === null
    setText(this.note, calendarNote(earliest !== null))
    if (earliest !== null) {
      const at = tickFraction(earliest, nowAge)
      this.lateMark.style.left = `${at * 100}%`
      this.lateMark.classList.toggle('is-flipped', at > LATE_FLIP)
    }
  }

  private makeTick(id: number): HTMLButtonElement {
    const node = element('button', 'calendar-tick')
    node.type = 'button'
    node.addEventListener('click', () => {
      const entry = this.current.get(id)
      if (entry !== undefined) {
        this.onPick(entry)
      }
    })
    attachElementTip(this.tips, node)
    this.track.append(node)
    return node
  }
}
