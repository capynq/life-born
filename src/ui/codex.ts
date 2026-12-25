import { ACTION_LABELS, keyTip, type Action } from './actions'
import { CosmicCalendar } from './calendar'
import { element, iconButton } from './dom'
import type { FeedEntry, FeedSubject } from './feedTypes'
import type { IconName } from './icons'
import type { FloatingPanel } from './panels'
import { SavedList, type SavedRowData } from './savedList'
import { entrySaved, storyKeep, storyKindOf, storyNewest, storyOrder } from './storyRules'
import { StoryList } from './storyList'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import type { CosmicClock } from './timeScale'
import { guideButton, setGuide } from './guideButton'

export const CODEX_TABS = ['saved', 'story', 'timeline'] as const
export type CodexTab = (typeof CODEX_TABS)[number]

const TAB_ICON: Record<CodexTab, IconName> = { saved: 'star', story: 'log', timeline: 'calendar' }
const TAB_ACTION: Record<CodexTab, Action> = { saved: 'yourStars', story: 'eventLog', timeline: 'calendar' }
const TAB_LABEL: Record<CodexTab, string> = { saved: 'Saved', story: 'Story', timeline: 'Timeline' }
const REFRESH_MS = 1000

export interface CodexDeps {
  onActivate(entry: FeedEntry): void
  onPick(entry: FeedEntry): void
  isSavedSubject(subject: FeedSubject): boolean
  isSavedBody(subject: FeedSubject): boolean
  savedRows(): SavedRowData[]
}

export class Codex implements FloatingPanel {
  private readonly panel: HTMLElement
  private readonly toggleButton: HTMLButtonElement
  private readonly guide = guideButton('story')
  private readonly tabButtons = new Map<CodexTab, HTMLButtonElement>()
  private readonly bodies = new Map<CodexTab, HTMLElement>()
  private readonly savedList: SavedList
  private readonly story: StoryList
  private readonly calendar: CosmicCalendar
  private readonly isSavedSubject: (subject: FeedSubject) => boolean
  private readonly isSavedBody: (subject: FeedSubject) => boolean
  private readonly savedRows: () => SavedRowData[]
  private current: CodexTab = 'story'
  private shown = false
  private nextStoryAt = Number.NEGATIVE_INFINITY
  private nextSavedAt = Number.NEGATIVE_INFINITY
  private newest = 0
  private seen = -1

  constructor(parent: HTMLElement, tips: TipLayer, deps: CodexDeps) {
    const dock = element('div', 'codex-dock')
    this.panel = element('section', 'panel codex')
    this.panel.hidden = true
    this.panel.setAttribute('aria-label', 'Codex')
    const tabRow = element('div', 'codex-tabs')
    for (const tab of CODEX_TABS) {
      const button = iconButton(TAB_ICON[tab], TAB_LABEL[tab], 'btn codex-tab')
      button.dataset.tab = tab
      this.tip(button, TAB_ACTION[tab], tips)
      button.addEventListener('click', () => {
        this.show(tab)
      })
      this.tabButtons.set(tab, button)
      tabRow.append(button)
      const body = element('div', 'codex-body')
      body.dataset.tab = tab
      this.bodies.set(tab, body)
    }
    this.savedList = new SavedList(tips)
    this.story = new StoryList(tips, deps.onActivate)
    this.bodies.get('saved')?.append(this.savedList.node)
    this.bodies.get('story')?.append(this.story.node)
    this.calendar = new CosmicCalendar(this.bodies.get('timeline') ?? this.panel, tips, deps.onPick)
    tabRow.append(this.guide)
    this.panel.append(tabRow, ...this.bodies.values())
    this.toggleButton = iconButton('codex', ACTION_LABELS.codex.label, 'btn codex-toggle')
    this.toggleButton.setAttribute('aria-expanded', 'false')
    this.tip(this.toggleButton, 'codex', tips)
    this.toggleButton.addEventListener('click', () => {
      this.toggle()
    })
    dock.append(this.panel, this.toggleButton)
    parent.append(dock)
    this.isSavedSubject = deps.isSavedSubject
    this.isSavedBody = deps.isSavedBody
    this.savedRows = deps.savedRows
    this.paint()
  }

  get isOpen(): boolean {
    return this.shown
  }

  savedNameOf(key: string): string | undefined {
    return this.savedRows().find((row) => row.key === key)?.name
  }

  get tab(): CodexTab {
    return this.current
  }

  get savedShown(): boolean {
    return this.shown && this.current === 'saved'
  }

  toggle(): boolean {
    if (this.shown) {
      this.close()
    } else {
      this.show(this.current)
    }
    return this.shown
  }

  close(): void {
    this.shown = false
    this.paint()
  }

  show(tab: CodexTab): void {
    this.current = tab
    this.shown = true
    this.seen = this.newest
    this.nextStoryAt = Number.NEGATIVE_INFINITY
    this.nextSavedAt = Number.NEGATIVE_INFINITY
    this.paint()
  }

  press(tab: CodexTab): void {
    if (this.shown && this.current === tab) {
      this.close()
      return
    }
    this.show(tab)
  }

  update(entries: readonly FeedEntry[], clock: CosmicClock, nameOf: (entry: FeedEntry) => string | undefined, at: number): void {
    const kept = storyOrder(entries.filter((entry) => storyKeep(entry, this.saved)))
    this.newest = storyNewest(entries, this.saved)
    if (this.seen < 0) {
      this.seen = this.newest
    }
    if (this.shown) {
      this.seen = this.newest
    }
    this.toggleButton.classList.toggle('has-new', !this.shown && this.newest > this.seen)
    if (!this.shown) {
      return
    }
    if (this.current === 'timeline') {
      this.calendar.update(entries, clock, nameOf, at)
    }
    if (this.current === 'story' && at >= this.nextStoryAt) {
      this.nextStoryAt = at + REFRESH_MS
      this.story.render(
        kept.map((entry) => ({ entry, kind: storyKindOf(entry, this.saved), saved: this.saved(entry) })),
        clock,
      )
    }
    if (this.current === 'saved') {
      if (at >= this.nextSavedAt) {
        this.nextSavedAt = at + REFRESH_MS
        this.savedList.render(this.savedRows())
      }
      this.savedList.make()
    }
  }

  private readonly saved = (entry: FeedEntry): boolean => entrySaved(entry, this.isSavedSubject, this.isSavedBody)

  private paint(): void {
    this.panel.hidden = !this.shown
    this.toggleButton.setAttribute('aria-expanded', String(this.shown))
    this.toggleButton.classList.toggle('is-open', this.shown)
    this.toggleButton.classList.toggle('has-new', !this.shown && this.newest > this.seen)
    for (const [tab, button] of this.tabButtons) {
      button.setAttribute('aria-pressed', String(this.shown && tab === this.current))
    }
    for (const [tab, body] of this.bodies) {
      body.hidden = tab !== this.current
    }
    setGuide(this.guide, this.current)
    if (this.shown && this.current === 'saved') {
      this.savedList.render(this.savedRows())
    }
    this.calendar.setOpen(this.shown && this.current === 'timeline')
  }

  private tip(button: HTMLButtonElement, action: Action, tips: TipLayer): void {
    button.dataset.tip = keyTip(action)
    button.setAttribute('aria-label', ACTION_LABELS[action].label)
    attachElementTip(tips, button)
    refreshElementTip(tips, button)
  }
}
