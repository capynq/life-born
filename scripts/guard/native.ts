import { dlopen, FFIType, ptr } from 'bun:ffi'

/* The few calls of macOS the guard samples with, each a matter of microseconds where `ps` costs a process. Loaded at first use. */

const load = () =>
  dlopen('/usr/lib/libSystem.B.dylib', {
    proc_listpids: { args: [FFIType.u32, FFIType.u32, FFIType.ptr, FFIType.i32], returns: FFIType.i32 },
    proc_listpgrppids: { args: [FFIType.i32, FFIType.ptr, FFIType.i32], returns: FFIType.i32 },
    proc_listchildpids: { args: [FFIType.i32, FFIType.ptr, FFIType.i32], returns: FFIType.i32 },
    proc_pid_rusage: { args: [FFIType.i32, FFIType.i32, FFIType.ptr], returns: FFIType.i32 },
    sysctlbyname: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.u64], returns: FFIType.i32 },
    flock: { args: [FFIType.i32, FFIType.i32], returns: FFIType.i32 },
  }).symbols

const loaded: { calls?: ReturnType<typeof load> } = {}
const calls = (): ReturnType<typeof load> => (loaded.calls ??= load())

export const sampled = process.platform === 'darwin'

const MOST_PIDS = 4096
const pids = new Int32Array(MOST_PIDS)

const listed = (count: number): number[] => (count > 0 ? Array.from(pids.subarray(0, Math.min(count, MOST_PIDS))) : [])

export const groupPids = (group: number): number[] => listed(calls().proc_listpgrppids(group, ptr(pids), pids.byteLength))

export const childPids = (parent: number): number[] => listed(calls().proc_listchildpids(parent, ptr(pids), pids.byteLength))

const UID_ONLY = 4
const MOST_COUNTED = 8192

/* How many processes this user has. Here the call answers in bytes. */
export function userProcesses(): number {
  const all = new Int32Array(MOST_COUNTED)
  return Math.max(0, calls().proc_listpids(UID_ONLY, process.getuid?.() ?? 0, ptr(all), all.byteLength)) / all.BYTES_PER_ELEMENT
}

export interface Usage {
  /* The physical footprint: compressed and swapped pages count, which the resident size loses. */
  bytes: number
  /* When it began: with the pid, one process and no other. */
  start: bigint
}

/* struct rusage_info_v0 as 64-bit words: two of uuid, then times, wakeups, pageins, wired, resident, footprint, start. */
const rusage = new BigUint64Array(12)
const FOOTPRINT = 9
const START = 10

/* Null for a process that is gone or ended and not yet collected. */
export function usage(pid: number): Usage | null {
  if (calls().proc_pid_rusage(pid, 0, ptr(rusage)) !== 0) return null
  return { bytes: Number(rusage[FOOTPRINT]), start: rusage[START] }
}

const LEVEL = Buffer.from('kern.memorystatus_level\0')

/* The share of memory the kernel counts as free, in percent; 100 where it cannot be read. */
export function freeLevel(): number {
  const value = new Int32Array(1)
  const size = new BigUint64Array([4n])
  return calls().sysctlbyname(ptr(LEVEL), ptr(value), ptr(size), null, 0n) === 0 ? value[0] : 100
}

const EXCLUSIVE_AT_ONCE = 2 | 4

/* The lock is let go when the file is closed or its process ends, however it ends. */
export const tryLock = (fd: number): boolean => calls().flock(fd, EXCLUSIVE_AT_ONCE) === 0
