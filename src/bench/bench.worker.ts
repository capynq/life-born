import { BENCH_SIZES, measure, type BenchMessage } from './measure'

const scope = self as unknown as {
  postMessage(message: BenchMessage): void
}

const rows = measure(BENCH_SIZES, {
  onRow: (row, done, total) => {
    scope.postMessage({ type: 'progress', row, done, total })
  },
})
scope.postMessage({ type: 'done', rows })
