import type { Wear } from '../../paint/shipWear'
import { allOf, type Body, type Piece } from './body'
import type { Mesh } from './mesh'
import { Work } from './work'

/* She is made a little a step, for her skin takes a while: null until all of her is there. */
export class Shipyard {
  private readonly parts: Mesh[] = []
  private readonly todo: Piece[]
  private work: Work | null = null

  constructor(wear: Wear) {
    this.todo = allOf(wear)
  }

  step(): Body | null {
    if (this.work === null) {
      const next = this.todo.shift()
      if (next === undefined) {
        const [dome, head] = [this.parts.pop(), this.parts.pop()]
        return dome === undefined || head === undefined ? null : { parts: this.parts, head, dome }
      }
      this.work = new Work(next)
    }
    const mesh = this.work.step()
    if (mesh !== null) {
      this.parts.push(mesh)
      this.work = null
    }
    return null
  }
}
