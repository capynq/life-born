import { type GalaxyHistory, sparkColumns, SPARK_H, SPARK_W } from './describe'
import { element } from './dom'
import { cardCase } from './cardCase'
import type { CardDom } from './infoCardDom'

const SPARK_COLOR = '#9fe0e6'

export function paintHistory(dom: Pick<CardDom, 'historyBox' | 'historyMore' | 'sparkCanvas' | 'historyRows'>, history: GalaxyHistory | undefined): void {
  dom.historyBox.hidden = history === undefined
  dom.historyMore.hidden = history === undefined
  if (history === undefined) {
    return
  }
  const ctx = dom.sparkCanvas.getContext('2d')
  if (ctx !== null) {
    ctx.clearRect(0, 0, SPARK_W, SPARK_H)
    ctx.fillStyle = SPARK_COLOR
    for (const column of sparkColumns(history.points)) {
      ctx.fillRect(column.x, column.y, 1, column.h)
    }
  }
  dom.historyRows.forEach((node, k) => {
    const row = history.rows[k]
    node.hidden = row === undefined
    node.replaceChildren(...(row === undefined ? [] : [element('span', 'card-history-time', row.time), ` ${cardCase(row.text)}`]))
  })
}
