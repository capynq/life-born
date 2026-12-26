import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs, stepsAside } from '../scripts/guard/args'
import { book, bookings, refusal, type Booking } from '../scripts/guard/budget'
import { EXIT, GIB } from '../scripts/guard/guard.constants'
import { drives, type Drive } from '../scripts/guard/machine'
import { guard } from '../scripts/guard/run'
import { outOfBounds } from '../scripts/guard/watch'
import { startedAt } from '../scripts/verify/jobs'

const temp = mkdtempSync(join(tmpdir(), 'guard-budget-'))
afterAll(() => rmSync(temp, { recursive: true, force: true }))

const ROOMY = { levelPercent: 90, availableBytes: 28 * GIB, processes: 500, diskBytes: 80 * GIB }
const want = (gb: number, name = 'mine') => ({ gb, command: ['bun', name], folder: '/repo' })
const run = (gb: number, name: string, folder = '/repo'): Booking => ({ gb, command: ['bun', name], folder, pid: 1, began: 'then' })

describe('admission', () => {
  test('the sum booked, the count of runs and the same command twice', () => {
    expect(refusal(want(4), [run(16, 'verify')], ROOMY)).toBeNull()
    expect(refusal(want(5), [run(16, 'verify')], ROOMY)).toContain('16 GB of 20 GB is booked and it asks 5 GB; running: 16 GB `bun verify` (pid 1, in /repo)')
    expect(refusal(want(1), [run(1, 'a'), run(1, 'b'), run(1, 'c')], ROOMY)).toContain('3 runs are going already')
    expect(refusal(want(1), [run(1, 'mine')], ROOMY)).toContain('already running in this folder')
    expect(refusal(want(1), [run(1, 'mine', '/other')], ROOMY)).toBeNull()
    expect(refusal(want(21), [], ROOMY)).toContain('the budget is 20 GB; running: nothing under the guard')
  })

  test('memory available for the booking and 3 GB more, and 15 GB of disk', () => {
    expect(refusal(want(4), [], { ...ROOMY, availableBytes: 7 * GIB })).toBeNull()
    expect(refusal(want(4), [], { ...ROOMY, availableBytes: 6.5 * GIB })).toContain('6.5 GB of memory is available, under the 7 GB it needs')
    expect(refusal(want(4), [], { ...ROOMY, diskBytes: 14 * GIB })).toContain('14.0 GB of disk is free, under 15 GB')
  })

  test('no place for a user who has over 1500 processes already', () => {
    expect(refusal(want(1), [], { ...ROOMY, processes: 1500 })).toBeNull()
    expect(refusal(want(1), [], { ...ROOMY, processes: 1501 })).toContain('1501 processes are running for this user, over 1500')
  })

  test("the drives looked at are the Mac's own and the folder's, and an unplugged one refuses in words", () => {
    const own = { device: 1, freeBytes: 90 * GIB }
    const at = (there?: Drive) => (path: string) => {
      if (path === '/home') return own
      if (!there) throw new Error('ENOENT')
      return there
    }
    expect(drives('/home', '/repo', at({ device: 1, freeBytes: 2 * GIB }))).toEqual({ diskBytes: 90 * GIB })
    expect(drives('/home', '/ssd', at({ device: 2, freeBytes: 900 * GIB }))).toEqual({ diskBytes: 90 * GIB })
    expect(drives('/home', '/ssd', at({ device: 2, freeBytes: 7 * GIB }))).toEqual({ diskBytes: 7 * GIB, diskOf: '/ssd' })
    expect(drives('/home', '/ssd', at())).toEqual({ diskBytes: 90 * GIB, gone: '/ssd' })
    expect(refusal(want(1), [], { ...ROOMY, diskBytes: 7 * GIB, diskOf: '/ssd' })).toContain('7.0 GB of disk is free on the drive of /ssd, under 15 GB')
    expect(refusal(want(1), [], { ...ROOMY, gone: '/ssd' })).toContain('/ssd cannot be read: is its drive plugged in?')
  })

  test('a folder that is not there is refused before anything is booked or started', async () => {
    expect(await guard({ gb: 1, time: 5, wait: 0, procs: 40, nice: 19, command: ['true'], folder: '/Volumes/no-such-drive/repo' })).toBe(EXIT.refused)
  })

  test('a booking whose processes are gone is void, one whose command lives on is not', async () => {
    const dir = join(temp, 'dead')
    mkdirSync(join(dir, 'runs'), { recursive: true })
    const gone = Bun.spawn(['true'])
    await gone.exited
    const put = (name: string, booking: Partial<Booking>): void => writeFileSync(join(dir, 'runs', `${name}.json`), JSON.stringify({ ...run(16, name), ...booking }))
    put('dead', { pid: gone.pid })
    put('reused', { pid: process.pid, began: 'Thu Jan  1 00:00:00 1970' })
    put('orphaned', { pid: gone.pid, child: process.pid, childBegan: startedAt(process.pid) })
    writeFileSync(join(dir, 'runs', 'broken.json'), '{')
    expect(bookings(dir).map((b) => b.command[1])).toEqual(['orphaned'])
    expect(readdirSync(join(dir, 'runs'))).toEqual(['orphaned.json'])
  })

  test('a place taken is seen by the next, and free once released', async () => {
    const dir = join(temp, 'taken')
    const first = await book(want(16), () => ROOMY, dir)
    if ('refused' in first) throw new Error(first.refused)
    expect(await book(want(16, 'other'), () => ROOMY, dir)).toEqual({ refused: expect.stringContaining('16 GB of 20 GB is booked') })
    first.release()
    expect(bookings(dir)).toEqual([])
  })

  test('a run under way is stopped over its time, and when disk or free memory run short', () => {
    const limits = { gb: 1, time: 10, wait: 0, procs: 40 }
    expect(outOfBounds(limits, 9000, () => ROOMY)).toBeNull()
    expect(outOfBounds(limits, 11_000, () => ROOMY)?.code).toBe(EXIT.time)
    expect(outOfBounds(limits, 0, () => ({ ...ROOMY, diskBytes: 7 * GIB }))).toEqual({ code: EXIT.pressure, reason: 'only 7.0 GB of disk is free' })
    expect(outOfBounds(limits, 0, () => ({ ...ROOMY, levelPercent: 9 }))).toEqual({ code: EXIT.pressure, reason: 'the system has only 9% of its memory free' })
  })

  test('verify, land, servers and light scripts are stepped aside for, the rest is not', () => {
    const aside = ['bun run verify -- --changed', 'bun run land', 'env X=1 nice -n 19 /a/bin/bun run dev', 'bun scripts/verify.ts --head', 'bun /a/scripts/land.ts', 'bun run check', 'bun run board', 'node_modules/.bin/vite --config v.mjs', 'bunx vite']
    const held = ['bun test', 'bun probe.ts', 'bun run build', 'bun run tune', 'node_modules/.bin/vite build', 'node probe.js', 'bun scripts/shots.ts', 'sh -c bun', 'sleep 1']
    expect(aside.filter((line) => !stepsAside(line.split(' ')))).toEqual([])
    expect(held.filter((line) => stepsAside(line.split(' ')))).toEqual([])
  })

  test('the options end where the command begins', () => {
    expect(parseArgs(['--gb', '1', '--time', '5', '--', 'bun', 'x.ts', '--gb', '9'])).toMatchObject({ gb: 1, time: 5, wait: 0, nice: 19, command: ['bun', 'x.ts', '--gb', '9'] })
    expect(parseArgs(['bun', '--', 'a'])).toMatchObject({ gb: 4, time: 600, procs: 40, command: ['bun', '--', 'a'] })
    for (const bad of [[], ['--gb', '0', 'x'], ['--time', '', 'x'], ['--wait', '-1', 'x'], ['--gb', '1'], ['--procs', '41', 'x'], ['--procs', '0', 'x']]) expect(parseArgs(bad)).toBeNull()
  })
})
