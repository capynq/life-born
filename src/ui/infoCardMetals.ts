import { BAND_EDGES, type MetalBands } from '../galaxies/metalBands'
import { metalTier } from '../systems/metallicity'
import { formatZ } from './describeMetals'
import { element, setText } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'

const TIER_CLASS: Record<string, string> = { pristine: 'is-pristine', 'metal-poor': 'is-poor', 'Sun-like': 'is-sunlike', 'metal-rich': 'is-rich' }
const STRIP_TIP = 'Median metals of the stars at their birth, from the centre out to 3 half-star radii (r50). Rocky worlds need metals; very metal-rich gas favours giants.'

export interface MetalStripDom {
  strip: HTMLDivElement
  cells: HTMLSpanElement[]
  band: HTMLDivElement
}

export function buildMetalStrip(tips: TipLayer): MetalStripDom {
  const strip = element('div', 'line card-metals')
  const label = element('span', 'card-metals-label', 'METALS')
  label.dataset.tip = STRIP_TIP
  attachElementTip(tips, label)
  const cells = BAND_EDGES.slice(1).map(() => {
    const cell = element('span', 'metal-cell')
    attachElementTip(tips, cell)
    return cell
  })
  strip.append(label, ...cells.flatMap((cell) => [' ', cell]), ' ', element('span', 'card-metals-axis', 'centre → 3 r50'))
  strip.hidden = true
  const band = element('div', 'line card-band')
  band.hidden = true
  return { strip, cells, band }
}

function binLabel(k: number): string {
  return `${BAND_EDGES[k]}–${BAND_EDGES[k + 1]} r50`
}

export function paintMetalStrip(dom: MetalStripDom, bands: MetalBands | undefined, band: string | undefined): void {
  dom.strip.hidden = bands === undefined
  dom.band.hidden = band === undefined
  setText(dom.band, band ?? '')
  if (bands === undefined) {
    return
  }
  dom.cells.forEach((cell, k) => {
    const z = bands.medians[k]
    cell.className = z === null ? 'metal-cell is-empty' : `metal-cell ${TIER_CLASS[metalTier(z)]}`
    setText(cell, z === null ? '–' : formatZ(z))
    cell.dataset.tip = z === null ? `${binLabel(k)} · too few stars` : `${binLabel(k)} · ${formatZ(z)} Z☉ · ${metalTier(z)} · ${bands.counts[k]} stars`
  })
}
