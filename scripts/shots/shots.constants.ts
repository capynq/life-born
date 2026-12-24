import { Kind } from '../../src/sim/bodies'

export const USAGE = 'bun run scripts/shots.ts <plan.json> [--before <commit or folder>] --out <dir>'

export const WINDOW: readonly [number, number] = [1440, 900]
export const PORT_FROM = 5200
export const PORT_TO = 5299
export const HOST = '127.0.0.1'
export const VITE_CONFIG = 'scripts/vite.fonts.mjs'
export const TREE_PARTS: readonly string[] = ['src', 'public', 'index.html', 'package.json', 'tsconfig.json', 'vite.config.ts']
export const OPEN_WAIT_MS = 30000
export const VITE_BOOT_MS = 60000
export const PAGE_QUERY = '/?threads=2&resume=0&director=0'

export const LOCK_DEFAULT = 'out/browser.lock'
export const LOCK_WAIT_MS = 600000
export const LOCK_POLL_MS = 2000
export const LOCK_SAY_MS = 30000
export const STALE_AGE_MS = 90000
export const STALE_RECHECK_MS = 15000
export const HEADLESS_PATTERN = 'MacOS/Google Chrome .*--headless'
export const LOCK_TOUCH_MS = 20000

/* A turn starts no new picture past the soft time and is cut at the hard one. */
export const TURN_SOFT_MS = 75000
export const TURN_HARD_MS = 125000
export const BETWEEN_TURNS_MS = 4000
export const TRIES = 2
export const RELOAD_TRIES = 3
export const EXIT_NO_LOCK = 3
export const EXIT_NO_BROWSER = 4

export const SHEET_FILE = 'sheet.png'
/* A shot of one of these names would write over a file of the tool's own. */
export const RESERVED_NAMES: readonly string[] = ['sheet']
export const SIDE_SUFFIXES: readonly string[] = ['', '.before']
export const SHEET_MAX_PX = 5990
export const THUMB_WIDTH = 480
export const THUMB_SHRINK = 0.85
export const LABEL_HEIGHT = 20
export const GAP = 6

export const GIF_MAX_BYTES = 8 * 1024 * 1024
export const GIF_WIDTHS: readonly number[] = [960, 720, 560, 440, 340, 260]
export const GIF_STEPS: readonly number[] = [1, 2, 4]
export const FILM_MAX_SECONDS = 30
export const FILM_MAX_FRAMES = 240

export const SETTINGS_KEY = 'lifeborn.settings'
export const UI_SCALES: readonly number[] = [1, 1.25, 1.5]
export const NEBULAE: readonly string[] = ['off', 'low', 'normal', 'vivid']
export const WORLD_VIEWS: readonly string[] = ['natural', 'countries', 'cities']

export const BODY_KINDS: Readonly<Record<string, number>> = {
  star: Kind.Star,
  hole: Kind.BlackHole,
  neutron: Kind.NeutronStar,
  dwarf: Kind.WhiteDwarf,
  rogue: Kind.Planet,
  comet: Kind.Comet,
}
export const SUBJECT_KINDS: readonly string[] = ['galaxy', 'home', 'planet', 'moon', 'binary', ...Object.keys(BODY_KINDS)]

export const HIDE_CSS = '.toasts, .hint, .dark-skip, .title-card, .speed-pill, .tooltip { visibility: hidden !important; } #ui * { transition: none !important; animation: none !important; caret-color: transparent !important; }'
export const BARE_CSS = '#ui { opacity: 0 !important; }'
export const BLANK_PIXELS = 16
export const SETTLE_MS = 1200
export const BAKE_WAIT_MS = 8000
export const BAKE_QUIET_MS = 500
export const BAKE_STALE_MS = 500
export const WORLD_WAIT_MS = 60000
export const FILM_WALL_MS = 60000

export const PAGE_MODULES = {
  codec: '/src/save/universeFile.ts',
  scene: '/src/render/scene.ts',
  track: '/src/render/galaxyFormTrack.ts',
  close: '/src/app/closeUp.ts',
  ground: '/src/render/relief/groundView.ts', baker: '/src/render/galaxyBake.ts',
  book: '/src/names/book.ts',
  view: '/src/render/closeup.ts',
} as const
