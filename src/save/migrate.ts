import { migrations, RULES_VERSION, SIM_FINGERPRINT, type SaveRecord } from './format'

export interface UpgradedRecord {
  record: SaveRecord
  steps: number[]
}

export function upgradeRecord(record: SaveRecord): UpgradedRecord {
  let current = record
  const steps: number[] = []
  for (let version = record.rules ?? 1; version < RULES_VERSION; version++) {
    const step = migrations[version]
    if (step !== undefined) {
      current = step(current)
    }
    steps.push(version)
  }
  return { record: { ...current, rules: RULES_VERSION }, steps }
}

export function isOlderUniverse(record: Pick<SaveRecord, 'fingerprint' | 'rules'>): boolean {
  return record.fingerprint !== SIM_FINGERPRINT || (record.rules ?? 1) < RULES_VERSION
}
