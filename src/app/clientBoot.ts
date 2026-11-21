import { maxHelperCount } from '../sim/gravityPool'
import type { BootPlan } from '../save/boot'
import type { UniverseOptions } from '../save/format'
import { isOlderUniverse } from '../save/migrate'
import { rememberResumeFailure } from '../save/persist'
import { parseThreads } from '../ui/params'
import { SimClient } from '../worker/client'

/* Starts the simulation worker for this universe, resuming the saved one when the plan says so. A resume the worker cannot take is forgotten and the page reloads to begin again. */
export function startClient(seed: number, options: UniverseOptions, plan: BootPlan, autosaveMs: number): SimClient {
  const client = SimClient.create(seed, {
    world: { scale: options.scale, voidContrast: options.voidContrast },
    threads: parseThreads(location.search, maxHelperCount()),
    spin: options.spin ?? undefined,
    binaries: options.binaries,
    halos: options.halos,
    smbh: options.smbh,
    keepBirthMass: options.keepBirthMass,
    envelopeEscapes: options.envelopeEscapes,
    bhRule: options.bhRule,
    quasar: options.quasar,
    cosmos: options.cosmos,
    fate: options.fate,
    galaxy: options.galaxy,
    resume: plan.kind === 'resume' ? { snapshot: plan.record.snapshot, host: plan.record.host, tolerant: isOlderUniverse(plan.record) } : undefined,
    autosaveMs,
  })
  client.onMigrated = (report) => {
    console.info(`Life-Born: the saved universe was carried to the current rules (${JSON.stringify(report)})`)
  }
  client.onResumeFailed = (reason) => {
    console.warn(`Life-Born: could not resume the saved universe (${reason}); beginning it again`)
    rememberResumeFailure({ seed, options })
    location.reload()
  }
  return client
}
