import type { CommandHandler, CommandMap } from './commands'
import type { KindDef } from './kinds'
import type { InteractionHandler } from './interactions'
import type { ForceField, System } from './systems'
import type { Region } from './region'

export interface SettingDef {
  key: string
  label: string
  type: 'number' | 'boolean' | 'select'
  default: number | boolean | string
  min?: number
  max?: number
  step?: number
  options?: string[]
}

export interface Feature {
  id: string
  dependsOn?: string[]
  kinds?: KindDef[]
  components?: string[]
  systems?: System[]
  forces?: ForceField[]
  interactions?: { a: number; b: number; handler: InteractionHandler }[]
  commands?: { [K in keyof CommandMap]?: CommandHandler<K> }
  /* The command types the worker keys by world-year where a civ loop runs (else by step, as every other command). */
  yearKeyed?: (keyof CommandMap)[]
  settings?: SettingDef[]
  init?(region: Region): void
}

export function defineFeature(f: Feature): Feature {
  if (f.id.trim().length === 0) {
    throw new Error('Feature id must be a non-empty string')
  }
  return f
}
