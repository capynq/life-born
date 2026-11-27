import { MIN_BIN_STARS, type MetalBands } from '../galaxies/metalBands'
import { metalTier } from '../systems/metallicity'
import { formatZ, galaxyMetalsHeading, METALS_HEADING, ZONE_NAMES } from './describeMetals'
import { element, setText } from './dom'
import { cardCase } from './cardCase'
import { attachElementTip, type TipLayer } from './tooltip'

const TIER_CLASS: Record<string, string> = { pristine: 'is-pristine', 'metal-poor': 'is-poor', 'Sun-like': 'is-sunlike', 'metal-rich': 'is-rich' }
const STRIP_TIP = 'How much metal the galaxy\'s stars were born with, as a multiple of the Sun\'s: one typical value for the whole galaxy, then zone by zone from the core out to the outskirts. Rocky worlds need metals. Very metal-rich gas favours giants.'

function starsNote(count: number): string {
  const noun = count === 1 ? 'star' : 'stars'
  return count < MIN_BIN_STARS ? `${count} ${noun} now, value kept from before` : `${count} ${noun}`
}

export interface MetalStripDom {
  strip: HTMLDivElement
  label: HTMLSpanElement
  cells: HTMLSpanElement[]
  band: HTMLDivElement
}

export function buildMetalStrip(tips: TipLayer): MetalStripDom {
  const strip = element('div', 'line card-metals')
  const label = element('span', 'card-metals-label', cardCase(METALS_HEADING))
  label.dataset.tip = STRIP_TIP
  attachElementTip(tips, label)
  const cells: HTMLSpanElement[] = []
  const zones = ZONE_NAMES.map((name) => {
    const cell = element('span', 'metal-cell')
    attachElementTip(tips, cell)
    cells.push(cell)
    const zone = element('span', 'metal-zone')
    zone.append(element('span', 'card-metals-zone', cardCase(name.toUpperCase())), cell)
    return zone
  })
  strip.append(label, ...zones)
  strip.hidden = true
  const band = element('div', 'line card-band')
  band.hidden = true
  return { strip, label, cells, band }
}

export function paintMetalStrip(dom: MetalStripDom, bands: MetalBands | undefined, band: string | undefined): void {
  dom.strip.hidden = bands === undefined
  dom.band.hidden = band === undefined
  setText(dom.band, cardCase(band ?? ''))
  if (bands === undefined) {
    return
  }
  setText(dom.label, cardCase(galaxyMetalsHeading(bands)))
  dom.cells.forEach((cell, k) => {
    const z = bands.medians[k]
    cell.className = z === null ? 'metal-cell is-empty' : `metal-cell ${TIER_CLASS[metalTier(z)]}`
    setText(cell, z === null ? '–' : formatZ(z))
    cell.dataset.tip = z === null ? `${ZONE_NAMES[k]} · too few stars` : `${ZONE_NAMES[k]} · ${formatZ(z)}× the Sun's · ${metalTier(z)} · ${starsNote(bands.counts[k])}`
  })
}
