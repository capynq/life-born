import { CIV } from '../../src/systems/civ/config'

/* Run-time CIV overrides for the replay (the table is `as const`; a cast mutates it in this process only). A spec is a comma list of `path=value` or `path*=factor`, where a path names a number, an object of numbers (every field scales) or an array of numbers, e.g. `settleRate=0.08,starRates*=0.5,starRates.boom=6`. Only values read at use time move: graph weights (distScale, richPow) and stocks (use, storeMyr, shortMyr, stockStartMyr) are fixed at load, and pattern lengths are not in CIV. */

type Table = Record<string, unknown>
const FROZEN = new Set(['distScale', 'richPow', 'use', 'storeMyr', 'shortMyr', 'stockStartMyr', 'pcPerUnit', 'lyPerPc', 'shipC', 'links'])

function locate(path: string): { parent: Table; key: string } {
  const parts = path.split('.')
  let parent = CIV as unknown as Table
  for (const part of parts.slice(0, -1)) {
    parent = parent[part] as Table
    if (parent === undefined) {
      throw new Error(`no CIV path ${path}`)
    }
  }
  const key = parts[parts.length - 1]
  if (!(key in parent)) {
    throw new Error(`no CIV path ${path}`)
  }
  if (FROZEN.has(parts[0])) {
    throw new Error(`CIV.${path} is read at load; an override would do nothing`)
  }
  return { parent, key }
}

function scale(value: unknown, factor: number): unknown {
  if (typeof value === 'number') {
    return value * factor
  }
  if (Array.isArray(value)) {
    return value.map((v) => scale(v, factor))
  }
  if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      ;(value as Table)[k] = scale(v, factor)
    }
    return value
  }
  throw new Error(`cannot scale ${String(value)}`)
}

function snapshot(): string {
  return JSON.stringify(CIV)
}

/* Applies a spec and returns an undo. */
export function applyOverrides(spec: string): () => void {
  const before = snapshot()
  for (const item of spec.split(',').map((s) => s.trim()).filter((s) => s.length > 0)) {
    const mul = item.includes('*=')
    const [path, raw] = item.split(mul ? '*=' : '=')
    const value = Number(raw)
    if (!Number.isFinite(value)) {
      throw new Error(`override ${item}: not a number`)
    }
    const { parent, key } = locate(path)
    if (mul) {
      const scaled = scale(parent[key], value)
      if (typeof scaled === 'number' || Array.isArray(scaled)) {
        parent[key] = scaled
      }
    } else {
      parent[key] = value
    }
  }
  return () => restore(JSON.parse(before) as Table, CIV as unknown as Table)
}

function restore(from: Table, into: Table): void {
  for (const [k, v] of Object.entries(from)) {
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      restore(v as Table, into[k] as Table)
    } else if (Array.isArray(v) && Array.isArray(into[k])) {
      const arr = into[k] as unknown[]
      v.forEach((x, i) => {
        arr[i] = x
      })
    } else {
      into[k] = v
    }
  }
}

/* The sensitivity sweep (advisor ids): each row scales one knob down and up. */
export const SWEEP: { id: string; label: string; specs: string[] }[] = [
  { id: 'A1', label: 'rise riseBase,riseMean', specs: ['riseBase*=0.5,riseMean*=0.5', 'riseBase*=2,riseMean*=2'] },
  { id: 'A8', label: 'reach reach', specs: ['reach*=0.75', 'reach*=1.5'] },
  { id: 'A10', label: 'settle rate settleRate', specs: ['settleRate*=0.5', 'settleRate*=2'] },
  { id: 'A19', label: 'filter fall fallRestraint,fallRace', specs: ['fallRestraint*=0.5,fallRace*=0.5', 'fallRestraint*=2,fallRace*=2'] },
  { id: 'A11', label: 'metal floor rich.zMin', specs: ['rich.zMin*=0.5', 'rich.zMin*=1.5'] },
  { id: 'A24', label: 'lifetime duskScale', specs: ['duskScale*=0.5', 'duskScale*=2'] },
  { id: 'A24s', label: 'lifetime shape duskShape', specs: ['duskShape=2', 'duskShape=4'] },
  { id: 'A12', label: 'home pattern rates homeRates', specs: ['homeRates*=0.5', 'homeRates*=2'] },
  { id: 'A13', label: 'star pattern rates starRates', specs: ['starRates*=0.5', 'starRates*=2'] },
  { id: 'A23', label: 'tension drift tShort,tGap', specs: ['tShort*=0.5,tGap*=0.5', 'tShort*=2,tGap*=2'] },
]
