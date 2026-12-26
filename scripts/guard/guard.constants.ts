/* The numbers and words of the guard. GB means 2^30 bytes. */

export const GIB = 1024 ** 3

export const DEFAULT_GB = 4
export const DEFAULT_TIME_S = 600
export const NICE = 19

/* One budget for the whole machine. */
export const BUDGET_GB = 20
export const MOST_RUNS = 3
export const SPARE_GB = 3
/* Processes of the user: with more, something is already running away. */
export const MOST_USER_PROCS = 1500
/* Processes one run may have at once. */
export const MOST_PROCS = 40
export const DISK_START_GB = 15

/* What ends a run that is under way, whatever it booked. */
export const DISK_STOP_GB = 8
export const LEVEL_STOP_PERCENT = 10

export const TICK_MS = 200
export const RETRY_MS = 1000
export const LOCK_WAIT_MS = 10_000
/* The heaviest child of a runner goes alone first; this long to bring the run under before all goes. */
export const ONE_FIRST_MS = 2000
/* TERM, then KILL. */
export const KILL_GRACE_MS = 1000
/* A forwarded Ctrl-C or TERM: long enough for a landing to finish the commit it holds signals for. */
export const SIGNAL_GRACE_MS = 20_000
export const SWEEP_GRACE_MS = 300

export const EXIT = { usage: 2, refused: 75, memory: 137, time: 124, pressure: 74, missing: 127 } as const

/* Set for what runs under a guard, to the guard's pid. */
export const GUARD_ENV = 'LIFEBORN_GUARD'
export const DIR_ENV = 'LIFEBORN_GUARD_DIR'
/* The booking of the guard a run stands in, in GB. */
export const GB_ENV = 'LIFEBORN_GUARD_GB'
export const UNDER_ENV = 'LIFEBORN_GUARD_UNDER'
/* How many guards stand around what one of them started. */
export const DEPTH_ENV = 'LIFEBORN_GUARD_DEPTH'
export const MOST_DEPTH = 3
export const GUARD_DIR = '.cache/life-born/guard'

/* The scripts that start other processes, report a dead one and clean up after it. */
export const RUNNER = /(^|[\s/])(verify|land)\.ts(\s|$)/

export const VERIFY_LIMITS = { gb: 10, time: 5400, wait: 1800, procs: 200 }
/* With --quick or --changed. */
export const SMALL_VERIFY_GB = 8
/* One test process of verify, with what it started. */
export const TEST_PROCESS_GB = 9

export const USAGE = `usage: bun run guard -- [--gb ${DEFAULT_GB}] [--time ${DEFAULT_TIME_S}] [--wait 0] [--procs ${MOST_PROCS}] [--nice ${NICE}] <command...>`

export const gbText = (bytes: number): string => `${(bytes / GIB).toFixed(bytes < GIB ? 2 : 1)} GB`
export const diskOn = (bytes: number, folder?: string): string => `${gbText(bytes)} of disk is free${folder === undefined ? '' : ` on the drive of ${folder}`}`
export const goneText = (folder: string): string => `${folder} cannot be read: is its drive plugged in?`
/* Words before the program that only set it going. */
export const ASIDE_PREFIX = /^(env|nice|nohup|time|-n|\d+|[A-Za-z_]\w*=.*)$/
export const ASIDE_SCRIPTS: ReadonlySet<string> = new Set(['verify', 'land', 'dev', 'preview', 'check', 'typecheck', 'board', 'find'])
export const ASIDE_FILE = /(^|\/)scripts\/(verify|land|check|board|find)\.ts$/
