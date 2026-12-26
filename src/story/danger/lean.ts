import type { Cell } from '../land/here'
import { LEAN } from './danger.constants'
import type { Rock } from './rock'

const mid = (a: number, b: number): number => (a + b) / 2

/* Where the picture has its middle, so that he, the spot and the rock are all in it; he always is. All in the ground's picture. */
export function leanOf(him: { x: number; y: number }, rock: Rock, { w, h }: { w: number; h: number }): Cell {
  const { spot } = rock
  const high = rock.flung ? rock.seen : rock.first
  const all = [him, spot, high]
  const xs = all.map((k) => k.x)
  const ys = all.map((k) => k.y)
  const x = mid(Math.min(...xs), Math.max(...xs))
  const y = mid(Math.min(...ys), Math.max(...ys))
  return { col: Math.max(him.x - w / 2 + LEAN.edge, Math.min(him.x + w / 2 - LEAN.edge, x)), row: Math.max(him.y - h / 2 + LEAN.edge, Math.min(him.y + h / 2 - LEAN.edge, y)) }
}
