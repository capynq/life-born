import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { element, setText } from './dom'
import { iconSvg, type IconName } from './icons'
import type { FeedEntry } from './feedTypes'
import type { StoryKind } from './storyRules'
import { ageAt, bangTime, formatYearsShort, yearsOf, type CosmicClock } from './timeScale'

export const STORY_EMPTY = 'Nothing to tell yet · firsts, saved bodies and big events land here'
export const NOTHING_TO_FLY_TO = 'Nothing to fly to'
const KIND_ICON: Record<StoryKind, IconName> = { saved: 'bookmark', first: 'flag', rare: 'bolt' }
const KIND_TIP: Record<StoryKind, string> = { saved: 'Saved body', first: 'First', rare: 'Rare event' }

export interface StoryRow {
  entry: FeedEntry
  kind: StoryKind
  saved?: boolean
}

export class StoryList {
  readonly node: HTMLDivElement
  private readonly list: HTMLOListElement
  private readonly empty: HTMLParagraphElement
  private signature = ''

  constructor(
    private readonly tips: TipLayer,
    private readonly onActivate: (entry: FeedEntry) => void,
  ) {
    this.node = element('div', 'story-list')
    this.list = element('ol', 'feed-list')
    this.empty = element('p', 'codex-empty', STORY_EMPTY)
    this.node.append(this.list, this.empty)
  }

  render(rows: readonly StoryRow[], clock: CosmicClock): void {
    const shown = [...rows].reverse()
    this.empty.hidden = shown.length > 0
    const signature = `${bangTime(clock)}|${shown.map((r) => `${r.entry.id}:${r.entry.count}:${r.entry.gone}:${r.kind}:${r.saved === true}`).join(',')}`
    if (signature === this.signature) {
      return
    }
    this.signature = signature
    this.list.replaceChildren(...shown.map((row) => this.row(row, clock)))
  }

  private row(row: StoryRow, clock: CosmicClock): HTMLLIElement {
    const { entry, kind } = row
    const tip = row.saved === true && kind !== 'saved' ? `${KIND_TIP[kind]} · saved body` : KIND_TIP[kind]
    const item = element('li')
    const button = element('button', 'feed-row story-row')
    button.type = 'button'
    button.dataset.tier = entry.tier
    button.disabled = entry.subject.kind === 'none'
    const text = entry.repeatKey !== undefined && entry.count > 1 ? `${entry.text} ×${entry.count}` : entry.text
    const time = element('span', 'feed-time')
    setText(time, formatYearsShort(yearsOf(ageAt(entry.time, clock))))
    const icon = element('span', `story-kind story-kind-${kind}`)
    icon.innerHTML = iconSvg(KIND_ICON[kind])
    icon.setAttribute('aria-label', tip)
    const label = element('span', 'feed-text', text)
    button.append(time, icon, label)
    button.dataset.tip = button.disabled ? `${tip} · ${text} · ${NOTHING_TO_FLY_TO}` : `${tip} · ${text}`
    attachElementTip(this.tips, button)
    refreshElementTip(this.tips, button)
    button.addEventListener('click', () => {
      this.onActivate(entry)
    })
    item.append(button)
    return item
  }
}
