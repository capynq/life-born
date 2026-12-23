import { element, setText } from './dom'
import { FORGET_ARM_MS } from './settings.constants'
import { settingsKey } from './settingsKey'
import type { SaveControls } from './settingsModel'
import { settingsRow } from './settingsRow'
import { settingsSwitch } from './settingsSwitch'
import { FAILED_NOTE, savedNote, savedShort, SETTING_LABELS, SETTING_TIPS, WORKING_NOTE } from './settingsText'
import type { TipLayer } from './tooltip'

/* The saves column of the settings (LB-135): autosave, a universe out to a file or in from one, and forgetting what is kept, which asks for a second click. The last line says how a file went; it outlives a redraw of the window and goes when the window closes. */
export class SettingsSaves {
  private readonly note = element('div', 'settings-note')
  private said = ''
  private armed: ReturnType<typeof setTimeout> | null = null

  constructor(
    private readonly saves: SaveControls,
    private readonly tips: TipLayer | null,
    private readonly redraw: () => void,
  ) {
    this.note.setAttribute('role', 'status')
  }

  rows(): HTMLElement[] {
    const { saves, tips } = this
    const status = saves.status()
    const autosave = settingsSwitch('autosave', saves.autosave.get(), (on) => {
      saves.autosave.set(on)
      this.redraw()
    })
    const files = element('div', 'settings-files')
    files.append(
      settingsKey({ name: 'export', icon: 'export', words: SETTING_LABELS.export, tip: SETTING_TIPS.export, run: () => this.run(() => saves.exportUniverse()), tips }),
      settingsKey({ name: 'open', icon: 'open', words: SETTING_LABELS.open, tip: SETTING_TIPS.open, run: () => this.run(() => saves.openUniverse()), tips }),
    )
    const forget = settingsKey({ name: 'forget', icon: 'bin', tip: SETTING_TIPS.forget, run: () => this.forget(), tips })
    const forgetRow = settingsRow({ id: 'forget', label: this.armed === null ? SETTING_LABELS.forget : SETTING_LABELS.forgetArmed, tip: SETTING_TIPS.forget, control: forget, tips })
    forgetRow.classList.toggle('is-armed', this.armed !== null)
    setText(this.note, this.said === '' ? savedNote(status) : this.said)
    return [settingsRow({ id: 'autosave', label: SETTING_LABELS.autosave, tip: SETTING_TIPS.autosave, control: autosave, hint: savedShort(status), tips }), files, forgetRow, this.note]
  }

  close(): void {
    this.said = ''
    this.disarm()
  }

  private run(work: () => Promise<string>): void {
    this.tell(WORKING_NOTE)
    work().then(
      (text) => this.tell(text),
      () => this.tell(FAILED_NOTE),
    )
  }

  private tell(text: string): void {
    this.said = text
    setText(this.note, text)
  }

  private forget(): void {
    if (this.armed === null) {
      this.armed = setTimeout(() => {
        this.disarm()
        this.redraw()
      }, FORGET_ARM_MS)
    } else {
      this.disarm()
      this.saves.forget()
    }
    this.redraw()
  }

  private disarm(): void {
    if (this.armed !== null) {
      clearTimeout(this.armed)
      this.armed = null
    }
  }
}
