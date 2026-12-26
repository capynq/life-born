/* The keys that were down when a deed sent him or her off: they call nothing off, till one of them is pressed anew. */
export class Passed {
  private readonly old = new Set<string>()

  /* `codes`: the keys that can call a deed off. */
  constructor(private readonly codes: readonly string[]) {}

  take(input: { down(code: string): number }): void {
    this.clear()
    this.codes.filter((code) => input.down(code) === 1).forEach((code) => this.old.add(code))
  }

  clear(): void {
    this.old.clear()
  }

  /* Whether nothing is down now but what was down then. It is asked in every step, so that a key let go counts again. */
  only(input: { down(code: string): number }): boolean {
    let held = false
    let anew = false
    for (const code of this.codes) {
      if (input.down(code) === 0) {
        this.old.delete(code)
      } else if (this.old.has(code)) {
        held = true
      } else {
        anew = true
      }
    }
    return held && !anew
  }
}
