import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* The hook that lets no heavy command start without the guard, over a table of commands as an agent writes them. */

const ROOT = resolve(import.meta.dir, '..')
const HOOK = join(ROOT, '.claude/hooks/require_guard.py')
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'guard-hook-')))
afterAll(() => rmSync(temp, { recursive: true, force: true }))

writeFileSync(join(temp, 'heavy.sh'), 'set -e\nfor s in 1 2; do\n  bun probe.ts $s\ndone\n')
writeFileSync(join(temp, 'light.sh'), '# bun test\necho "bun probe.ts"\nbun run guard -- bun probe.ts\n')

function ask(command: string): { code: number; said: string } {
  const ran = Bun.spawnSync(['python3', '-I', HOOK], { stdin: Buffer.from(JSON.stringify({ cwd: temp, tool_input: { command } })), env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT } })
  return { code: ran.exitCode, said: ran.stderr.toString() }
}

const HEAVY = [
  'bun probe.ts',
  'bun scripts/bombard.ts 3',
  'bun ./probe.mjs',
  'bun test',
  'bun test tests/a.test.ts -t "x"',
  'bun --smol test',
  'bun run probe.ts',
  'bun run tune',
  'bun run build',
  'bun run test',
  'bun tune',
  'node probe.js',
  'node --max-old-space-size=4096 ./out/probe',
  'tsx probe.ts',
  'npx tsx probe.ts',
  'vite build',
  'node_modules/.bin/vite build --outDir /x',
  'bunx vite build',
  '/Users/a/.bun/bin/bun probe.ts',
  '"$HOME/.bun/bin/bun" test',
  'nice -n 19 bun test',
  'nohup bun probe.ts > log 2>&1 &',
  'SEEDS=1..3 DURATION=600 bun run tune',
  'env -u NODE_ENV bun probe.ts',
  'timeout 60 bun probe.ts',
  'time bun test',
  'ls *.ts | xargs -n 1 bun',
  'ls | xargs -I{} nice -n 19 bun test {}',
  'ls *.js | xargs -n 1 node',
  'case $1 in a) bun test ;; esac',
  'cd /tmp && bun probe.ts',
  'git status; bun test',
  'bun run guard -- bun a.ts && bun b.ts',
  'bun run check || bun test',
  'for f in a b; do bun test "$f"; done',
  'if true; then bun probe.ts; fi',
  '(cd x && bun probe.ts)',
  'out=$(bun probe.ts)',
  'echo "result: $(bun probe.ts)"',
  'bash -c "bun probe.ts"',
  'bash heavy.sh',
  'sh -x ./heavy.sh arg',
  './heavy.sh',
  'cat <<EOF > notes\ntext\nEOF\nbun probe.ts',
  'bun \\\n  test',
  `bun -e 'for (;;) {}'`,
  `node -e "const a = []; while (a.length < 9) a.push(1)"`,
  `bun -e "${'console.log(1); '.repeat(15)}"`,
  `node --eval="[1].forEach((n) => n)"`,
  "node <<'EOF'\nfor (;;) {}\nEOF",
  "bun - <<'EOF'\nwhile (true) {}\nEOF",
  'cat probe.ts | bun -',
  'bun - < probe.ts',
  "bash <<'EOF'\nset -e\nbun test\nEOF",
  "sh -s <<EOF\nbun probe.ts\nEOF",
  'echo "bun test" | sh',
  "printf 'ls\\nbun probe.ts\\n' | bash",
  'cat heavy.sh | bash',
  'cat <<EOF | bash\nbun probe.ts\nEOF',
  'find . -name "*.test.ts" -exec bun test {} \\;',
  'find scripts -name "*.ts" -exec bun {} \\;',
  'find . -name x -exec nice -n 19 bun probe.ts {} +',
  './p.ts',
  'cd x && ./probe.mjs 3',
  'nice -n 19 scripts/bombard.ts',
]

const FREE = [
  'bun run guard -- bun probe.ts',
  'bun run guard -- --gb 8 --time 900 bun test',
  'LONG_GOLDEN=1 nice -n 19 bun run guard -- bun test tests/a.test.ts',
  'bun /Users/a/life-born/scripts/guard.ts -- bun probe.ts',
  'bun run guard -- sh -c "bun a.ts && bun b.ts"',
  'bun run check',
  'bun run typecheck --pretty false',
  'bun run board check',
  'bun run find -- "where is bun test run"',
  'bun run land -- --quick -F msg a.ts',
  'xargs nice -n 19 /Users/a/.bun/bin/bun run land -- -F msg < files',
  'bun run verify -- --head',
  'bun scripts/check.ts',
  'bun scripts/checks/rules.ts --write-limits',
  'bun install',
  'bun add -d typescript',
  'bun --version',
  "bun -e 'console.log(1)'",
  'bun run dev -- --port 5250',
  'VPORT=5250 VCACHE=/x node_modules/.bin/vite --config scripts/vite.fonts.mjs',
  'node_modules/.bin/vite --config scripts/vite.fonts.mjs &',
  'node --version',
  "node -e 'console.log(1)'",
  'node_modules/.bin/tsc --noEmit',
  'python3 -I probe.py',
  'git commit -m "bun test fails"',
  "grep -rn 'bun test' scripts",
  "ps -ax | grep -E 'bun|node x.js'",
  'echo bun test',
  "echo '$(bun test)'",
  'which bun node',
  'command -v bun',
  '# bun test\nls',
  "cat > probe.sh <<'EOF'\nbun probe.ts\nnode x.js\nEOF",
  'git commit -F - <<-END\n\tbun test now passes; vite build too\n\tEND\ngit log -1',
  'python3 - <<EOF\nprint("""\nbun test\n""")\nEOF',
  'printf "%s\\n" "run: bun probe.ts"',
  'sed -n 1,20p scripts/verify.ts',
  'find . -name "*.test.ts" | wc -l',
  'bash light.sh',
  'bash -n heavy.sh',
  'bash missing.sh',
  'echo $((1 << 4)); ls',
  'cat heavy.sh',
  'bun test --help',
  `bun -e "console.log(require('os').cpus().length)"`,
  `node -p 'process.version'`,
  "bun - <<'EOF'\nconsole.log(1)\nEOF",
  "echo 'console.log(1)' | node",
  "echo 'ls -la' | sh",
  "bash <<'EOF'\nls\ncat <<X\nbun test\nX\nEOF",
  'git log --oneline | head -3 | sh',
  'find . -name "*.ts" -exec grep -l "bun test" {} +',
  'find . -name "*.ts" -exec wc -l {} \\;',
  'files=(\n  src/main.ts\n  scripts/guard.ts\n)\nwc -l "${files[@]}"',
  'case "$f" in\n  src/*.ts) echo yes ;;\n  */run.ts|*.mjs) echo no ;;\nesac',
  './scripts/check.ts',
  'cat a.ts || node --version',
  'grep -c x src/a.ts | python3 -',
  'git commit -m "$(cat <<\'EOF\'\nfix: bun test (all of it)\nbun test\nEOF\n)"',
  'ls *.ts | xargs bun run guard -- bun test',
  'source ./heavy.sh',
  'export PATH="$HOME/.bun/bin:$PATH" && bun run check',
  'ls /Users/a/.bun/bin/bun; /Users/a/.bun/bin/bun --version',
  'find . \\( -name a -o -name b \\) && echo "bun test)"',
  '',
]

describe('require_guard hook', () => {
  test('refuses a heavy command without the guard', () => {
    expect(HEAVY.filter((command) => ask(command).code !== 2)).toEqual([])
  })

  test('lets by what is light, guarded or only text', () => {
    expect(FREE.filter((command) => ask(command).code !== 0)).toEqual([])
  })

  test('says how to write it, and which script holds it', () => {
    expect(ask('LONG_GOLDEN=1 nice -n 19 bun test tests/a.test.ts').said).toContain('`bun run guard -- bun test tests/a.test.ts`')
    expect(ask('bash heavy.sh').said).toContain('`bun probe.ts \'$s\'` (in heavy.sh)')
  })

  test('input it cannot read stops nothing', () => {
    for (const input of ['', 'not json', '{"tool_input": 3}']) expect(Bun.spawnSync(['python3', '-I', HOOK], { stdin: Buffer.from(input) }).exitCode).toBe(0)
  })
})
