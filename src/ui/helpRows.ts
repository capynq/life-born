import { element } from './dom'
import type { Entry } from './helpData'
import { LEGEND } from './legendData'

export function controlRows(entries: readonly Entry[]): HTMLElement {
  const list = element('dl', 'help-keys')
  for (const entry of entries) {
    list.append(element('dt', '', entry.keys), element('dd', '', entry.text))
  }
  return list
}

export function legendRows(): HTMLElement {
  const list = element('div', 'help-legend')
  for (const entry of LEGEND) {
    const row = element('div', 'legend-row')
    const swatch = element('span', 'swatch')
    swatch.style.background = entry.swatch
    if ((entry.round === true || entry.ring !== undefined) && entry.diamond !== true) {
      swatch.classList.add('round')
    }
    if (entry.ring) {
      swatch.style.borderColor = entry.ring
    }
    if (entry.dim) {
      swatch.style.opacity = '0.4'
    }
    if (entry.dashed) {
      swatch.classList.add('dashed')
    }
    if (entry.diamond) {
      swatch.classList.add('diamond')
    }
    const text = element('span', 'legend-text')
    text.append(element('span', 'legend-name', entry.name), element('span', 'legend-note', entry.note))
    row.append(swatch, text)
    list.append(row)
  }
  return list
}
