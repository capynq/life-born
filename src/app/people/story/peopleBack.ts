import { PeopleStory } from '../../../ui/people/peopleStory'
import type { TipLayer } from '../../../ui/tooltip'
import { taleOf, type StoryDeps, type StoryLead } from './peopleStoryView'
import type { WorldStory } from './worldStory'

export interface PeopleBackDeps extends StoryDeps {
  ui: HTMLElement
  tips: TipLayer
  /* Their home world's story, when the page watches home worlds. */
  world: WorldStory | null
  year(): number
  /* A moment among the stars was pressed. */
  fly(civ: number, at: { sys: number } | { civ: number }): void
  opened(open: boolean): void
  now(): number
}

const REFRESH_MS = 1000

/* The look-back of the people on the card (LB-147): the window of all their moments, and the pictures of their world it opens. */
export class PeopleBack {
  private readonly story: PeopleStory
  private leads: ReadonlyMap<string, StoryLead> = new Map()
  private civ = -1
  private at = Number.NEGATIVE_INFINITY

  constructor(private readonly d: PeopleBackDeps) {
    this.story = new PeopleStory(d.ui, d.tips, {
      age: (key, anchor) => d.world?.openStage(Number(key), anchor),
      earlier: (key, anchor) => this.openEarlier(Number(key), anchor),
      moment: (key, anchor) => this.openMoment(key, anchor),
      turned: (open) => d.opened(open),
    })
  }

  get isOpen(): boolean {
    return this.story.isOpen
  }

  toggle(civ: number, anchor: HTMLElement): void {
    if (this.story.isOpen) {
      this.close()
      return
    }
    this.civ = civ
    this.at = this.d.now()
    this.story.open(this.read(), anchor)
  }

  /* The page's word that the picture of a past world opened or closed. */
  looking(on: boolean): void {
    this.story.aside(on)
  }

  /* Each tick with the people on the card; their home world is read even while the window is shut, so its pictures are there when it opens. */
  tick(civ: number): void {
    const { d } = this
    const at = d.now()
    if (civ !== this.civ || at - this.at >= REFRESH_MS) {
      this.civ = civ
      this.at = at
      if (this.story.isOpen) {
        this.story.show(this.read())
      } else {
        d.world?.read(civ)
      }
    }
    d.world?.tick()
  }

  close(): void {
    this.d.world?.shut()
    this.story.aside(false)
    this.story.close()
  }

  private read(): ReturnType<typeof taleOf>['view'] {
    const tale = taleOf(this.d, this.civ, this.d.world?.read(this.civ) ?? null, this.d.year())
    this.leads = tale.leads
    return tale.view
  }

  private openEarlier(rec: number, anchor: HTMLElement): void {
    const peak = this.d.world?.read(this.civ)?.earlier.find((one) => one.rec === rec)?.peak
    if (peak !== null && peak !== undefined) {
      this.d.world?.openEarlier(peak.rec, peak.index, anchor)
    }
  }

  private openMoment(key: string, anchor: HTMLElement): void {
    const lead = this.leads.get(key)
    if (lead === undefined) {
      return
    }
    if ('world' in lead) {
      this.d.world?.openYear(lead.world, anchor)
    } else if (lead.at !== null) {
      this.d.fly(this.civ, lead.at)
    }
  }
}
