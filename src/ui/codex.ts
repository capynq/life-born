import { ACTION_LABELS, type Action } from './actions'
import { CosmicCalendar } from './calendar'
import { element, iconButton } from './dom'
import type { FeedEntry } from './feedTypes'
import { storyKeep } from './storyRules'
import { StoryList } from './storyList'
import type { IconName } from './icons'
import type { KeyValueStorage } from './onboarding'
import type { FloatingPanel } from './panels'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import type { CosmicClock } from './timeScale'
import { YourStars, type YourStarRow } from './yourStars'

export const CODEX_TABS = ['saved', 'story', 'timeline'] as const
export type CodexTab = (typeof CODEX_TABS)[number]

const TAB_ICON: Record<CodexTab, IconName> = { saved: 'star', story: 'log', timeline: 'calendar' }
const TAB_ACTION: Record<CodexTab, Action> = { saved: 'yourStars', story: 'eventLog', timeline: 'calendar' }
const TAB_LABEL: Record<CodexTab, string> = { saved: 'Saved', story: 'Story', timeline: 'Timeline' }
const STORY_REFRESH_MS = 1000
const NO_SAVED = (): boolean => false

export interface CodexDeps {
  onStar(key: number): void
  onShowPlace(key: number): void
  onPick(entry: FeedEntry): void
  onActivate(entry: FeedEntry): void
}

export class Codex implements FloatingPanel {
  private readonly panel: HTMLElement
  private readonly toggleButton: HTMLButtonElement
  private readonly tabButtons = new Map<CodexTab, HTMLButtonElement>()
  private readonly bodies = new Map<CodexTab, HTMLElement>()
  private readonly saved: YourStars
  private readonly story: StoryList
  private readonly calendar: CosmicCalendar
  private current: CodexTab = 'story'
  private shown = false
  private nextStoryAt = Number.NEGATIVE_INFINITY

  constructor(parent: HTMLElement, private readonly tips: TipLayer, store: KeyValueStorage, deps: CodexDeps) {
    const dock = element('div', 'codex-dock')
    this.panel = element('section', 'panel codex')
    this.panel.hidden = true
    this.panel.setAttribute('aria-label', 'Codex')
    const tabRow = element('div', 'codex-tabs')
    for (const tab of CODEX_TABS) {
      const button = iconButton(TAB_ICON[tab], TAB_LABEL[tab], 'btn codex-tab')
      button.dataset.tab = tab
      this.tip(button, TAB_ACTION[tab])
      button.addEventListener('click', () => {
        this.show(tab)
      })
      this.tabButtons.set(tab, button)
      tabRow.append(button)
      const body = element('div', 'codex-body')
      body.dataset.tab = tab
      this.bodies.set(tab, body)
    }
    this.saved = new YourStars(deps.onStar, deps.onShowPlace, store)
    this.story = new StoryList(deps.onActivate)
    this.bodies.get('saved')?.append(this.saved.node)
    this.bodies.get('story')?.append(this.story.node)
    this.calendar = new CosmicCalendar(this.bodies.get('timeline') ?? this.panel, tips, deps.onPick)
    this.panel.append(tabRow, ...this.bodies.values())
    this.toggleButton = iconButton('codex', ACTION_LABELS.codex.label, 'btn codex-toggle')
    this.toggleButton.setAttribute('aria-expanded', 'false')
    this.tip(this.toggleButton, 'codex')
    this.toggleButton.addEventListener('click', () => {
      this.toggle()
    })
    dock.append(this.panel, this.toggleButton)
    parent.append(dock)
    this.paint()
  }

  get isOpen(): boolean {
    return this.shown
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
    this.nextStoryAt = Number.NEGATIVE_INFINITY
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
    if (!this.shown) {
      return
    }
    if (this.current === 'timeline') {
      this.calendar.update(entries, clock, nameOf, at)
    }
    if (this.current === 'story' && at >= this.nextStoryAt) {
      this.nextStoryAt = at + STORY_REFRESH_MS
      this.story.render(entries.filter((entry) => storyKeep(entry, NO_SAVED)))
    }
  }

  updateSaved(rows: readonly YourStarRow[]): void {
    this.saved.update(rows)
  }

  private paint(): void {
    this.panel.hidden = !this.shown
    this.toggleButton.setAttribute('aria-expanded', String(this.shown))
    this.toggleButton.classList.toggle('is-open', this.shown)
    for (const [tab, button] of this.tabButtons) {
      button.setAttribute('aria-pressed', String(this.shown && tab === this.current))
    }
    for (const [tab, body] of this.bodies) {
      body.hidden = tab !== this.current
    }
    if (this.shown && this.current === 'saved') {
      this.saved.show()
    }
    this.calendar.setOpen(this.shown && this.current === 'timeline')
  }

  private tip(button: HTMLButtonElement, action: Action): void {
    const { label, hotkey } = ACTION_LABELS[action]
    button.dataset.tip = `${label} — ${hotkey}`
    button.setAttribute('aria-label', label)
    attachElementTip(this.tips, button)
    refreshElementTip(this.tips, button)
  }
}
