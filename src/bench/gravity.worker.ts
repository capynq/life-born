import {
  GRAVITY_CASE_NAMES,
  MISSING_BENCH_MESSAGE,
  benchResponseOk,
  defaultTargets,
  runGravityBench,
  type GravityCase,
  type GravityMessage,
  type SnapshotData,
} from './gravityBench'

const scope = self as unknown as {
  postMessage(message: GravityMessage): void
}

async function loadCases(): Promise<GravityCase[] | null> {
  const cases: GravityCase[] = []
  for (const name of GRAVITY_CASE_NAMES) {
    const response = await fetch(`/out/bench/${name}.json`)
    if (!benchResponseOk(response.ok, response.headers.get('content-type'))) {
      return null
    }
    cases.push({ name, snapshot: (await response.json()) as SnapshotData })
  }
  return cases
}

loadCases()
  .then((cases) => {
    if (cases === null) {
      scope.postMessage({ type: 'failed', message: MISSING_BENCH_MESSAGE, missing: true })
      return
    }
    scope.postMessage({ type: 'done', rows: runGravityBench(cases, defaultTargets()) })
  })
  .catch((error: unknown) => {
    scope.postMessage({ type: 'failed', message: error instanceof Error ? error.message : String(error) })
  })
