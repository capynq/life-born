import { C, PALETTE_HEX } from '../render/palette'
import { artCanvas } from './cardUnit'
import { type GalaxyHistory, sparkColumns } from './describe'
import { element } from './dom'
import type { CardDom } from './infoCardDom'

/* The galaxy card's picture (LB-127): its stars over its life as a sparkline at the top of the card, in the frame every card portrait has, drawn in art pixels at the card's unit: each column's count bright, the area under it dithered. */
export const GALAXY_SPARK_W = 124
export const GALAXY_SPARK_H = 24

export function paintHistory(dom: Pick<CardDom, 'historyBox' | 'historyMore' | 'sparkCanvas' | 'galaxyPics' | 'historyRows'>, history: GalaxyHistory | undefined): void {
  dom.historyBox.hidden = history === undefined
  dom.historyMore.hidden = history === undefined
  dom.galaxyPics.hidden = history === undefined || history.points.length < 2
  if (history === undefined) {
    return
  }
  artCanvas(dom.sparkCanvas, GALAXY_SPARK_W, GALAXY_SPARK_H)
  const ctx = dom.sparkCanvas.getContext('2d')
  if (ctx !== null) {
    ctx.clearRect(0, 0, GALAXY_SPARK_W, GALAXY_SPARK_H)
    for (const column of sparkColumns(history.points, GALAXY_SPARK_W, GALAXY_SPARK_H)) {
      ctx.fillStyle = PALETTE_HEX[C.teal]
      for (let y = column.y + 1; y < column.y + column.h; y++) {
        if ((column.x + y) % 2 === 0) {
          ctx.fillRect(column.x, y, 1, 1)
        }
      }
      ctx.fillStyle = PALETTE_HEX[C.ice]
      ctx.fillRect(column.x, column.y, 1, 1)
    }
  }
  dom.historyRows.forEach((node, k) => {
    const row = history.rows[k]
    node.hidden = row === undefined
    node.replaceChildren(...(row === undefined ? [] : [element('span', 'card-history-time', row.time), ` ${row.text}`]))
  })
}
