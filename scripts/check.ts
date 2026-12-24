import { elapsed, lastLines, run } from './lib/run'

/* bun run check: the quick checks side by side. Prints one line when all pass, and only what failed when one does not. */

const bun = process.execPath
const SHOWN_LINES = 30
const LIMIT_S = 300
const CHECKS: { name: string; command: string[] }[] = [
  { name: 'typecheck', command: [bun, 'run', 'typecheck', '--pretty', 'false'] },
  { name: 'comments', command: [bun, 'scripts/checks/comments.ts'] },
  { name: 'size', command: [bun, 'test', './tests/file-size.test.ts'] },
  { name: 'writers', command: [bun, 'test', './tests/one-writer.test.ts'] },
  { name: 'docs', command: [bun, 'test', './tests/claude-docs.test.ts'] },
  { name: 'unused', command: [bun, 'scripts/checks/unused.ts'] },
  { name: 'imports', command: [bun, 'scripts/checks/imports.ts'] },
  { name: 'rules', command: [bun, 'scripts/checks/rules.ts'] },
  { name: 'board', command: [bun, 'scripts/board.ts', 'check'] },
  { name: 'tests', command: [bun, 'scripts/checks/tests.ts'] },
]

const started = performance.now()
const results = await Promise.all(CHECKS.map(async (check) => ({ name: check.name, ran: await run(check.command, { timeout: LIMIT_S }) })))
const took = elapsed((performance.now() - started) / 1000)
const failed = results.filter((r) => r.ran.code !== 0 || r.ran.timedOut)
for (const { name, ran } of failed) {
  console.log(`FAIL ${name}`)
  if (ran.timedOut) console.log(`  did not finish within ${elapsed(LIMIT_S)} and was killed`)
  for (const line of lastLines(ran.output, SHOWN_LINES)) console.log(`  ${line}`)
}
/* What a check that passes still has to say. */
for (const { name, ran } of results.filter((r) => !failed.includes(r))) {
  for (const line of ran.output.split('\n').filter((l) => l.startsWith('warning: ')).slice(0, SHOWN_LINES)) console.log(`${name} ${line}`)
}
console.log(failed.length === 0 ? `check ok (${took})` : `check failed: ${failed.map((r) => r.name).join(', ')} (${took})`)
process.exit(failed.length === 0 ? 0 : 1)
