import { CardLadder, type LadderStepView } from './cardLadder'
import { artBox, artCanvas, SPRITE_ART } from './artUnit'
import { EMBLEM_LARGE, EMBLEM_SMALL, iconUrl } from './civIcons'
import { CivPortrait } from './civPortrait'
import { drawSparkline } from './sparkline'
import { element, setText } from './dom'
import type { FaceLook } from './faces/kit'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The Civilisation tab (LB-124 card): a portrait of its people, the emblem and name in the civ's map hue, its stage as the rail's picture, its state now as the rail's badge, the stage ladder, what it holds with a growth line, gauges for its cohesion, prosperity and how built-up its home is, a few plain lines, its turning points newest first, the civs it has met (each a jump), and an open question. Each block is rewritten only when its own signature changes. */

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
  badge: { icon: string; text: string; tone: string; tip: string } | null
  ladder: CivStep[]
  holds: { icon: string; text: string; tip: string }[]
  history: { values: readonly number[]; peak: number; rev: number } | null
  meters: CivMeter[]
  lines: string[]
  turns: CivTurnRow[]
  relations: CivRelation[]
  ask: { key: string; icon: string; text: string } | null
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
  pickAsk(key: string): void
  watch?(civ: number): void
}

export const CIV_SPARK_W = 48
export const CIV_SPARK_H = 9
const CELLS = 10
export const CELL_W = 4
export const CELL_H = 4

function sprite(cls = 'civ-icon'): HTMLSpanElement {
  const node = element('span', cls)
  artBox(node, SPRITE_ART)
  return node
}

function pic(tips: TipLayer, cls = 'civ-icon card-civ-pic'): HTMLSpanElement {
  const node = sprite(cls)
  node.tabIndex = 0
  node.setAttribute('role', 'img')
  attachElementTip(tips, node)
  return node
}

function setPic(tips: TipLayer, node: HTMLElement, url: string, tip: string): void {
  node.style.backgroundImage = url === '' ? '' : `url(${url})`
  if (node.dataset.tip !== tip) {
    node.dataset.tip = tip
    node.setAttribute('aria-label', tip)
    refreshElementTip(tips, node)
  }
}

export class CivTab {
  readonly root: HTMLDivElement
  private readonly portrait = new CivPortrait()
  private readonly emblem: HTMLSpanElement
  private readonly name: HTMLElement
  private readonly stageIcon: HTMLSpanElement
  private readonly stageText: HTMLSpanElement
  private readonly badge: HTMLSpanElement
  private readonly badgeIcon: HTMLSpanElement
  private readonly badgeText: HTMLSpanElement
  private readonly motto: HTMLDivElement
  private readonly ladder: CardLadder
  private readonly holds: HTMLDivElement
  private readonly spark: HTMLCanvasElement
  private readonly meters: HTMLDivElement
  private readonly lines: HTMLDivElement
  private readonly turns: HTMLDivElement
  private readonly relations: HTMLDivElement
  private readonly ask: HTMLButtonElement
  private readonly watch: HTMLButtonElement
  private civ = -1
  private askKey = ''
  private sigs: Record<string, string> = {}

  constructor(
    private readonly tips: TipLayer,
    private readonly h: CivTabHandlers,
  ) {
    this.root = element('div', 'card-civ')
    const head = element('div', 'card-civ-head')
    this.emblem = element('span', 'civ-emblem card-civ-emblem')
    artBox(this.emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    const words = element('div', 'card-civ-words')
    this.name = element('b', 'card-civ-name')
    const meta = element('span', 'card-civ-stage')
    this.stageIcon = pic(tips)
    this.stageText = element('span')
    meta.append(this.stageIcon, this.stageText)
    this.badge = element('span', 'civ-badge')
    this.badgeIcon = sprite()
    this.badgeText = element('span')
    this.badge.append(this.badgeIcon, this.badgeText)
    this.badge.tabIndex = 0
    attachElementTip(tips, this.badge)
    this.watch = element('button', 'btn card-civ-watch')
    this.watch.type = 'button'
    this.watch.hidden = h.watch === undefined
    const eye = sprite()
    eye.style.backgroundImage = `url(${iconUrl('watch')})`
    this.watch.append(eye, element('span', 'card-civ-watch-text', 'Watch'))
    attachElementTip(tips, this.watch)
    this.watch.addEventListener('click', () => {
      if (this.civ >= 0) {
        h.watch?.(this.civ)
      }
    })
    const signs = element('div', 'card-civ-signs')
    signs.append(this.emblem, this.badge)
    words.append(signs, this.name, meta, this.watch)
    head.append(this.portrait.root, words)
    this.motto = element('div', 'card-civ-motto')
    this.motto.hidden = true
    this.ladder = new CardLadder(tips, 'card-civ-ladder', 'Stages')
    this.holds = element('div', 'card-civ-holds')
    this.spark = element('canvas', 'card-civ-spark')
    artCanvas(this.spark, CIV_SPARK_W, CIV_SPARK_H)
    this.spark.setAttribute('role', 'img')
    this.spark.setAttribute('aria-label', 'Stars held over time')
    this.spark.dataset.tip = 'Stars they held over time; the white dot is now'
    attachElementTip(tips, this.spark)
    this.meters = element('div', 'card-civ-meters')
    this.lines = element('div', 'card-civ-lines')
    this.turns = element('div', 'card-civ-turns')
    this.relations = element('div', 'card-civ-rel')
    this.ask = element('button', 'btn-text card-civ-ask')
    this.ask.type = 'button'
    this.ask.hidden = true
    this.ask.addEventListener('click', () => {
      if (this.askKey !== '') {
        h.pickAsk(this.askKey)
      }
    })
    this.root.append(head, this.motto, this.ask, this.ladder.root, this.holds, this.meters, this.lines, this.turns, this.relations)
  }

  show(v: CivTabView): void {
    this.root.style.setProperty('--civ-hue', v.hue)
    this.root.classList.toggle('is-ended', v.ended)
    this.civ = v.civ
    this.portrait.show(v.civ, v.name, v.face ?? null, undefined, v.paused)
    this.showWatch(v)
    if (this.changed('head', `${v.civ}|${v.name}|${v.crest}|${v.stage.icon}|${v.stage.text}|${v.stage.tip}`)) {
      this.emblem.style.backgroundImage = v.crest === '' ? '' : `url(${v.crest})`
      setText(this.name, v.name)
      setPic(this.tips, this.stageIcon, v.stage.icon, v.stage.tip)
      setText(this.stageText, v.stage.text)
    }
    const motto = v.motto ?? ''
    if (this.changed('motto', motto)) {
      this.motto.hidden = motto === ''
      setText(this.motto, motto)
    }
    this.showBadge(v.badge)
    this.showAsk(v.ask)
    this.showLadder(v.ladder)
    this.showHolds(v)
    this.showMeters(v.meters)
    if (this.changed('lines', v.lines.join('\n'))) {
      this.lines.replaceChildren(...v.lines.map((line) => element('div', 'line', line)))
    }
    this.showTurns(v.turns)
    this.showRelations(v.relations)
  }

  private showWatch(v: CivTabView): void {
    if (!this.changed('watch', `${v.ended ? 1 : 0}|${v.watching === true ? 1 : 0}`)) {
      return
    }
    this.watch.hidden = this.h.watch === undefined || v.ended
    const on = v.watching === true
    this.watch.setAttribute('aria-pressed', String(on))
    setText(this.watch.lastElementChild as HTMLElement, on ? 'Watching · stop' : 'Watch them')
    const tip = on ? 'Stop watching (W)' : 'Watch them: follow them at their pace (W)'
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

  private showBadge(badge: CivTabView['badge']): void {
    if (!this.changed('badge', badge === null ? '' : `${badge.icon}|${badge.text}|${badge.tone}|${badge.tip}`)) {
      return
    }
    this.badge.hidden = badge === null
    if (badge !== null) {
      this.badge.className = `civ-badge is-${badge.tone}`
      this.badgeIcon.style.backgroundImage = badge.icon === '' ? '' : `url(${badge.icon})`
      setText(this.badgeText, badge.text)
      this.badge.dataset.tip = badge.tip
      refreshElementTip(this.tips, this.badge)
    }
  }

  private showAsk(ask: CivTabView['ask']): void {
    if (!this.changed('ask', ask === null ? '' : `${ask.key}|${ask.text}`)) {
      return
    }
    this.askKey = ask?.key ?? ''
    this.ask.hidden = ask === null
    if (ask !== null) {
      const icon = sprite()
      icon.style.backgroundImage = `url(${ask.icon})`
      this.ask.replaceChildren(icon, element('span', '', ask.text))
    }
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
          const icon = sprite()
          icon.style.backgroundImage = `url(${x.icon})`
          chip.append(icon, element('span', '', x.text))
          return chip
        }),
        this.spark,
      )
    }
    this.spark.hidden = v.history === null || v.history.values.length < 2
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
        row.dataset.tip = m.tip
        row.setAttribute('aria-label', m.tip)
        attachElementTip(this.tips, row)
        const icon = sprite()
        icon.style.backgroundImage = `url(${m.icon})`
        const bar = element('span', 'card-civ-bar')
        const lit = Math.round(Math.min(1, Math.max(0, m.value)) * CELLS)
        for (let k = 0; k < CELLS; k++) {
          const cell = element('i', k < lit ? 'is-on' : '')
          artBox(cell, CELL_W, CELL_H)
          bar.append(cell)
        }
        const ends = element('span', 'card-civ-ends')
        ends.append(element('span', '', m.lo), element('span', '', m.hi))
        row.append(icon, element('span', 'card-civ-meter-label', m.label), bar, ends)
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
        const icon = sprite()
        icon.style.backgroundImage = `url(${t.icon})`
        row.append(icon, element('span', 'card-civ-turn-text', t.text), element('span', 'card-civ-when', t.when))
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
