import { element, setText } from './dom'
import type { FeedEntry } from './feedTypes'
import { TIER_MARK } from './feedTypes'
import { formatYearsShort, yearsOf } from './timeScale'

export const STORY_EMPTY = 'Nothing to tell yet. Firsts, saved stars and big events land here.'

export class StoryList {
  readonly node: HTMLDivElement
  private readonly list: HTMLOListElement
  private readonly empty: HTMLParagraphElement
  private signature = ''

  constructor(private readonly onActivate: (entry: FeedEntry) => void) {
    this.node = element('div', 'story-list')
    this.list = element('ol', 'feed-list')
    this.empty = element('p', 'codex-empty', STORY_EMPTY)
    this.node.append(this.list, this.empty)
  }

  render(entries: readonly FeedEntry[]): void {
    const shown = [...entries].reverse()
    this.empty.hidden = shown.length > 0
    const signature = shown.map((e) => `${e.id}:${e.count}:${e.gone}`).join(',')
    if (signature === this.signature) {
      return
    }
    this.signature = signature
    this.list.replaceChildren(...shown.map((entry) => this.row(entry)))
  }

  private row(entry: FeedEntry): HTMLLIElement {
    const item = element('li')
    const button = element('button', 'feed-row')
    button.type = 'button'
    button.dataset.tier = entry.tier
    button.disabled = entry.subject.kind === 'none'
    if (entry.gone) {
      button.dataset.gone = 'true'
    }
    const time = element('span', 'feed-time')
    setText(time, formatYearsShort(yearsOf(entry.time)))
    const mark = element('span', 'feed-mark')
    setText(mark, TIER_MARK[entry.tier])
    const text = element('span', 'feed-text')
    setText(text, entry.repeatKey !== undefined && entry.count > 1 ? `${entry.text} ×${entry.count}` : entry.text)
    const gone = element('span', 'feed-gone', '(gone)')
    gone.hidden = !entry.gone
    button.append(time, mark, text, gone)
    button.addEventListener('click', () => {
      this.onActivate(entry)
    })
    item.append(button)
    return item
  }
}
