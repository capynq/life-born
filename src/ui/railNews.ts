import { artBox } from './artUnit'
import { EMBLEM_LARGE } from './civIcons'
import { element } from './dom'
import { NEWS_TIP } from './railText'
import type { RailNewsView } from './railTypes'
import { attachElementTip, type TipLayer } from './tooltip'

/* The newest big moment of any people (LB-124), told beside the rail's head (LB-135): it slides out, stays a few seconds, and a click goes there. */
export class RailNews {
  readonly root: HTMLDivElement
  private readonly go: HTMLButtonElement
  private readonly emblem: HTMLSpanElement
  private readonly title: HTMLElement
  private readonly text: HTMLDivElement
  private key = ''
  private look = ''
  private civ = -1

  constructor(pick: (civ: number) => void) {
    this.root = element('div', 'civ-news')
    this.root.hidden = true
    this.root.setAttribute('role', 'status')
    this.emblem = element('span', 'civ-emblem')
    artBox(this.emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.title = element('b', 'civ-news-title')
    this.text = element('div', 'civ-news-text')
    const words = element('div')
    words.append(this.title, this.text)
    this.go = element('button', 'civ-news-go')
    this.go.type = 'button'
    this.go.dataset.tip = NEWS_TIP
    this.go.addEventListener('click', () => pick(this.civ))
    this.go.append(this.emblem, words)
    this.root.append(this.go)
  }

  setTips(tips: TipLayer): void {
    attachElementTip(tips, this.go)
  }

  render(news: RailNewsView | null): void {
    const key = news?.key ?? ''
    const look = news === null ? '' : `${news.hue}|${news.emblem}`
    const fresh = key !== this.key
    if (news !== null && (fresh || look !== this.look)) {
      this.look = look
      this.root.style.setProperty('--civ-hue', news.hue)
      this.emblem.style.backgroundImage = news.emblem === '' ? '' : `url(${news.emblem})`
    }
    if (!fresh) {
      return
    }
    this.key = key
    this.root.hidden = news === null
    if (news === null) {
      return
    }
    this.civ = news.civ
    this.title.textContent = news.title
    this.text.textContent = news.text
    this.root.classList.remove('is-in')
    void this.root.offsetWidth
    this.root.classList.add('is-in')
  }
}
