import type { KeyValueStorage } from '../ui/onboarding'
import { loadSettings, selectGasOf, updateSettings, type Settings } from '../ui/settings'


export interface PageFlagsPort {
  refreshSettings(): void
  hint(text: string): void | (() => void)
}

/* The few switches of the page that no single controller owns: quiet mode, picking gas giants, the dark matter view, and the once-only hint that shows the way back out of a dive. */
export class PageFlags {
  private quietOn: boolean
  private gasOn: boolean
  private darkOn = false
  private readonly storage: KeyValueStorage
  private readonly port: PageFlagsPort

  constructor(storage: KeyValueStorage, port: PageFlagsPort) {
    this.storage = storage
    this.port = port
    this.quietOn = loadSettings(storage).quiet === true
    this.gasOn = selectGasOf(loadSettings(storage))
  }

  get quiet(): boolean {
    return this.quietOn
  }

  get selectGas(): boolean {
    return this.gasOn
  }

  get darkMatter(): boolean {
    return this.darkOn
  }

  setQuiet(on: boolean): void {
    this.quietOn = on
    updateSettings(this.storage, { quiet: on })
    this.port.refreshSettings()
    this.port.hint(on ? 'Quiet mode on · pop-ups hidden, Story keeps recording · Q brings them back' : 'Pop-ups back')
  }

  toggleDarkMatter(): void {
    this.darkOn = !this.darkOn
  }

  applySettings(settings: Settings): void {
    this.gasOn = selectGasOf(settings)
  }

  hintUnlessQuiet(text: string): void | (() => void) {
    if (!this.quietOn) {
      return this.port.hint(text)
    }
  }
}
