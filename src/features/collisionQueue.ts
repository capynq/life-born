/* The star pairs the broadphase prefilter dropped in one resolve pass (by id, low id first), and the ones put back in line because a star of theirs moved or grew earlier in the pass. The queue keeps its pairs in the pass's (low id, high id) order, so a put-back pair is resolved at the turn it had in the full list. */
export class DeferredPairs {
  private low = new Uint32Array(64)
  private high = new Uint32Array(64)
  count = 0
  private queued = new Uint8Array(64)
  private seen = new Uint32Array(0)
  private readonly queueLow: number[] = []
  private readonly queueHigh: number[] = []
  private head = 0
  private pass = 0

  reset(): void {
    this.pass++
    this.count = 0
    this.queueLow.length = 0
    this.queueHigh.length = 0
    this.head = 0
  }

  add(idA: number, idB: number): void {
    if (this.count === this.low.length) {
      const size = 2 * this.low.length
      const low = new Uint32Array(size)
      const high = new Uint32Array(size)
      low.set(this.low)
      high.set(this.high)
      const queued = new Uint8Array(size)
      queued.set(this.queued)
      this.low = low
      this.high = high
      this.queued = queued
    }
    this.low[this.count] = idA < idB ? idA : idB
    this.high[this.count] = idA < idB ? idB : idA
    this.queued[this.count] = 0
    this.count++
  }

  /* Puts back every dropped pair of `id` that comes after (low, high) in the pass, the first time `id` moves in this pass; a later move of the same star finds nothing new, since every pair after it is already in line or past. */
  moved(id: number, low: number, high: number): void {
    if (this.count === 0) {
      return
    }
    if (id >= this.seen.length) {
      const next = new Uint32Array(Math.max(id + 1, 2 * this.seen.length))
      next.set(this.seen)
      this.seen = next
    }
    if (this.seen[id] === this.pass) {
      return
    }
    this.seen[id] = this.pass
    for (let k = 0; k < this.count; k++) {
      const a = this.low[k]
      const b = this.high[k]
      if (this.queued[k] === 0 && (a === id || b === id) && (a > low || (a === low && b > high))) {
        this.queued[k] = 1
        this.insert(a, b)
      }
    }
  }

  private insert(a: number, b: number): void {
    let at = this.queueLow.length
    this.queueLow.push(a)
    this.queueHigh.push(b)
    while (at > this.head && (this.queueLow[at - 1] > a || (this.queueLow[at - 1] === a && this.queueHigh[at - 1] > b))) {
      this.queueLow[at] = this.queueLow[at - 1]
      this.queueHigh[at] = this.queueHigh[at - 1]
      at--
    }
    this.queueLow[at] = a
    this.queueHigh[at] = b
  }

  /* Whether the next put-back pair comes before (low, high) in the pass; with no bound (low < 0) whether any is left. */
  nextBefore(low: number, high: number): boolean {
    if (this.head === this.queueLow.length) {
      return false
    }
    const a = this.queueLow[this.head]
    return low < 0 || a < low || (a === low && this.queueHigh[this.head] < high)
  }

  get nextLow(): number {
    return this.queueLow[this.head]
  }

  get nextHigh(): number {
    return this.queueHigh[this.head]
  }

  pop(): void {
    this.head++
  }
}
