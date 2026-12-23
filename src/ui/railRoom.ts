import { RAIL_MIN_ROWS } from './rail.constants'

/* How many whole rows go into the room; half a pixel of rounding does not count against one. */
export function rowsThatFit(room: number, row: number): number {
  return Math.floor((room + 0.5) / row)
}

/* Whether the rail is so low that its rows make no list (LB-135). Read from the height it may have, never from the height it has, so folding it does not change the answer. A folded list has no boxes, so the row's height comes from its style. */
export function isCramped(rail: HTMLElement, holder: HTMLElement, wrap: HTMLElement, button: HTMLElement, rows: number): boolean {
  if (typeof getComputedStyle === 'undefined') {
    return false
  }
  const px = (text: string): number => Number.parseFloat(text)
  const frame = rail.offsetHeight - holder.offsetHeight
  const row = px(getComputedStyle(button).height) + px(getComputedStyle(wrap).paddingBottom)
  const room = px(getComputedStyle(rail).maxHeight) - frame
  return rowsThatFit(room, row) < Math.min(RAIL_MIN_ROWS, rows)
}
