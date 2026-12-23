import { CivBadge, type CivBadgeView } from './civBadge'
import { CardLadder, type LadderStepView } from './cardLadder'
import { artBox, artCanvas } from './artUnit'
import { cardSprite } from './cardSprite'
import { CARD_TEXT, meterTip } from './cardText'
import { EMBLEM_LARGE, EMBLEM_SMALL, iconUrl } from './civIcons'
import { CivPortrait } from './civPortrait'
import { drawSparkline, flatLine } from './sparkline'
import { element, setText } from './dom'
import { HeadFit } from './headFit'
import { NeighbourShields } from './neighbourShields'
import type { FaceLook } from './faces/kit'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The people's side of the card (LB-124 card, LB-135) in the parts the low card lays out: `face`, a portrait of its people; `head`, the crest and name in the civ's map hue, its state now (or its stage) as a badge, and the Watch key; `root`, the stage ladder over what it holds with a growth line, beside gauges for its cohesion, prosperity and how built-up its home is (for an ended people, its last lines beside its two dates); `neighbours`, the shields of the civs it has met; and `more`, for the panel: its turning points newest first, a few plain lines and the civs met by name. Each block is rewritten only when its own signature changes. */

export type CivStep = LadderStepView

export interface CivMeter {
  icon: string
  label: string
  value: number
  lo: string
  hi: string
  tip: string
}

export interface CivTurnRow {
  icon: string
  when: string
  text: string
}

export interface CivRelation {
  civ: number
  name: string
  hue: string
  emblem: string
  /* The same emblem drawn larger. */
  crest: string
  word: string
}

export interface CivTabView {
  civ: number
  name: string
  hue: string
  emblem: string
  /* The same emblem drawn larger for the tab's head (LB-127). */
  crest: string
  ended: boolean
  stage: { icon: string; text: string; tip: string }
  badge: CivBadgeView | null
  ladder: CivStep[]
  holds: { icon: string; text: string; tip: string }[]
  history: { values: readonly number[]; peak: number; rev: number } | null
  meters: CivMeter[]
  lines: string[]
  turns: CivTurnRow[]
  relations: CivRelation[]
  /* This civ is the one watched now (LB-124 watch). */
  watching?: boolean
  /* The calm line under the head of a people that is a nod (nodText.ts); absent or empty for the others. */
  motto?: string
  /* What its people look like; null or absent until the page knows for good (civFaces.ts). */
  face?: FaceLook | null
  /* The game clock stands, so the portrait holds still. */
  paused?: boolean
}

export interface CivTabHandlers {
  pickCiv(civ: number): void
  watch?(civ: number): void
}

export const CIV_SPARK_W = 48
export const CIV_SPARK_H = 9
const CELLS = 10
export const CELL_W = 4
export const CELL_H = 4

export class CivTab {
  readonly root: HTMLDivElement
  readonly head: HTMLDivElement
  readonly more: HTMLDivElement
  private readonly shields: NeighbourShields
  private readonly portrait = new CivPortrait()
  private readonly emblem: HTMLSpanElement
  private readonly name: HTMLElement
  private readonly badge: CivBadge
  private readonly motto: HTMLDivElement
  private readonly ladder: CardLadder
  private readonly holds: HTMLDivElement
  private readonly spark: HTMLCanvasElement
  private readonly meters: HTMLDivElement
  private readonly lines: HTMLDivElement
  private readonly moreLines: HTMLDivElement
  private readonly turns: HTMLDivElement
  private readonly relations: HTMLDivElement
  private readonly watch: HTMLButtonElement
  private readonly fit: HeadFit
  private civ = -1
  private sigs: Record<string, string> = {}

  constructor(
    private readonly tips: TipLayer,
    private readonly h: CivTabHandlers,
  ) {
    this.root = element('div', 'card-civ')
    this.head = element('div', 'card-civ-head')
    this.emblem = element('span', 'civ-emblem card-civ-emblem')
    artBox(this.emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.name = element('b', 'card-civ-name')
    this.badge = new CivBadge(tips)
    this.watch = element('button', 'btn-text card-civ-watch')
    this.watch.type = 'button'
    this.watch.hidden = h.watch === undefined
    this.watch.append(cardSprite(iconUrl('watch')), element('span', 'card-civ-watch-text'))
    attachElementTip(tips, this.watch)
    this.watch.addEventListener('click', () => {
      if (this.civ >= 0) {
        h.watch?.(this.civ)
      }
    })
    this.motto = element('div', 'line card-civ-motto')
    this.motto.hidden = true
    this.ladder = new CardLadder(tips, 'card-civ-ladder', CARD_TEXT.stages)
    this.holds = element('div', 'card-civ-holds')
    this.spark = element('canvas', 'card-civ-spark')
    artCanvas(this.spark, CIV_SPARK_W, CIV_SPARK_H)
    this.spark.setAttribute('role', 'img')
    this.spark.setAttribute('aria-label', CARD_TEXT.sparkLabel)
    this.spark.dataset.tip = CARD_TEXT.sparkTip
    attachElementTip(tips, this.spark)
    this.meters = element('div', 'card-civ-meters')
    this.lines = element('div', 'card-civ-lines')
    this.turns = element('div', 'card-civ-turns')
    this.relations = element('div', 'card-civ-met')
    this.shields = new NeighbourShields(tips, (civ) => h.pickCiv(civ))
    this.head.append(this.emblem, this.name, this.badge.root, this.watch)
    this.fit = new HeadFit(this.head)
    const life = element('div', 'card-civ-life')
    life.append(this.ladder.root, this.holds, this.lines)
    this.root.append(life, this.meters)
    this.more = element('div', 'card-more-civ')
    this.moreLines = element('div', 'card-civ-lines')
    this.moreLines.append(this.motto)
    this.more.append(this.turns, this.moreLines, this.relations)
  }

  get face(): HTMLElement {
    return this.portrait.root
  }

  get neighbours(): HTMLElement {
    return this.shields.root
  }

  /* The portrait alone: a home world's close-up shows its people while the card is on the world's side. */
  showFace(v: CivTabView): void {
    this.portrait.root.style.setProperty('--civ-hue', v.hue)
    this.portrait.root.classList.toggle('is-ended', v.ended)
    this.portrait.show(v.civ, v.name, v.face ?? null, undefined, v.paused)
  }

  show(v: CivTabView): void {
    this.showFace(v)
    for (const part of [this.root, this.head, this.more]) {
      part.style.setProperty('--civ-hue', v.hue)
      part.classList.toggle('is-ended', v.ended)
    }
    this.civ = v.civ
    this.showWatch(v)
    if (this.changed('head', `${v.civ}|${v.name}|${v.crest}`)) {
      this.emblem.style.backgroundImage = v.crest === '' ? '' : `url(${v.crest})`
      setText(this.name, v.name)
    }
    const motto = v.motto ?? ''
    if (this.changed('motto', motto)) {
      this.motto.hidden = motto === ''
      setText(this.motto, motto)
    }
    this.badge.show(v.badge ?? { ...v.stage, tone: 'calm' })
    this.fit.sync(`${v.name}|${(v.badge ?? v.stage).text}|${v.ended}|${v.watching}`)
    this.showLadder(v.ladder)
    this.showHolds(v)
    this.showMeters(v.meters)
    if (this.changed('lines', `${v.ended}${v.lines.join('\n')}`)) {
      const rows = v.lines.map((line) => element('div', 'line', line))
      this.lines.replaceChildren(...(v.ended ? rows : []))
      this.lines.hidden = !v.ended
      this.moreLines.replaceChildren(this.motto, ...(v.ended ? [] : rows))
    }
    this.showTurns(v.turns)
    this.placeTurns(v.ended)
    this.showRelations(v.relations)
    this.shields.show(v.relations)
  }

  /* An ended people's two dates stand on the card, in the gauges' place, and its growth line at the end of the row of pictures, where a living one has its neighbours; a living one's turns are in the panel. */
  private placeTurns(ended: boolean): void {
    const home = ended ? this.root : this.more
    if (this.turns.parentElement !== home) {
      home.append(this.turns)
    }
    const line = ended ? this.shields.root.parentElement : this.holds
    if (line !== null && this.spark.parentElement !== line) {
      line.append(this.spark)
    }
  }

  private showWatch(v: CivTabView): void {
    if (!this.changed('watch', `${v.ended ? 1 : 0}|${v.watching === true ? 1 : 0}`)) {
      return
    }
    this.watch.hidden = this.h.watch === undefined || v.ended || v.watching === true
    const on = v.watching === true
    this.watch.setAttribute('aria-pressed', String(on))
    setText(this.watch.lastElementChild as HTMLElement, on ? CARD_TEXT.watching : CARD_TEXT.watch)
    const tip = on ? CARD_TEXT.watchingTip : CARD_TEXT.watchTip
    this.watch.dataset.tip = tip
    this.watch.setAttribute('aria-label', tip)
    refreshElementTip(this.tips, this.watch)
  }

  private changed(part: string, sig: string): boolean {
    if (this.sigs[part] === sig) {
      return false
    }
    this.sigs[part] = sig
    return true
  }

  private showLadder(steps: readonly CivStep[]): void {
    this.ladder.root.hidden = steps.length === 0
    this.ladder.show(steps)
  }

  private showHolds(v: CivTabView): void {
    if (this.changed('holds', v.holds.map((x) => `${x.icon}${x.text}${x.tip}`).join('|'))) {
      this.holds.replaceChildren(
        ...v.holds.map((x) => {
          const chip = element('span', 'card-civ-hold')
          chip.tabIndex = 0
          chip.dataset.tip = x.tip
          chip.setAttribute('aria-label', x.tip)
          attachElementTip(this.tips, chip)
          chip.append(cardSprite(x.icon), element('span', '', x.text))
          return chip
        }),
        this.spark,
      )
    }
    this.spark.hidden = v.history === null || flatLine(v.history.values, v.history.peak, CIV_SPARK_H)
    if (v.history !== null && this.changed('spark', `${v.history.rev}|${v.hue}|${v.history.values.length}`)) {
      drawSparkline(this.spark, v.history.values, v.hue, v.history.peak)
    }
  }

  private showMeters(meters: readonly CivMeter[]): void {
    if (!this.changed('meters', meters.map((m) => `${m.label}${Math.round(m.value * CELLS)}${m.tip}`).join('|'))) {
      return
    }
    this.meters.replaceChildren(
      ...meters.map((m) => {
        const row = element('div', 'card-civ-meter')
        row.tabIndex = 0
        row.dataset.tip = meterTip(m.tip, m.lo, m.hi)
        row.setAttribute('aria-label', row.dataset.tip)
        attachElementTip(this.tips, row)
        const bar = element('span', 'card-civ-bar')
        const lit = Math.round(Math.min(1, Math.max(0, m.value)) * CELLS)
        for (let k = 0; k < CELLS; k++) {
          const cell = element('i', k < lit ? 'is-on' : '')
          artBox(cell, CELL_W, CELL_H)
          bar.append(cell)
        }
        row.append(cardSprite(m.icon), element('span', 'card-civ-meter-label', m.label), bar)
        return row
      }),
    )
  }

  private showTurns(turns: readonly CivTurnRow[]): void {
    if (!this.changed('turns', turns.map((t) => `${t.icon}${t.when}${t.text}`).join('|'))) {
      return
    }
    this.turns.hidden = turns.length === 0
    this.turns.replaceChildren(
      ...turns.map((t) => {
        const row = element('div', 'card-civ-turn')
        row.append(cardSprite(t.icon), element('span', 'card-civ-turn-text', t.text), element('span', 'card-civ-when', t.when))
        return row
      }),
    )
  }

  private showRelations(relations: readonly CivRelation[]): void {
    if (!this.changed('rel', relations.map((r) => `${r.civ}${r.hue}${r.emblem}${r.word}`).join('|'))) {
      return
    }
    this.relations.hidden = relations.length === 0
    this.relations.replaceChildren(
      ...relations.map((r) => {
        const b = element('button', 'btn-text card-civ-other')
        b.type = 'button'
        b.style.setProperty('--civ-hue', r.hue)
        const em = element('span', 'civ-emblem')
        artBox(em, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
        em.style.backgroundImage = r.emblem === '' ? '' : `url(${r.emblem})`
        b.append(em, element('span', 'card-civ-other-name', r.name), element('span', 'card-civ-other-word', r.word))
        b.dataset.tip = `${r.word}: ${r.name}. Click to go there`
        attachElementTip(this.tips, b)
        b.addEventListener('click', () => this.h.pickCiv(r.civ))
        return b
      }),
    )
  }
}
