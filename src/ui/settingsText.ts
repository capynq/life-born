import type { NebulaeLevel } from '../render/cloudLayer'
import type { MotionSetting } from './motion'

/* The words of the settings window (LB-135): a short label a row, and one tip that says what it does, shown on hover and read out with the control. */

export const SETTINGS_TITLE = 'Settings'
export const SETTINGS_GROUPS = { look: 'Look', comfort: 'Comfort', saves: 'Saves', advanced: 'Advanced' } as const
export const HIDDEN_NOTE = 'U shows UI'

export const SETTING_LABELS = {
  uiScale: 'UI scale',
  nebulae: 'Nebulae',
  hide: 'Hide UI',
  motion: 'Reduce motion',
  quiet: 'Quiet mode',
  director: 'Idle tour',
  tourWorlds: 'Tour worlds',
  autosave: 'Autosave',
  export: 'Export',
  open: 'Open…',
  forget: 'Forget saved',
  forgetArmed: 'Click again',
  selectGas: 'Select gas clouds',
  mouseControl: 'Mouse control',
  stats: 'Stats',
} as const

export const SETTING_KEYS = { hide: 'U', quiet: 'Q', stats: 'I' } as const

export const SETTING_TIPS = {
  uiScale: 'UI scale · how big the windows and their words are',
  nebulae: 'Nebulae · how strong the see-through haze of gas clouds and the nebulae of dead stars is · stars and systems always show through · Off clears a nebula away in seconds',
  hide: 'Hide UI (U) · leaves only the universe on screen · U brings the windows back',
  motion: 'Reduce motion · calms flights, flashes and drifting clouds · System follows your computer’s own setting',
  quiet: 'Quiet mode (Q) · hides pop-ups · Story keeps recording and the title cards still show',
  director: 'Idle tour · after 30 s with no input the view flies to galaxies and dying stars on its own · move the mouse or press a key to take over · off keeps the view still',
  tourWorlds: 'Tour worlds · on, the idle tour also visits worlds and civilisations, saved ones first · off, it keeps to galaxies and dying stars',
  autosave: 'Autosave keeps this universe in this browser, so it can be picked up again on your next visit',
  export: 'Downloads this universe as one file, to open in any browser',
  open: 'Opens a universe file as a saved universe of its own',
  forget: 'Forget saved universes · clears every universe kept in this browser · asks for a second click first',
  mouseControl: 'Mouse control · Story · off, the keys are the one way to go and do · on, clicks go and do as well',
  selectGas: 'Select gas clouds · on, they can be hovered and selected · off, clicks pass through them to what is beneath',
  stats: 'Stats (I) · frame rate and body counts under the age',
} as const

export const NEBULAE_LABELS: Record<NebulaeLevel, string> = { off: 'Off', low: 'Low', normal: 'Normal', vivid: 'Vivid' }

export function nebulaeTip(level: NebulaeLevel): string {
  return SETTING_TIPS.nebulae.replace(SETTING_LABELS.nebulae, `${SETTING_LABELS.nebulae}: ${NEBULAE_LABELS[level]}`)
}

export const WORKING_NOTE = 'Working…'
export const FAILED_NOTE = 'Failed'

const SCALE_LABELS: ReadonlyMap<number, string> = new Map<number, string>([
  [1, '1×'],
  [1.25, '1.25×'],
  [1.5, '1.5×'],
])
const MOTION_LABELS: Record<MotionSetting, string> = { auto: 'System', on: 'Yes', off: 'No' }

export function uiScaleLabel(scale: number): string {
  return SCALE_LABELS.get(scale) ?? `${scale}×`
}

export function motionLabel(setting: MotionSetting): string {
  return MOTION_LABELS[setting]
}

const MINUTE_FROM_S = 100

/* The autosave's state beside its switch, in as few letters as say it: how long ago it saved. The switch itself says on and off. */
export function savedShort(status: string): string {
  const ago = /(\d+) s ago/.exec(status)
  if (ago !== null) {
    const s = Number(ago[1])
    return s < MINUTE_FROM_S ? `${s} s ago` : `${Math.round(s / 60)} min ago`
  }
  return status.includes('not saved') ? 'not yet' : ''
}

/* What does not fit beside the switch: a browser that cannot save. */
export function savedNote(status: string): string {
  return status.startsWith('unavailable') ? `Saving is ${status}` : ''
}
