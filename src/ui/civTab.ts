import { CardLadder, type LadderStepView } from './cardLadder'
import { artBox, artCanvas } from './artUnit'
import { cardSprite } from './cardSprite'
import { CARD_TEXT, meterTip } from './cardText'
import { EMBLEM_SMALL } from './civIcons'
import { drawSparkline, flatLine } from './sparkline'
import { element, setText } from './dom'
import type { FaceLook } from './faces/kit'
import { attachElementTip, type TipLayer } from './tooltip'

/* What a people holds, in the panel behind "more" on its card (LB-147): the stage ladder over its holdings with a growth line and a few plain lines; gauges for its cohesion, prosperity and how built-up its home is; its turning points newest first; and the civs it has met by name. Each block is rewritten only when its own signature changes. */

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
  /* Its shield, drawn large. */
  crest: string
  ended: boolean
  ladder: CivStep[]
  holds: { icon: string; text: string; tip: string }[]
  history: { values: readonly number[]; peak: number; rev: number } | null
  meters: CivMeter[]
  lines: string[]
  turns: CivTurnRow[]
  relations: CivRelation[]
  /* The calm line under the head of a people that is a nod (nodText.ts); absent or empty for the others. */
  motto?: string
  /* What its people look like; null or absent until the page knows for good (civFaces.ts). */
  face?: FaceLook | null
  /* The game clock stands, so the portrait holds still. */
  paused?: boolean
}

export interface CivTabHandlers {
  pickCiv(civ: number): void
}

export const CIV_SPARK_W = 48
export const CIV_SPARK_H = 9
const CELLS = 10
export const CELL_W = 4
export const CELL_H = 4

export class CivTab {
  readonly root: HTMLDivElement
  private readonly motto: HTMLDivElement
  private readonly ladder: CardLadder
  private readonly holds: HTMLDivElement
  private readonly spark: HTMLCanvasElement
  private readonly meters: HTMLDivElement
  private readonly lines: HTMLDivElement
  private readonly turns: HTMLDivElement
  /* The row under the blocks: the peoples they met, then what its owner adds. */
  readonly foot = element('div', 'card-civ-foot')
  private readonly relations: HTMLDivElement
  private sigs: Record<string, string> = {}

  constructor(
    private readonly tips: TipLayer,
    private readonly h: CivTabHandlers,
  ) {
    this.root = element('div', 'card-more-civ')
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
    const life = element('div', 'card-civ-life')
    life.append(this.ladder.root, this.holds, this.lines)
    this.foot.append(this.relations)
    this.root.append(life, this.meters, this.turns, this.foot)
  }

  show(v: CivTabView): void {
    this.root.style.setProperty('--civ-hue', v.hue)
    this.root.classList.toggle('is-ended', v.ended)
    const motto = v.motto ?? ''
    if (this.changed('motto', motto)) {
      this.motto.hidden = motto === ''
      setText(this.motto, motto)
    }
    this.showLadder(v.ladder)
    this.showHolds(v)
    this.showMeters(v.meters)
    if (this.changed('lines', v.lines.join('\n'))) {
      this.lines.replaceChildren(this.motto, ...v.lines.map((line) => element('div', 'line', line)))
    }
    this.showTurns(v.turns)
    this.showRelations(v.relations)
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
