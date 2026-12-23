import { ID_HASH, ID_SLOTS_EACH, ID_SLOTS_LEAST } from './idIndex.constants'

/* Where each id stands in one list of ids: an open-addressed table of rows, made at the first miss after `forget` and reused, so that looking a body up leaves no garbage behind. */
export class IdIndex {
  /* A slot holds a row plus one, 0 for none. */
  private slots = new Int32Array(0)
  private mask = 0
  private shift = 0
  private built = false

  forget(): void {
    this.built = false
  }

  /* The row of `id`, -1 for none. `near` is tried first: most bodies keep their row. */
  rowOf(ids: Uint32Array, count: number, id: number, near: number): number {
    if (near < count && ids[near] === id) {
      return near
    }
    if (!this.built) {
      this.build(ids, count)
    }
    for (let at = this.hash(id); ; at = (at + 1) & this.mask) {
      const slot = this.slots[at]
      if (slot === 0) {
        return -1
      }
      if (ids[slot - 1] === id) {
        return slot - 1
      }
    }
  }

  private hash(id: number): number {
    return Math.imul(id, ID_HASH) >>> this.shift
  }

  private build(ids: Uint32Array, count: number): void {
    const bits = 32 - Math.clz32(Math.max(ID_SLOTS_LEAST, count * ID_SLOTS_EACH))
    const size = 1 << bits
    if (this.slots.length < size) {
      this.slots = new Int32Array(size)
    } else {
      this.slots.fill(0, 0, size)
    }
    this.mask = size - 1
    this.shift = 32 - bits
    for (let row = 0; row < count; row++) {
      let at = this.hash(ids[row])
      while (this.slots[at] !== 0) {
        at = (at + 1) & this.mask
      }
      this.slots[at] = row + 1
    }
    this.built = true
  }
}
