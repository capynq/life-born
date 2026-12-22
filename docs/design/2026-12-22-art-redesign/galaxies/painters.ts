import { paintA, tailsA } from './paintA'
import { paintB, tailsB } from './paintB'
import { paintC, tailsC } from './paintC'
import type { Painter } from './comp'
export const PAINT: Record<string, Painter> = { A: { under: (fb, _c, L, p) => tailsA(fb, L, p), draw: paintA }, B: { under: (fb, _c, L, p) => tailsB(fb, L, p), draw: paintB }, C: { under: (fb, _c, L, p) => tailsC(fb, L, p), draw: paintC } }
