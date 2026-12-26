import { KILL_GRACE_MS, TICK_MS } from './guard.constants'
import { usage } from './native'
import { sendTo, tracker } from './tree'

/* What the watcher on the pipe starts when its guard is gone: ends the run that no guard looks after any more. */

export const REAP_FILE = import.meta.path

async function reap(group: number, start: bigint): Promise<void> {
  /* The number may have come round to another process since; then nothing of the run is left. */
  const leader = usage(group)
  if (leader && leader.start !== start) return
  const sample = tracker(group)
  const pids = (): number[] => sample().map((m) => m.pid)
  sendTo(pids(), 'SIGTERM')
  for (let waited = 0; waited < KILL_GRACE_MS && pids().length > 0; waited += TICK_MS) await Bun.sleep(TICK_MS)
  sendTo(pids(), 'SIGKILL')
}

if (import.meta.main && Number(process.argv[2]) > 1) await reap(Number(process.argv[2]), BigInt(process.argv[3] ?? 0))
