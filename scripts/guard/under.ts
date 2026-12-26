import type { Limits } from './args'
import { EXIT, GB_ENV, NICE, UNDER_ENV } from './guard.constants'
import { SIGNALS, guard, nested } from './run'

/* For a script that goes under the guard by itself: it starts itself again under it and ends with that run's code. Returns at once when it is under one with room for it, or was started by a test. */
export async function underGuard(limits: Limits, nice: number = NICE): Promise<void> {
  /* The mark is the script's own: it is never started a second time by itself, whatever the guard did with the first. */
  if (process.env.NODE_ENV === 'test' || process.env[UNDER_ENV] === Bun.main) return
  if (nested()) {
    const room = Number(process.env[GB_ENV])
    if (!room || room >= limits.gb) return
    process.stderr.write(`guard: not started: this needs ${limits.gb} GB of its own and stands inside a guard of ${room} GB, so run it by itself, with no guard before it\n`)
    process.exit(EXIT.refused)
  }
  /* A handler this script has set already would end the guard and leave its run behind. */
  for (const signal of SIGNALS) process.removeAllListeners(signal)
  process.env[UNDER_ENV] = Bun.main
  process.exit(await guard({ ...limits, nice, command: [process.execPath, Bun.main, ...process.argv.slice(2)], folder: process.cwd() }))
}
