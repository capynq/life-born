import { ROW, type KeyHeap } from './heap'

/* What a key driver needs from whoever holds the year-keyed commands. Region fits it as it stands (nextCommandYear, applyCommandsAt). */
export interface CommandPort {
  nextCommandYear(): number
  applyCommandsAt(year: number): unknown
}

export interface KeyClock {
  civYear: number
  heap: KeyHeap
}

/* The event-keyed driver (design 3.3): it jumps from one scheduled year to the next and never walks years. At a year with work it applies that year's commands, then runs every heap key at that year in (prio, seq) order, including keys those handlers add for the same year. `to` only bounds the run: no state depends on where a run stops, so any chunking of one span gives the same result. */
export function runKeys(clock: KeyClock, to: number, port: CommandPort, run: (row: Float64Array) => void): void {
  const row = new Float64Array(ROW)
  while (clock.civYear < to) {
    const next = Math.min(clock.heap.peekYear(), port.nextCommandYear(), to)
    if (next > clock.civYear) {
      clock.civYear = next
      continue
    }
    const year = clock.civYear
    port.applyCommandsAt(year)
    while (clock.heap.peekYear() <= year) {
      clock.heap.pop(row)
      run(row)
    }
    clock.civYear = year + 1
  }
}
