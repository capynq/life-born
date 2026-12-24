/* Takes a job's slices for about `ms`; the last step taken, done once the job is. */
export function runFor<T>(job: Iterator<unknown, T>, ms: number): IteratorResult<unknown, T> {
  const until = performance.now() + ms
  for (;;) {
    const step = job.next()
    if (step.done === true || performance.now() >= until) {
      return step
    }
  }
}
