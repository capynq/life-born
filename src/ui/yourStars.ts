import { displayName, type EndKind, type NameRecord, type StoryEntry } from '../names/book'
import { element, setText } from './dom'
import type { KeyValueStorage } from './onboarding'
import { formatYears, formatYearsShort, yearsOf } from './timeScale'

export const YOUR_STARS_KEY = 'lifeborn.yourStars'
export const YOUR_STARS_EMPTY = 'No stars of yours yet. Rename a star to adopt it.'
const YOUR_STARS_TITLE = 'Your stars'
export const ADOPT_EXPLAINER = 'Renaming a star adopts it: its story is kept here, and you can rename it again later'
const HOLDER_ENDINGS: ReadonlySet<EndKind> = new Set<EndKind>(['mergedInto', 'swallowed', 'torn'])
const ENDING_PHRASE: Record<EndKind, string> = {
  mergedInto: 'merged into',
  scattered: 'scattered after a collision',
  swallowed: 'swallowed by',
  torn: 'torn apart by',
  typeIa: 'ended in a Type Ia supernova',
  lost: 'lost from view',
}

export interface YourStarRow {
  key: number
  name: string
  state: string
  ended: boolean
  body: number | null
  story: readonly StoryEntry[]
}

export function yourStarRows(records: readonly NameRecord[], stateOf: (r: NameRecord) => string): YourStarRow[] {
  return records
    .filter((r) => r.adoptedAt !== undefined)
    .sort((a, b) => Number(a.ended !== undefined) - Number(b.ended !== undefined) || (b.adoptedAt ?? 0) - (a.adoptedAt ?? 0) || a.key - b.key)
    .map((r) => ({ key: r.key, name: displayName(r), state: stateOf(r), ended: r.ended !== undefined, body: r.body, story: r.story }))
}

function definiteHolder(by: string): string {
  return by.startsWith('Heart of ') ? `the ${by}` : by
}

export function endingLine(r: NameRecord): string {
  const ended = r.ended
  if (ended === undefined) {
    return ''
  }
  const holder = ended.by !== undefined && HOLDER_ENDINGS.has(ended.kind) ? ` ${definiteHolder(ended.by)}` : ''
  return `${ENDING_PHRASE[ended.kind]}${holder} · ${formatYearsShort(yearsOf(ended.time))}`
}

export function livingLine(kind: string, galaxy: string | undefined): string {
  const parts = [kind.toLowerCase(), galaxy === undefined || galaxy === '' ? '' : `in ${galaxy}`].filter((part) => part !== '')
  return parts.join(' · ')
}

function signatureOf(rows: readonly YourStarRow[], expanded: ReadonlySet<number>): string {
  return rows.map((r) => [r.key, r.name, r.state, r.ended, r.body, r.story.length, expanded.has(r.key)].join('|')).join('\n')
}

export class YourStars {
  readonly node: HTMLElement
  private readonly head: HTMLButtonElement
  private readonly count: HTMLSpanElement
  private readonly panel: HTMLDivElement
  private readonly list: HTMLOListElement
  private readonly empty: HTMLParagraphElement
  private readonly expanded = new Set<number>()
  private rows: YourStarRow[] = []
  private signature = ''
  private open: boolean

  constructor(
    private readonly onJump: (key: number) => void,
    private readonly onShowPlace: (key: number) => void,
    private readonly store?: KeyValueStorage,
  ) {
    this.open = store?.get(YOUR_STARS_KEY) !== 'closed'
    this.node = element('section', 'your-stars')
    this.head = element('button', 'ys-head')
    this.head.type = 'button'
    this.count = element('span', 'ys-count')
    this.head.append(element('span', 'ys-title', YOUR_STARS_TITLE), this.count)
    this.head.addEventListener('click', () => {
      this.setOpen(!this.open)
    })
    this.panel = element('div', 'ys-panel')
    this.list = element('ol', 'ys-list')
    this.empty = element('p', 'ys-empty', YOUR_STARS_EMPTY)
    const explainer = element('p', 'ys-explain', ADOPT_EXPLAINER)
    this.panel.append(explainer, this.list, this.empty)
    this.node.append(this.head, this.panel)
    this.paintOpen()
  }

  show(): void {
    this.setOpen(true)
  }

  reveal(): void {
    this.setOpen(true)
    this.node.scrollIntoView({ block: 'nearest' })
  }

  update(rows: readonly YourStarRow[]): void {
    this.rows = [...rows]
    this.render()
  }

  private setOpen(open: boolean): void {
    this.open = open
    this.store?.set(YOUR_STARS_KEY, open ? 'open' : 'closed')
    this.paintOpen()
  }

  private paintOpen(): void {
    this.head.setAttribute('aria-expanded', String(this.open))
    this.panel.hidden = !this.open
  }

  private render(): void {
    setText(this.count, `(${this.rows.length})`)
    this.empty.hidden = this.rows.length > 0
    const signature = signatureOf(this.rows, this.expanded)
    if (signature === this.signature) {
      return
    }
    this.signature = signature
    this.list.replaceChildren(...this.rows.map((row) => this.rowNode(row)))
  }

  private rowNode(row: YourStarRow): HTMLLIElement {
    const item = element('li', 'ys-row')
    item.dataset.ended = String(row.ended)
    const main = element('button', 'ys-main')
    main.type = 'button'
    main.append(element('span', 'ys-name', row.name), element('span', 'ys-state', row.state))
    item.append(main)
    if (!row.ended) {
      main.addEventListener('click', () => {
        this.onJump(row.key)
      })
      return item
    }
    const open = this.expanded.has(row.key)
    main.setAttribute('aria-expanded', String(open))
    main.addEventListener('click', () => {
      if (this.expanded.has(row.key)) {
        this.expanded.delete(row.key)
      } else {
        this.expanded.add(row.key)
      }
      this.signature = ''
      this.render()
    })
    if (open) {
      item.append(this.storyNode(row))
    }
    return item
  }

  private storyNode(row: YourStarRow): HTMLDivElement {
    const box = element('div', 'ys-story')
    const list = element('ol', 'ys-story-list')
    for (const entry of row.story) {
      const line = element('li')
      line.append(element('span', 'ys-time', formatYears(yearsOf(entry.time))), element('span', 'ys-text', entry.text))
      list.append(line)
    }
    const show = element('button', 'btn-text ys-show', 'Show where')
    show.type = 'button'
    show.addEventListener('click', () => {
      this.onShowPlace(row.key)
    })
    box.append(list, show)
    return box
  }
}
