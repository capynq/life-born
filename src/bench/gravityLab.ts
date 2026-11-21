import { formatGravityRows, type GravityMessage } from './gravityBench'

export function runGravityLab(): void {
  const canvas = document.getElementById('view')
  if (canvas instanceof HTMLCanvasElement) {
    canvas.style.display = 'none'
  }
  const output = document.getElementById('bench')
  if (!(output instanceof HTMLPreElement)) {
    throw new Error('Life-Born: pre element with id "bench" was not found')
  }
  output.hidden = false
  output.textContent = 'gravity bench running...'

  const worker = new Worker(new URL('./gravity.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<GravityMessage>) => {
    worker.terminate()
    const message = event.data
    if (message.type === 'failed') {
      output.textContent = message.missing === true ? message.message : `gravity bench failed: ${message.message}`
      document.title = 'gravity-failed'
      return
    }
    output.textContent = formatGravityRows(message.rows)
    document.title = 'gravity-done'
  }
  worker.onerror = (event: ErrorEvent) => {
    worker.terminate()
    output.textContent = `gravity bench failed: ${event.message}`
    document.title = 'gravity-failed'
  }
}
