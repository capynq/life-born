import { DEFAULT_NEBULAE, NEBULAE_LEVELS, type NebulaeLevel } from '../render/cloudLayer'
import { applyArtUnit } from './artUnit'
import { MOTION_SETTINGS, type MotionSetting } from './motion'
import type { KeyValueStorage } from './onboarding'

export const SETTINGS_KEY = 'lifeborn.settings'
export const UI_SCALES: readonly number[] = [1, 1.25, 1.5]
export const DEFAULT_UI_SCALE = 1

export interface Settings {
  uiScale: number
  motion: MotionSetting
  clouds: boolean
  quiet?: boolean
  autosave?: boolean
  nebulae?: NebulaeLevel
  selectGas?: boolean
  /* Story: the buttons of the mouse go and do. Off, the keys are the one way; absent is off. */
  mouseControl?: boolean
  director?: boolean
  tourWorlds?: boolean
}

export const DEFAULT_SETTINGS: Settings = { uiScale: DEFAULT_UI_SCALE, motion: 'auto', clouds: true, quiet: false }

export interface SaveControls {
  autosave: Toggle
  status(): string
  forget(): void
  exportUniverse(): Promise<string>
  openUniverse(): Promise<string>
}

export interface StatsControl {
  get(): boolean
  set(on: boolean): void
}

export type Toggle = StatsControl

const ANCHOR_GAP_PX = 8

export function parseSettings(raw: string | null): Settings {
  if (raw === null) {
    return { ...DEFAULT_SETTINGS }
  }
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>> | null
    return {
      uiScale: UI_SCALES.includes(data?.uiScale as number) ? (data?.uiScale as number) : DEFAULT_UI_SCALE,
      motion: MOTION_SETTINGS.includes(data?.motion as MotionSetting) ? (data?.motion as MotionSetting) : DEFAULT_SETTINGS.motion,
      clouds: typeof data?.clouds === 'boolean' ? data.clouds : DEFAULT_SETTINGS.clouds,
      quiet: typeof data?.quiet === 'boolean' ? data.quiet : DEFAULT_SETTINGS.quiet,
      ...(typeof data?.autosave === 'boolean' ? { autosave: data.autosave } : {}),
      ...(isNebulae(data?.nebulae) && data.nebulae !== DEFAULT_NEBULAE ? { nebulae: data.nebulae } : {}),
      ...(data?.selectGas === true ? { selectGas: true } : {}),
      ...(data?.mouseControl === true ? { mouseControl: true } : {}),
      ...(data?.director === false ? { director: false } : {}),
      ...(data?.tourWorlds === true ? { tourWorlds: true } : {}),
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function loadSettings(store: KeyValueStorage): Settings {
  return parseSettings(store.get(SETTINGS_KEY))
}

export function saveSettings(store: KeyValueStorage, settings: Settings): void {
  store.set(SETTINGS_KEY, JSON.stringify(settings))
}

export function updateSettings(store: KeyValueStorage, patch: Partial<Settings>): Settings {
  const next: Settings = { ...loadSettings(store), ...patch }
  if (next.nebulae === DEFAULT_NEBULAE) {
    delete next.nebulae
  }
  if (next.selectGas !== true) {
    delete next.selectGas
  }
  if (next.mouseControl !== true) {
    delete next.mouseControl
  }
  if (next.director !== false) {
    delete next.director
  }
  if (next.tourWorlds !== true) {
    delete next.tourWorlds
  }
  saveSettings(store, next)
  return next
}

export function nebulaeOf(settings: Settings): NebulaeLevel {
  return settings.nebulae ?? DEFAULT_NEBULAE
}

export function mouseControlOf(settings: Settings): boolean {
  return settings.mouseControl === true
}

export function selectGasOf(settings: Settings): boolean {
  return settings.selectGas === true
}

export function directorOf(settings: Settings): boolean {
  return settings.director !== false
}

export function tourWorldsOf(settings: Settings): boolean {
  return settings.tourWorlds === true
}

function isNebulae(value: unknown): value is NebulaeLevel {
  return NEBULAE_LEVELS.includes(value as NebulaeLevel)
}

export function applyUiScale(root: HTMLElement, scale: number): void {
  root.style.setProperty('--ui-scale', String(scale))
  applyArtUnit(root, scale)
}

export function uiScaleOf(computed: string): number {
  const value = Number.parseFloat(computed)
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_UI_SCALE
}

export function anchorGapPx(scale: number): number {
  return ANCHOR_GAP_PX * scale
}
