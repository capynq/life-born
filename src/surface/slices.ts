/* A long piece of work cut into slices: each `next` does one more, and the last gives the result. The page makes a world's picture this way, a few slices a frame; the sim runs them all at once through `whole`, so both read the same values from the same code. */
export type Slices<T> = Generator<undefined, T, undefined>

export function whole<T>(slices: Slices<T>): T {
  for (;;) {
    const step = slices.next()
    if (step.done === true) {
      return step.value
    }
  }
}
