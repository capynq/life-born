/* Whether he took to the way keys since he began: one he still holds from walking does not count, one pressed after that does, and then until he lets go of the tool. A pointer that only lies there leads no longer. */
export class Anew {
  /* The keys he has held since before, by their two ways. */
  private readonly before: [number, number] = [0, 0]
  private known = false
  private is = false

  begin(): void {
    this.known = false
    this.is = false
  }

  step({ wx, wy }: { readonly wx: number; readonly wy: number }): boolean {
    const { before, known } = this
    for (const [k, way] of [Math.sign(wx), Math.sign(wy)].entries()) {
      this.is ||= known && way !== 0 && way !== before[k]
      before[k] = !known || way === 0 ? way : before[k]
    }
    this.known = true
    return this.is
  }
}
