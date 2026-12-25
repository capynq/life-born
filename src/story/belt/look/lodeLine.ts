import { rimAt, type Form } from './rim'
import { FINE } from './look.constants'

export interface Spot { x: number; y: number }

/* The seam round a lump: along its rim from where it goes into the ground to where it comes out, a place every `step` cells. */
export function lineOf({ x, y, form }: Spot & { form: Form }, top: (x: number) => number, step: number): Spot[] {
  const place = (a: number): Spot => {
    const r = rimAt(form, a)
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }
  }
  const under = (a: number): boolean => {
    const p = place(a)
    return p.y >= top(p.x) + 1
  }
  let [from, to] = [Math.PI / 2, Math.PI / 2]
  const turn = (Math.PI * 2) / FINE
  while (under(from - turn) && from > -Math.PI / 2) {
    from -= turn
  }
  while (under(to + turn) && to < Math.PI * 1.5) {
    to += turn
  }
  const out = [place(from)]
  for (let a = from; a <= to; a += turn) {
    const p = place(a)
    const last = out[out.length - 1]
    if (Math.hypot(p.x - last.x, p.y - last.y) >= step) {
      out.push(p)
    }
  }
  return out
}
