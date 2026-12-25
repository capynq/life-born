import { artBox } from '../artUnit'
import { cardSprite } from '../cardSprite'
import { EMBLEM_SMALL } from '../civIcons'
import { element, iconButton } from '../dom'
import { guideButton } from '../guideButton'
import type { PeopleStoryView, StoryAge, StoryEarlier, StoryMoment } from './peopleStory.types'
import { StoryRow, type StoryPicture } from './storyRow'
import { STORY_TEXT } from './storyText'
import { attachElementTip, type TipLayer } from '../tooltip'

export interface PeopleStoryHandlers {
  age(key: string, anchor: HTMLElement): void
  earlier(key: string, anchor: HTMLElement): void
  moment(key: string, anchor: HTMLElement): void
  turned(open: boolean): void
}

/* The look-back of a people (LB-147), opened by the hourglass of its card: who lived on its world before it, its ages, and the moments of its life as pictures in order, each with how long ago; a click shows the world as it was then, or flies to the star it happened at. It stands above the card in #ui and stays until it is closed. */
export class PeopleStory {
  readonly root: HTMLElement
  private readonly name = element('span', 'story-name')
  private readonly earlier: StoryRow<StoryEarlier>
  private readonly ages: StoryRow<StoryAge>
  private readonly moments: StoryRow<StoryMoment>
  private readonly none = element('p', 'story-none', STORY_TEXT.none)
  private from: HTMLElement | null = null

  constructor(
    private readonly parent: HTMLElement,
    private readonly tips: TipLayer,
    private readonly h: PeopleStoryHandlers,
  ) {
    this.root = element('section', 'panel people-story')
    this.root.id = 'people-story'
    this.root.tabIndex = -1
    this.root.setAttribute('aria-label', STORY_TEXT.region)
    const close = iconButton('close', STORY_TEXT.close)
    close.dataset.tip = STORY_TEXT.close
    attachElementTip(tips, close)
    close.addEventListener('click', () => this.close())
    const head = element('div', 'story-head')
    head.append(element('b', 'story-title', STORY_TEXT.title), this.name, close, guideButton('past', true))
    const home = this.root
    this.earlier = new StoryRow(this.group('story-earlier', STORY_TEXT.earlier), { tips, home, lookOf: ({ leads, emblem }) => [leads, emblem], make: (one) => this.earlierKey(one) })
    this.ages = new StoryRow(this.group('story-ages', STORY_TEXT.ages), { tips, home, lookOf: ({ state, look, icon }) => [state, look, icon], make: (one) => this.ageKey(one) })
    this.moments = new StoryRow(this.group('story-moments', STORY_TEXT.moments), { tips, home, lookOf: ({ leads, icon, pair, count }) => [leads, icon, pair, count !== undefined], make: (one) => this.momentKey(one) })
    const line = element('div', 'story-line')
    line.append(this.earlier.root, this.ages.root)
    this.root.append(head, line, this.moments.root, this.none)
  }

  get isOpen(): boolean {
    return this.root.isConnected
  }

  open(view: PeopleStoryView, from: HTMLElement): void {
    this.from = from
    this.show(view)
    this.parent.append(this.root)
    this.toNewest()
    this.root.focus({ preventScroll: true })
    this.h.turned(true)
  }

  show(view: PeopleStoryView): void {
    this.name.textContent = view.name
    this.earlier.show(view.earlier)
    this.ages.show(view.ages)
    const { scrollTop, clientHeight, scrollHeight } = this.moments.root
    const atEnd = scrollTop + clientHeight >= scrollHeight - 2
    if (this.moments.show(view.moments) && atEnd) {
      this.toNewest()
    }
    this.none.hidden = view.moments.length > 0
  }

  /* A window over a past world stands in its place meanwhile. */
  aside(on: boolean): void {
    this.root.classList.toggle('is-aside', on)
  }

  close(): void {
    if (!this.isOpen) {
      return
    }
    const held = this.root.contains(document.activeElement)
    this.root.remove()
    this.tips.clear()
    this.h.turned(false)
    if (held && this.from?.isConnected === true) {
      this.from.focus({ preventScroll: true })
    }
    this.from = null
  }

  private toNewest(): void {
    this.moments.root.scrollTop = this.moments.root.scrollHeight
  }

  private group(cls: string, label: string): HTMLElement {
    const node = element('div', cls)
    node.setAttribute('role', 'group')
    node.setAttribute('aria-label', label)
    return node
  }

  private key(cls: string, leads: boolean, act: (anchor: HTMLElement) => void): HTMLElement {
    const node = element(leads ? 'button' : 'span', `${cls}${leads ? ' is-key' : ''}`)
    if (node instanceof HTMLButtonElement) {
      node.type = 'button'
      node.addEventListener('click', () => act(node))
    } else {
      node.setAttribute('role', 'img')
    }
    return node
  }

  private earlierKey(one: StoryEarlier): StoryPicture<StoryEarlier> {
    const node = this.key('story-before', one.leads, (at) => this.h.earlier(one.key, at))
    const emblem = element('span', 'civ-emblem')
    artBox(emblem, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    emblem.style.backgroundImage = one.emblem === '' ? '' : `url(${one.emblem})`
    node.append(emblem)
    return { node }
  }

  private ageKey(one: StoryAge): StoryPicture<StoryAge> {
    const node = this.key(`story-age is-${one.state}`, one.look, (at) => this.h.age(one.key, at))
    node.append(cardSprite(one.icon))
    return { node }
  }

  private momentKey(one: StoryMoment): StoryPicture<StoryMoment> {
    const node = this.key('story-moment', one.leads, (at) => this.h.moment(one.key, at))
    if (one.pair === undefined) {
      node.append(cardSprite(one.icon))
    } else {
      const war = element('span', 'story-war')
      war.style.setProperty('--side-a', one.pair[0])
      war.style.setProperty('--side-b', one.pair[1])
      node.append(war)
    }
    const count = element('span', 'story-count')
    const when = element('span', 'story-when')
    node.append(...(one.count === undefined ? [] : [count]), when)
    return {
      node,
      say: (now) => {
        count.textContent = String(now.count ?? '')
        when.textContent = now.when
      },
    }
  }
}
