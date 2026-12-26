import { NEBULAE_LEVELS, type NebulaeLevel } from '../render/cloudLayer'
import { CLOSE_TIP } from './actions'
import { element, iconButton } from './dom'
import { guideButton } from './guideButton'
import { inGuide } from './guideZone'
import { MOTION_SETTINGS, setMotionSetting, type MotionSetting } from './motion'
import type { KeyValueStorage } from './onboarding'
import { HAZE_PICTURES, NOTE_FADE_MS, NOTE_HOLD_MS } from './settings.constants'
import { settingsChoice } from './settingsChoice'
import { settingsGroup } from './settingsGroup'
import { settingsKey } from './settingsKey'
import { applyUiScale, directorOf, loadSettings, mouseControlOf, nebulaeOf, selectGasOf, tourWorldsOf, UI_SCALES, updateSettings, type SaveControls, type Settings, type StatsControl, type Toggle } from './settingsModel'
import { settingsRow } from './settingsRow'
import { SettingsSaves } from './settingsSaves'
import { settingsSwitch } from './settingsSwitch'
import { HIDDEN_NOTE, motionLabel, NEBULAE_LABELS, nebulaeTip, SETTING_KEYS, SETTING_LABELS, SETTING_TIPS, SETTINGS_TITLE, uiScaleLabel } from './settingsText'
import { attachElementTip, type TipLayer } from './tooltip'

/* The settings (LB-135): a low window on the bottom bar in four columns, so every setting is in sight at once; it stands where the card stands, which steps aside while it is open (settings.css). */

export class SettingsPanel {
  private readonly root: HTMLElement
  private readonly store: KeyValueStorage
  private readonly stats: StatsControl
  private readonly anchorFor: () => HTMLElement | null
  private readonly quiet: Toggle | null
  private readonly saves: SettingsSaves | null
  private readonly tips: TipLayer | null
  private readonly panel: HTMLDivElement
  private readonly note: HTMLDivElement
  private settings: Settings
  private open = false
  private hidden = false
  private anchor: HTMLElement | null = null
  private noteTimers: ReturnType<typeof setTimeout>[] = []
  onChange: ((settings: Settings) => void) | null = null
  private readonly onPointer = (event: PointerEvent): void => {
    const target = event.target instanceof Node ? event.target : null
    if (inGuide(event.target) || (target !== null && (this.panel.contains(target) || (this.anchor !== null && this.anchor.contains(target))))) {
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
    this.saves = saves === null ? null : new SettingsSaves(saves, tips, () => this.refresh())
    this.tips = tips
    this.settings = loadSettings(store)
    applyUiScale(root, this.settings.uiScale)
    setMotionSetting(this.settings.motion)
    this.panel = element('div', 'panel settings')
    this.panel.setAttribute('role', 'dialog')
    this.panel.setAttribute('aria-label', SETTINGS_TITLE)
    this.panel.hidden = true
    this.note = element('div', 'ui-note', HIDDEN_NOTE)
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
    this.light(false)
    this.anchor = null
    this.saves?.close()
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
    this.light(true)
    this.render()
    this.panel.hidden = false
    document.addEventListener('pointerdown', this.onPointer, true)
  }

  /* The bar's gear stays lit while its window is open. */
  private light(on: boolean): void {
    this.anchor?.classList.toggle('is-open', on)
    this.anchor?.setAttribute('aria-expanded', String(on))
  }

  private render(): void {
    const active = document.activeElement
    const held = active instanceof HTMLElement && this.panel.contains(active) ? active.dataset.setting : undefined
    this.tips?.clear()
    const head = element('div', 'panel-head')
    const close = iconButton('close', CLOSE_TIP)
    close.dataset.tip = CLOSE_TIP
    if (this.tips !== null) {
      attachElementTip(this.tips, close)
    }
    close.addEventListener('click', () => this.close())
    head.append(element('div', 'title', SETTINGS_TITLE), close)
    const columns = element('div', 'settings-columns')
    columns.append(settingsGroup('look', this.look()), settingsGroup('comfort', this.comfort()), settingsGroup('saves', this.saves?.rows() ?? []), settingsGroup('advanced', this.advanced()))
    const top = this.panel.querySelector('.settings-body')?.scrollTop ?? 0
    const body = element('div', 'settings-body')
    body.append(head, columns)
    this.panel.replaceChildren(body, guideButton('settings', true))
    body.scrollTop = top
    if (held !== undefined) {
      this.panel.querySelector<HTMLElement>(`[data-setting="${held}"]`)?.focus({ preventScroll: true })
    }
  }

  private look(): HTMLElement[] {
    const { tips, settings } = this
    const scales = settingsChoice('scale', UI_SCALES.map((scale) => ({ text: uiScaleLabel(scale), on: scale === settings.uiScale, pick: () => this.setScale(scale) })), tips)
    const nebulae = settingsChoice(
      'nebulae',
      NEBULAE_LEVELS.map((level) => ({ text: NEBULAE_LABELS[level], on: level === nebulaeOf(settings), pick: () => this.setNebulae(level), picture: HAZE_PICTURES[level], tip: nebulaeTip(level) })),
      tips,
    )
    const hide = settingsKey({ name: 'hide', icon: 'hide', tip: SETTING_TIPS.hide, run: () => this.setHidden(true), tips })
    return [
      settingsRow({ id: 'scale', label: SETTING_LABELS.uiScale, tip: SETTING_TIPS.uiScale, control: scales, tips }),
      settingsRow({ id: 'nebulae', label: SETTING_LABELS.nebulae, tip: SETTING_TIPS.nebulae, control: nebulae, tips }),
      settingsRow({ id: 'hide', label: SETTING_LABELS.hide, tip: SETTING_TIPS.hide, control: hide, hint: SETTING_KEYS.hide, tips }),
    ]
  }

  private comfort(): HTMLElement[] {
    const { tips, settings, quiet } = this
    const motion = settingsChoice('motion', MOTION_SETTINGS.map((setting) => ({ text: motionLabel(setting), on: setting === settings.motion, pick: () => this.setMotion(setting) })), tips)
    return [
      settingsRow({ id: 'motion', label: SETTING_LABELS.motion, tip: SETTING_TIPS.motion, control: motion, tips }),
      ...(quiet === null ? [] : [this.onOff('quiet', quiet.get(), (on) => this.turn(quiet, on))]),
      this.onOff('director', directorOf(settings), (on) => this.setSetting({ director: on })),
      this.onOff('tourWorlds', tourWorldsOf(settings), (on) => this.setSetting({ tourWorlds: on })),
      this.onOff('mouseControl', mouseControlOf(settings), (on) => this.setSetting({ mouseControl: on })),
    ]
  }

  private advanced(): HTMLElement[] {
    return [this.onOff('selectGas', selectGasOf(this.settings), (on) => this.setSetting({ selectGas: on })), this.onOff('stats', this.stats.get(), (on) => this.turn(this.stats, on))]
  }

  private onOff(name: 'quiet' | 'director' | 'tourWorlds' | 'selectGas' | 'mouseControl' | 'stats', on: boolean, set: (on: boolean) => void): HTMLElement {
    const hint = name === 'quiet' || name === 'stats' ? SETTING_KEYS[name] : undefined
    return settingsRow({ id: name, label: SETTING_LABELS[name], tip: SETTING_TIPS[name], control: settingsSwitch(name, on, set), hint, tips: this.tips })
  }

  private setSetting(patch: Partial<Settings>): void {
    this.settings = updateSettings(this.store, patch)
    this.onChange?.(this.current)
    this.render()
  }

  private turn(toggle: Toggle, on: boolean): void {
    toggle.set(on)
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

  private clearNoteTimers(): void {
    for (const timer of this.noteTimers) {
      clearTimeout(timer)
    }
    this.noteTimers = []
  }
}
