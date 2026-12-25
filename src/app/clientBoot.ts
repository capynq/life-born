import { maxHelperCount } from '../sim/gravityPool'
import type { BootPlan } from '../save/boot'
import type { UniverseOptions } from '../save/format'
import { rememberResumeFailure } from '../save/persist'
import { reportFault, watchCanvasLoss, watchPageFaults } from './faults'
import { parseThreads } from '../ui/params'
import { SimClient } from '../worker/client'
import type { ResumeState } from '../worker/protocol'

/* Starts the simulation worker for this universe, resuming the saved one when the plan says so. After a resume the worker cannot take, the page goes back to the start menu, where that universe's card says it would not open; the save stays as it is. */
export function startClient(seed: number, options: UniverseOptions, plan: BootPlan, autosaveMs: number, made?: ResumeState): SimClient {
  watchPageFaults(window)
  watchCanvasLoss(document)
  const client = SimClient.create(seed, {
    world: { scale: options.scale, voidContrast: options.voidContrast },
    threads: parseThreads(location.search, maxHelperCount()),
    spin: options.spin ?? undefined,
    fate: options.fate,
    resume: plan.kind === 'resume' ? { snapshot: plan.record.snapshot, host: plan.record.host } : made,
    autosaveMs,
  })
  client.onFault = (fault) => {
    reportFault(fault)
  }
  client.onResumeFailed = (reason) => {
    console.warn(`Life-Born: could not resume the saved universe (${reason}); back to the start menu`)
    if (plan.kind === 'resume') {
      rememberResumeFailure({ key: plan.record.key })
    }
    location.reload()
  }
  return client
}
