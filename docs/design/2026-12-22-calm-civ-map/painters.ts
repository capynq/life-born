import { paintA, tailsA } from './paintA'
import type { Painter } from './comp'
export const PAINT: Record<string, Painter> = { A: { under: (fb, _c, L, p) => tailsA(fb, L, p), draw: paintA } }
