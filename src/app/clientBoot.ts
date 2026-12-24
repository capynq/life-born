import { maxHelperCount } from '../sim/gravityPool'
import type { BootPlan } from '../save/boot'
import type { UniverseOptions } from '../save/format'
import { rememberResumeFailure } from '../save/persist'
import { reportFault, watchCanvasLoss, watchPageFaults } from './faults'
import { parseThreads } from '../ui/params'
import { SimClient } from '../worker/client'

/* Starts the simulation worker for this universe, resuming the saved one when the plan says so. After a resume the worker cannot take, the page reloads into a new universe, so nothing is written over the saved one. */
export function startClient(seed: number, options: UniverseOptions, plan: BootPlan, autosaveMs: number): SimClient {
  watchPageFaults(window)
  watchCanvasLoss(document)
  const client = SimClient.create(seed, {
    world: { scale: options.scale, voidContrast: options.voidContrast },
    threads: parseThreads(location.search, maxHelperCount()),
    spin: options.spin ?? undefined,
    fate: options.fate,
    resume: plan.kind === 'resume' ? { snapshot: plan.record.snapshot, host: plan.record.host } : undefined,
    autosaveMs,
  })
  client.onFault = (fault) => {
    reportFault(fault)
  }
  client.onResumeFailed = (reason) => {
    console.warn(`Life-Born: could not resume the saved universe (${reason}); beginning a new one`)
    rememberResumeFailure({ options })
    location.reload()
  }
  return client
}
