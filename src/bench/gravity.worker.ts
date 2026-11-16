import {
  GRAVITY_CASE_NAMES,
  defaultTargets,
  runGravityBench,
  type GravityCase,
  type GravityMessage,
  type SnapshotData,
} from './gravityBench'

const scope = self as unknown as {
  postMessage(message: GravityMessage): void
}

async function loadCases(): Promise<GravityCase[]> {
  const cases: GravityCase[] = []
  for (const name of GRAVITY_CASE_NAMES) {
    const response = await fetch(`/out/bench/${name}.json`)
    if (!response.ok) {
      throw new Error(`${name}: HTTP ${response.status}`)
    }
    cases.push({ name, snapshot: (await response.json()) as SnapshotData })
  }
  return cases
}

loadCases()
  .then((cases) => {
    scope.postMessage({ type: 'done', rows: runGravityBench(cases, defaultTargets()) })
  })
  .catch((error: unknown) => {
    scope.postMessage({ type: 'failed', message: error instanceof Error ? error.message : String(error) })
  })
