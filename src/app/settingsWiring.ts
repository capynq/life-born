import { setTwinkleStill } from '../render/stars'
import type { SavePersistence } from '../save/persist'
import { exportCurrentUniverse, openUniverseFromPicker } from '../save/universeIO'
import { onMotionChange } from '../ui/motion'
import type { KeyValueStorage } from '../ui/onboarding'
import { SettingsPanel, loadSettings, updateSettings, type SaveControls, type Settings } from '../ui/settings'
import type { TipLayer } from '../ui/tooltip'

export interface SettingsDeps {
  ui: HTMLElement
  storage: KeyValueStorage
  tips: TipLayer
  stats: { get(): boolean; set(on: boolean): void }
  quiet: { get(): boolean; set(on: boolean): void }
  saves: Pick<SavePersistence, 'autosaveOn' | 'setAutosave' | 'status' | 'forget' | 'exportNow' | 'store'>
  motion: { bang(reduced: boolean): void; flights(reduced: boolean): void }
  applied(settings: Settings): void
}

export class SettingsUi {
  readonly panel: SettingsPanel
  private readonly storage: KeyValueStorage
  private cloudsOn: boolean

  constructor(deps: SettingsDeps) {
    this.storage = deps.storage
    this.cloudsOn = loadSettings(deps.storage).clouds
    onMotionChange((reduced) => {
      deps.ui.classList.toggle('reduce-motion', reduced)
      deps.motion.bang(reduced)
      deps.motion.flights(reduced)
      setTwinkleStill(reduced)
    })
    const saveControls: SaveControls = {
      autosave: { get: () => deps.saves.autosaveOn, set: (on) => deps.saves.setAutosave(on) },
      status: () => deps.saves.status(),
      forget: () => deps.saves.forget(),
      exportUniverse: () => exportCurrentUniverse(deps.saves),
      openUniverse: () => openUniverseFromPicker(deps.saves),
    }
    this.panel = new SettingsPanel(
      deps.ui,
      deps.storage,
      deps.stats,
      () => deps.ui.querySelector<HTMLElement>('[data-action="settings"]'),
      deps.quiet,
      deps.tips,
      saveControls,
    )
    this.panel.onChange = deps.applied
  }

  get clouds(): boolean {
    return this.cloudsOn
  }

  setClouds(on: boolean): void {
    this.cloudsOn = on
    updateSettings(this.storage, { clouds: on })
  }
}
