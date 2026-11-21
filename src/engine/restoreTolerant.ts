import type { StampedCommand } from './commands'
import type { Snapshot } from './snapshot'

export interface MigrationReport {
  missingComponents: string[]
  droppedComponents: string[]
  droppedCommands: number
  missingFeatureState: string[]
}

export interface KnownRules {
  components: readonly string[]
  featureKeys: readonly string[]
  hasCommand: (type: string) => boolean
}

export function tolerateSnapshot(snapshot: Snapshot, known: KnownRules): { snapshot: Snapshot; report: MigrationReport } {
  const registered = new Set(known.components)
  const saved = Object.keys(snapshot.components)
  const components = Object.fromEntries(Object.entries(snapshot.components).filter(([name]) => registered.has(name)))
  const keep = (entry: StampedCommand): boolean => known.hasCommand(entry.command.type)
  const pending = snapshot.pending.filter(keep)
  const commandLog = snapshot.commandLog.filter(keep)
  return {
    snapshot: { ...snapshot, components, pending, commandLog },
    report: {
      missingComponents: known.components.filter((name) => !saved.includes(name)).sort(),
      droppedComponents: saved.filter((name) => !registered.has(name)).sort(),
      droppedCommands: snapshot.pending.length - pending.length + snapshot.commandLog.length - commandLog.length,
      missingFeatureState: known.featureKeys.filter((key) => !Object.hasOwn(snapshot.featureState, key)).sort(),
    },
  }
}
