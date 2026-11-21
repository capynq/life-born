import { NEBULAE_LEVELS, type NebulaeLevel } from '../render/cloudLayer'
import { element, iconButton, setText } from './dom'
import { MOTION_SETTINGS, setMotionSetting, type MotionSetting } from './motion'
import type { KeyValueStorage } from './onboarding'
import { actionButton, autosaveRow, copyRow, onOffRow, quietRow, row, segments, statusRow, tipButtons, type Segment } from './settingsControls'
import { applyUiScale, directorOf, loadSettings, nebulaeOf, selectGasOf, UI_SCALES, updateSettings, type SaveControls, type Settings, type StatsControl, type Toggle } from './settingsModel'
import { COPY_LINK_HELP, DIRECTOR_HELP, DIRECTOR_TIP, EXPORT_HELP, motionLabel, NEBULAE_HELP, NEBULAE_LABELS, NEBULAE_TIP, OPEN_HELP, SELECT_GAS_HELP, SELECT_GAS_TIP, uiScaleLabel } from './settingsText'
import type { TipLayer } from './tooltip'

const NOTE_HOLD_MS = 2000
const NOTE_FADE_MS = 400
const COPY_NOTE_MS = 1500

export class SettingsPanel {
  private readonly root: HTMLElement
  private readonly store: KeyValueStorage
  private readonly stats: StatsControl
  private readonly anchorFor: () => HTMLElement | null
  private readonly quiet: Toggle | null
  private readonly saves: SaveControls | null
  private readonly tips: TipLayer | null
  private readonly panel: HTMLDivElement
  private readonly note: HTMLDivElement
  private settings: Settings
  private open = false
  private hidden = false
  private anchor: HTMLElement | null = null
  private noteTimers: ReturnType<typeof setTimeout>[] = []
  private copyTimer: ReturnType<typeof setTimeout> | null = null
  onChange: ((settings: Settings) => void) | null = null
  private readonly onPointer = (event: PointerEvent): void => {
    const target = event.target instanceof Node ? event.target : null
    if (target !== null && (this.panel.contains(target) || (this.anchor !== null && this.anchor.contains(target)))) {
      return
    }
    this.close()
  }

  constructor(
    root: HTMLElement,
    store: KeyValueStorage,
    stats: StatsControl,
    anchorFor: () => HTMLElement | null,
    quiet: Toggle | null = null,
    tips: TipLayer | null = null,
    saves: SaveControls | null = null,
  ) {
    this.root = root
    this.store = store
    this.stats = stats
    this.anchorFor = anchorFor
    this.quiet = quiet
    this.saves = saves
    this.tips = tips
    this.settings = loadSettings(store)
    applyUiScale(root, this.settings.uiScale)
    setMotionSetting(this.settings.motion)
    this.panel = element('div', 'panel settings')
    this.panel.setAttribute('role', 'dialog')
    this.panel.setAttribute('aria-label', 'Settings')
    this.panel.hidden = true
    this.note = element('div', 'ui-note', 'U shows UI')
    this.note.hidden = true
    root.append(this.panel, this.note)
  }

  get isOpen(): boolean {
    return this.open
  }

  get uiHidden(): boolean {
    return this.hidden
  }

  get current(): Settings {
    return { ...this.settings }
  }

  toggle(): void {
    if (this.open) {
      this.close()
      return
    }
    this.setHidden(false)
    this.show()
  }

  close(): void {
    if (!this.open) {
      return
    }
    this.open = false
    this.panel.hidden = true
    this.anchor = null
    this.tips?.clear()
    document.removeEventListener('pointerdown', this.onPointer, true)
  }

  setHidden(on: boolean): void {
    if (on === this.hidden) {
      return
    }
    this.hidden = on
    this.close()
    this.root.classList.toggle('ui-hidden', on)
    this.clearNoteTimers()
    this.note.classList.remove('is-fading')
    this.note.hidden = !on
    if (on) {
      this.noteTimers.push(
        setTimeout(() => {
          this.note.classList.add('is-fading')
        }, NOTE_HOLD_MS),
        setTimeout(() => {
          this.note.hidden = true
        }, NOTE_HOLD_MS + NOTE_FADE_MS),
      )
    }
  }

  toggleHidden(): void {
    this.setHidden(!this.hidden)
  }

  refresh(): void {
    if (this.open) {
      this.render()
    }
  }

  private show(): void {
    this.anchor = this.anchorFor()
    this.open = true
    this.render()
    this.panel.hidden = false
    this.position()
    document.addEventListener('pointerdown', this.onPointer, true)
  }

  private position(): void {
    const rect = this.anchor?.getBoundingClientRect()
    if (rect === undefined || rect.width === 0) {
      this.panel.style.right = ''
      return
    }
    this.panel.style.right = `${Math.max(0, window.innerWidth - rect.right)}px`
  }

  private render(): void {
    this.tips?.clear()
    const head = element('div', 'card-head')
    const close = iconButton('close', 'Close settings (Esc)')
    close.addEventListener('click', () => {
      this.close()
    })
    head.append(element('div', 'title', 'SETTINGS'), close)
    const scales = segments(UI_SCALES.map((scale): Segment => [uiScaleLabel(scale), scale === this.settings.uiScale, () => this.setScale(scale)]))
    const motion = segments(MOTION_SETTINGS.map((setting): Segment => [motionLabel(setting), setting === this.settings.motion, () => this.setMotion(setting)]))
    const hide = actionButton('Hide (U)', () => this.setHidden(true))
    const stats = actionButton(this.stats.get() ? 'On (I)' : 'Off (I)', () => this.toggleStats())
    const nebulae = segments(NEBULAE_LEVELS.map((level): Segment => [NEBULAE_LABELS[level], level === nebulaeOf(this.settings), () => this.setNebulae(level)]))
    tipButtons(nebulae, NEBULAE_TIP, this.tips)
    const look = [row('UI scale', scales), row('Nebulae', nebulae, NEBULAE_HELP), row('Hide UI', hide)]
    const comfort = [row('Reduce motion', motion)]
    const quiet = this.quiet
    if (quiet !== null) {
      comfort.push(quietRow(quiet, (on) => this.setQuiet(quiet, on), this.tips))
    }
    comfort.push(onOffRow('Idle tour', directorOf(this.settings), (on) => this.setSetting({ director: on }), DIRECTOR_TIP, DIRECTOR_HELP, this.tips))
    const saves = this.saves
    const saveRows = saves !== null ? [autosaveRow(saves, (on) => this.setAutosave(saves, on), () => this.forgetSaves(saves), this.tips), row('Export universe', statusRow('Export', () => saves.exportUniverse()), EXPORT_HELP), row('Open universe', statusRow('Open…', () => saves.openUniverse()), OPEN_HELP)] : []
    const advanced = [
      onOffRow('Select gas clouds', selectGasOf(this.settings), (on) => this.setSetting({ selectGas: on }), SELECT_GAS_TIP, SELECT_GAS_HELP, this.tips),
      row('Stats', stats),
    ]
    this.panel.replaceChildren(
      head,
      ...this.group('Look', look),
      ...this.group('Comfort', comfort),
      ...this.group('Saves', [...saveRows, row('Copy link', copyRow((status) => this.copyLink(status)), COPY_LINK_HELP)]),
      ...this.group('Advanced', advanced),
    )
  }

  private group(title: string, rows: HTMLElement[]): HTMLElement[] {
    return [element('div', 'settings-group', title), ...rows]
  }

  private setSetting(patch: Partial<Settings>): void {
    this.settings = updateSettings(this.store, patch)
    this.onChange?.(this.current)
    this.render()
  }

  private setQuiet(quiet: Toggle, on: boolean): void {
    quiet.set(on)
    this.render()
  }

  private setAutosave(saves: SaveControls, on: boolean): void {
    saves.autosave.set(on)
    this.render()
  }

  private forgetSaves(saves: SaveControls): void {
    saves.forget()
    this.render()
  }

  private setScale(scale: number): void {
    this.settings = updateSettings(this.store, { uiScale: scale })
    applyUiScale(this.root, scale)
    this.render()
  }

  private setNebulae(level: NebulaeLevel): void {
    this.settings = updateSettings(this.store, { nebulae: level })
    this.onChange?.(this.current)
    this.render()
  }

  private setMotion(motion: MotionSetting): void {
    this.settings = updateSettings(this.store, { motion })
    setMotionSetting(motion)
    this.render()
  }

  private toggleStats(): void {
    this.stats.set(!this.stats.get())
    this.render()
  }

  private copyLink(status: HTMLElement): void {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined
    const report = (text: string): void => {
      setText(status, text)
      if (this.copyTimer !== null) {
        clearTimeout(this.copyTimer)
      }
      this.copyTimer = setTimeout(() => {
        setText(status, '')
        this.copyTimer = null
      }, COPY_NOTE_MS)
    }
    if (clipboard === undefined) {
      report('Copy failed')
      return
    }
    clipboard.writeText(location.href).then(
      () => {
        report('Link copied')
      },
      () => {
        report('Copy failed')
      },
    )
  }

  private clearNoteTimers(): void {
    for (const timer of this.noteTimers) {
      clearTimeout(timer)
    }
    this.noteTimers = []
  }
}
