import { formatProfile, type ProfileMessage, type ProfileStart } from './profileRun'

const DEFAULT_SEED = 2
const DEFAULT_DURATION_S = 600

function positiveNumber(raw: string | null, fallback: number): number {
  const value = raw === null ? Number.NaN : Number(raw)
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export function runProfileLab(): void {
  const query = new URLSearchParams(location.search)
  const seed = Math.floor(positiveNumber(query.get('seed'), DEFAULT_SEED))
  const duration = positiveNumber(query.get('duration'), DEFAULT_DURATION_S)
  const canvas = document.getElementById('view')
  if (canvas instanceof HTMLCanvasElement) {
    canvas.style.display = 'none'
  }
  const output = document.getElementById('bench')
  if (!(output instanceof HTMLPreElement)) {
    throw new Error('Life-Born: pre element with id "bench" was not found')
  }
  output.hidden = false
  output.textContent = `profiling seed=${seed} duration=${duration}s...`

  const worker = new Worker(new URL('./profile.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<ProfileMessage>) => {
    const message = event.data
    if (message.type === 'checkpoint') {
      const cp = message.checkpoint
      output.textContent = `profiling seed=${seed} duration=${duration}s\nsim t=${cp.simTime}s bodies=${cp.bodies} mean step=${cp.meanStepMs.toFixed(3)}ms`
      return
    }
    worker.terminate()
    output.textContent = formatProfile(message.run)
    document.title = 'profile-done'
  }
  worker.onerror = (event: ErrorEvent) => {
    worker.terminate()
    output.textContent = `profile failed: ${event.message}`
    document.title = 'profile-failed'
  }
  const start: ProfileStart = { type: 'start', seed, duration }
  worker.postMessage(start)
}
