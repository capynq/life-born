import { formatReport, formatRows, type BenchMessage, type MeasureRow } from '../bench/measure'
import { runCivMockLab } from '../bench/civMockLab'
import { runGravityLab } from '../bench/gravityLab'
import { runPlanetsLab } from '../bench/planetsLab'
import { runProfileLab } from '../bench/profileLab'
import { runStellarLab } from '../bench/stellarLab'
import { runSystemsLab } from '../bench/systemsLab'
import { requireCanvas, requireElement } from '../ui/dom'

function runBench(): void {
  requireCanvas('view').style.display = 'none'
  const output = requireElement('bench')
  output.hidden = false
  output.textContent = 'starting benchmark...'
  const rows: MeasureRow[] = []
  const worker = new Worker(new URL('../bench/bench.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<BenchMessage>) => {
    const message = event.data
    if (message.type === 'progress') {
      rows.push(message.row)
      output.textContent = `measuring ${message.done}/${message.total}\n\n${formatRows(rows)}`
      return
    }
    worker.terminate()
    output.textContent = formatReport(message.rows)
    document.title = 'bench-done'
  }
  worker.onerror = (event: ErrorEvent) => {
    output.textContent = `benchmark failed: ${event.message}`
  }
}

const LABS = new Map<string, () => void>([
  ['bench', runBench],
  ['profile', runProfileLab],
  ['gravity', runGravityLab],
  ['stellar', runStellarLab],
  ['systems', runSystemsLab],
  ['planets', runPlanetsLab],
  ['civmock', runCivMockLab],
])

export function runLab(name: string | null): boolean {
  const run = name === null ? undefined : LABS.get(name)
  if (run === undefined) {
    return false
  }
  run()
  return true
}
