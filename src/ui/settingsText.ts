import type { NebulaeLevel } from '../render/cloudLayer'
import type { MotionSetting } from './motion'

export const QUIET_TIP = 'Quiet · Q hides pop-ups; the event log keeps recording and the title cards still show'
export const FORGET_LABEL = 'Forget saved universes'
export const FORGET_ARMED_LABEL = 'Forget all? Click again'
export const AUTOSAVE_TIP = 'Autosave keeps this universe in this browser, so it can be picked up again on your next visit'
export const NEBULAE_TIP = 'Nebulae · how strong the see-through haze of gas and nebulae is; stars and systems always show through'
export const NEBULAE_LABELS: Record<NebulaeLevel, string> = { off: 'Off', low: 'Low', normal: 'Normal', vivid: 'Vivid' }
export const SELECT_GAS_TIP = 'Select gas clouds · off, gas clouds cannot be hovered or clicked and clicks pass through to what is beneath; on, they can be hovered and selected'

const SCALE_LABELS: ReadonlyMap<number, string> = new Map<number, string>([
  [1, '1×'],
  [1.25, '1.25×'],
  [1.5, '1.5×'],
])
const MOTION_LABELS: Record<MotionSetting, string> = { auto: 'System', on: 'Yes', off: 'No' }

export const NEBULAE_HELP = 'How strong the see-through haze of gas and nebulae looks'
export const SELECT_GAS_HELP = 'On lets you hover and click gas clouds; off lets clicks pass through them'
export const COPY_LINK_HELP = 'Copies a link that reopens this exact universe'
export const EXPORT_HELP = 'Downloads this universe as one file, to open in any browser'
export const OPEN_HELP = 'Opens a universe file as a saved universe of its own'
export const DIRECTOR_TIP = 'Idle tour · after 30 s with no input the view flies to galaxies and habitable worlds on its own; any input takes over'
export const DIRECTOR_HELP = 'Off keeps the view still while nothing happens'

export function uiScaleLabel(scale: number): string {
  return SCALE_LABELS.get(scale) ?? `${scale}×`
}

export function motionLabel(setting: MotionSetting): string {
  return MOTION_LABELS[setting]
}
