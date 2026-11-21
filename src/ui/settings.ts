import { DEFAULT_NEBULAE, NEBULAE_LEVELS, type NebulaeLevel } from '../render/cloudLayer'
import { element, iconButton, setText } from './dom'
import { MOTION_SETTINGS, setMotionSetting, type MotionSetting } from './motion'
import type { KeyValueStorage } from './onboarding'
import { attachElementTip, type TipLayer } from './tooltip'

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
  director?: boolean
}

export const DEFAULT_SETTINGS: Settings = { uiScale: DEFAULT_UI_SCALE, motion: 'auto', clouds: true, quiet: false }

export interface SaveControls {
  autosave: Toggle
  status(): string
  forget(): void
}

export interface StatsControl {
  get(): boolean
  set(on: boolean): void
}

export type Toggle = StatsControl

const QUIET_TIP = 'Quiet · Q hides pop-ups; the event log keeps recording and the title cards still show'
const FORGET_LABEL = 'Forget saved universes'
const FORGET_ARMED_LABEL = 'Forget all? Click again'
const FORGET_ARM_MS = 4000
const AUTOSAVE_TIP = 'Autosave keeps this universe in this browser, so it can be picked up again on your next visit'
const NEBULAE_TIP = 'Nebulae · how strong the see-through haze of gas and nebulae is; stars and systems always show through'
const NEBULAE_LABELS: Record<NebulaeLevel, string> = { off: 'Off', low: 'Low', normal: 'Normal', vivid: 'Vivid' }
const SELECT_GAS_TIP = 'Select gas clouds · off, gas clouds cannot be hovered or clicked and clicks pass through to what is beneath; on, they can be hovered and selected'

const SCALE_LABELS: ReadonlyMap<number, string> = new Map<number, string>([
  [1, '1×'],
  [1.25, '1.25×'],
  [1.5, '1.5×'],
])
const MOTION_LABELS: Record<MotionSetting, string> = { auto: 'System', on: 'Yes', off: 'No' }
const NEBULAE_HELP = 'How strong the see-through haze of gas and nebulae looks'
const SELECT_GAS_HELP = 'On lets you hover and click gas clouds; off lets clicks pass through them'
const COPY_LINK_HELP = 'Copies a link that reopens this exact universe'
const DIRECTOR_TIP = 'Idle tour · after 30 s with no input the view flies to galaxies and habitable worlds on its own; any input takes over'
const DIRECTOR_HELP = 'Off keeps the view still while nothing happens'
const NOTE_HOLD_MS = 2000
const NOTE_FADE_MS = 400
const COPY_NOTE_MS = 1500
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
      ...(data?.director === false ? { director: false } : {}),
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
  if (next.director !== false) {
    delete next.director
  }
  saveSettings(store, next)
  return next
}

export function nebulaeOf(settings: Settings): NebulaeLevel {
  return settings.nebulae ?? DEFAULT_NEBULAE
}

export function selectGasOf(settings: Settings): boolean {
  return settings.selectGas === true
}

export function directorOf(settings: Settings): boolean {
  return settings.director !== false
}

function isNebulae(value: unknown): value is NebulaeLevel {
  return NEBULAE_LEVELS.includes(value as NebulaeLevel)
}

export function uiScaleLabel(scale: number): string {
  return SCALE_LABELS.get(scale) ?? `${scale}×`
}

export function motionLabel(setting: MotionSetting): string {
  return MOTION_LABELS[setting]
}

export function applyUiScale(root: HTMLElement, scale: number): void {
  root.style.setProperty('--ui-scale', String(scale))
}

export function uiScaleOf(computed: string): number {
  const value = Number.parseFloat(computed)
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_UI_SCALE
}

export function anchorGapPx(scale: number): number {
  return ANCHOR_GAP_PX * scale
}

type Segment = [string, boolean, () => void]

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
    const scales = this.segments(UI_SCALES.map((scale): Segment => [uiScaleLabel(scale), scale === this.settings.uiScale, () => this.setScale(scale)]))
    const motion = this.segments(MOTION_SETTINGS.map((setting): Segment => [motionLabel(setting), setting === this.settings.motion, () => this.setMotion(setting)]))
    const hide = this.actionButton('Hide (U)', () => this.setHidden(true))
    const stats = this.actionButton(this.stats.get() ? 'On (I)' : 'Off (I)', () => this.toggleStats())
    const nebulae = this.segments(NEBULAE_LEVELS.map((level): Segment => [NEBULAE_LABELS[level], level === nebulaeOf(this.settings), () => this.setNebulae(level)]))
    for (const button of nebulae.querySelectorAll<HTMLElement>('button')) {
      button.dataset.tip = NEBULAE_TIP
      if (this.tips !== null) {
        attachElementTip(this.tips, button)
      }
    }
    const look = [this.row('UI scale', scales), this.row('Nebulae', nebulae, NEBULAE_HELP), this.row('Hide UI', hide)]
    const comfort = [this.row('Reduce motion', motion)]
    if (this.quiet !== null) {
      comfort.push(this.quietRow(this.quiet))
    }
    comfort.push(this.onOffRow('Idle tour', directorOf(this.settings), (on) => this.setSetting({ director: on }), DIRECTOR_TIP, DIRECTOR_HELP))
    const saves = this.saves !== null ? [this.autosaveRow(this.saves)] : []
    const advanced = [this.onOffRow('Select gas clouds', selectGasOf(this.settings), (on) => this.setSetting({ selectGas: on }), SELECT_GAS_TIP, SELECT_GAS_HELP), this.row('Stats', stats)]
    this.panel.replaceChildren(
      head,
      ...this.group('Look', look),
      ...this.group('Comfort', comfort),
      ...this.group('Saves', [...saves, this.row('Copy link', this.copyRow(), COPY_LINK_HELP)]),
      ...this.group('Advanced', advanced),
    )
  }

  private group(title: string, rows: HTMLElement[]): HTMLElement[] {
    return [element('div', 'settings-group', title), ...rows]
  }

  private autosaveRow(saves: SaveControls): HTMLElement {
    const on = saves.autosave.get()
    const group = this.segments([
      ['Off', !on, () => this.setAutosave(saves, false)],
      ['On', on, () => this.setAutosave(saves, true)],
    ])
    for (const button of group.querySelectorAll<HTMLElement>('button')) {
      button.dataset.tip = AUTOSAVE_TIP
      if (this.tips !== null) {
        attachElementTip(this.tips, button)
      }
    }
    const wrap = element('div', 'settings-save')
    wrap.append(this.row('Autosave', group), element('div', 'settings-note', saves.status()))
    const forget = element('button', 'btn-text', FORGET_LABEL)
    forget.type = 'button'
    let armed: number | null = null
    forget.addEventListener('click', () => {
      if (armed === null) {
        forget.textContent = FORGET_ARMED_LABEL
        armed = window.setTimeout(() => {
          armed = null
          forget.textContent = FORGET_LABEL
        }, FORGET_ARM_MS)
        return
      }
      window.clearTimeout(armed)
      saves.forget()
      this.render()
    })
    wrap.append(forget)
    return wrap
  }

  private setAutosave(saves: SaveControls, on: boolean): void {
    saves.autosave.set(on)
    this.render()
  }

  private row(label: string, control: HTMLElement, help?: string): HTMLElement {
    const wrap = element('div', 'settings-row')
    const holder = element('div', 'settings-seg')
    holder.append(control)
    wrap.append(element('div', 'settings-label', label), holder)
    if (help !== undefined) {
      wrap.append(element('div', 'settings-help', help))
    }
    return wrap
  }

  private onOffRow(label: string, on: boolean, set: (value: boolean) => void, tip: string, help: string): HTMLElement {
    const group = this.segments([
      ['Off', !on, () => set(false)],
      ['On', on, () => set(true)],
    ])
    if (this.tips !== null) {
      for (const button of group.querySelectorAll<HTMLElement>('button')) {
        button.dataset.tip = tip
        attachElementTip(this.tips, button)
      }
    }
    return this.row(label, group, help)
  }

  private setSetting(patch: Partial<Settings>): void {
    this.settings = updateSettings(this.store, patch)
    this.onChange?.(this.current)
    this.render()
  }

  private quietRow(quiet: Toggle): HTMLElement {
    const on = quiet.get()
    const group = this.segments([
      ['Off', !on, () => this.setQuiet(quiet, false)],
      ['On (Q)', on, () => this.setQuiet(quiet, true)],
    ])
    if (this.tips !== null) {
      for (const button of group.querySelectorAll<HTMLElement>('button')) {
        button.dataset.tip = QUIET_TIP
        attachElementTip(this.tips, button)
      }
    }
    return this.row('Quiet · no pop-ups', group)
  }

  private setQuiet(quiet: Toggle, on: boolean): void {
    quiet.set(on)
    this.render()
  }

  private segments(items: Segment[]): HTMLElement {
    const group = element('div', 'settings-seg')
    for (const [text, pressed, action] of items) {
      const button = element('button', 'btn', text)
      button.type = 'button'
      button.setAttribute('aria-pressed', String(pressed))
      button.addEventListener('click', action)
      group.append(button)
    }
    return group
  }

  private actionButton(text: string, action: () => void): HTMLElement {
    const button = element('button', 'btn', text)
    button.type = 'button'
    button.addEventListener('click', action)
    return button
  }

  private copyRow(): HTMLElement {
    const group = element('div', 'settings-seg')
    const status = element('span', 'settings-copy')
    group.append(
      this.actionButton('Copy', () => {
        this.copyLink(status)
      }),
      status,
    )
    return group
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
