import { colonyMark, type ColonyLook } from '../render/colonies/colonyRule'
import type { PlanetLook } from '../surface/look'
import type { PlanetClass, PlanetSpec } from '../systems/types'
import { SMALL_ART } from './artUnit'
import { iconButton, element } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'
import { PlanetPortrait, type Vec2 } from './portrait'
import { StarPortrait, type StarLook } from './starPortrait'

export type RowArt =
  | { kind: 'star'; look: StarLook }
  | { kind: 'planet'; planet: PlanetSpec; cls: PlanetClass; starSeed: number; planetIndex: number; tempK: number; look?: PlanetLook; colony?: ColonyLook | null }

export interface SavedRowData {
  key: string
  name: string
  state: string
  gone?: boolean
  art: RowArt
  open(): void
  unsave?: () => void
}

const ART_HEAT_BUCKET_K = 25

/* What repaints a row's picture: a planet's class, its heat in coarse steps and its colony, so a world that scorches under an ageing star is drawn anew. */
export function artMark(art: RowArt): string {
  return art.kind === 'planet' ? `${art.cls}${Math.round(art.tempK / ART_HEAT_BUCKET_K)}${colonyMark(art.colony ?? null)}` : ''
}

const LIGHT: Vec2 = { x: -1, y: 0 }
export const SAVED_EMPTY = 'Save a body from its card, or press B, to keep it here'

interface Art {
  star: StarPortrait
  planet: PlanetPortrait
}

export class SavedList {
  readonly node: HTMLDivElement
  private readonly list: HTMLOListElement
  private readonly empty: HTMLParagraphElement
  private readonly arts = new Map<string, Art>()
  private signature = ''
  /* The pictures still being made. */
  private unmade: (() => boolean)[] = []

  constructor(private readonly tips: TipLayer) {
    this.node = element('div', 'saved-list')
    this.list = element('ol', 'saved-rows')
    this.empty = element('p', 'codex-empty', SAVED_EMPTY)
    this.node.append(this.list, this.empty)
  }

  render(rows: readonly SavedRowData[]): void {
    this.empty.hidden = rows.length > 0
    const signature = rows.map((r) => `${r.key}|${r.name}|${r.state}|${r.gone === true ? 1 : 0}|${r.unsave === undefined ? 0 : 1}|${artMark(r.art)}`).join(',')
    if (signature === this.signature) {
      return
    }
    this.signature = signature
    const live = new Set(rows.map((r) => r.key))
    for (const key of [...this.arts.keys()]) {
      if (!live.has(key)) {
        this.arts.delete(key)
      }
    }
    this.unmade = []
    this.list.replaceChildren(...rows.map((row) => this.row(row)))
  }

  /* Once a tick while it is open: goes on with the first picture that is not whole. */
  make(): void {
    if (this.unmade[0]?.() === true) {
      this.unmade.shift()
    }
  }

  private art(key: string): Art {
    let art = this.arts.get(key)
    if (art === undefined) {
      const star = new StarPortrait(SMALL_ART)
      const planet = new PlanetPortrait(SMALL_ART)
      art = { star, planet }
      this.arts.set(key, art)
    }
    return art
  }

  private row(data: SavedRowData): HTMLLIElement {
    const item = element('li', 'saved-item')
    const main = element('button', 'saved-row')
    main.type = 'button'
    main.classList.toggle('is-gone', data.gone === true)
    const art = this.art(data.key)
    const shown = data.art.kind === 'planet' ? art.planet.canvas : art.star.canvas
    const frame = element('span', 'saved-art')
    if (data.art.kind === 'planet') {
      const a = data.art
      art.planet.show(a.planet, a.cls, a.starSeed, a.planetIndex, a.tempK, a.look)
      art.planet.colony = a.colony ?? null
      art.planet.still(LIGHT)
      art.star.canvas.hidden = true
    } else {
      const { look } = data.art
      if (!art.star.show(look)) {
        this.unmade.push(() => art.star.show(look))
      }
      art.planet.canvas.hidden = true
    }
    shown.hidden = false
    frame.replaceChildren(shown)
    const text = element('span', 'saved-text')
    text.append(element('span', 'saved-name', data.name), element('span', 'saved-state', data.state))
    main.append(frame, text)
    main.addEventListener('click', () => {
      data.open()
    })
    item.append(main)
    if (data.unsave !== undefined) {
      const unsave = iconButton('close', `Unsave ${data.name}`, 'btn saved-unsave')
      unsave.dataset.tip = 'Unsave'
      attachElementTip(this.tips, unsave)
      unsave.addEventListener('click', () => {
        data.unsave?.()
      })
      item.append(unsave)
    }
    return item
  }
}
