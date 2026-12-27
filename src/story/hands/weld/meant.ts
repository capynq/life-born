import type { Hands } from '../hands'
import { HERS } from '../hands.constants'
import type { Seam, Spot } from './seam'

/* The pointer lies on her, or close about her. */
function onHer({ spots }: Hands, { x, y }: Spot): boolean {
  const at = spots.middle
  return Math.hypot(x - at.x, y - at.y) < HERS.about
}

/* The open seam F is for while he is by her: the nearest to the pointer that lies on her, else the nearest to him. A pointer that leads elsewhere leaves F to the tool in his hand. */
export function meantSeam(h: Hands): Seam | undefined {
  const { pointer, spots, torch } = h
  return !spots.by || (pointer !== null && !onHer(h, pointer)) ? undefined : (dueSeam(h) ?? torch.open)
}

/* The one that carries the sign: under a pointer that lies on her, else the nearest to him, and that one stays while the pointer goes about elsewhere. */
export function dueSeam(h: Hands): Seam | undefined {
  const { pointer, spots, torch } = h
  if (!spots.by) {
    return undefined
  }
  if (pointer === null || !onHer(h, pointer)) {
    return torch.open
  }
  const off = ({ part }: Seam): number => {
    const at = spots.at(part)
    return Math.hypot(at.x - pointer.x, at.y - pointer.y)
  }
  return spots.seams.filter((k) => k.left > 0).sort((a, b) => off(a) - off(b)).at(0)
}
