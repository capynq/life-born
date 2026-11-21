import { ACTION_LABELS, type Action } from './actions'
import { element, iconButton, setText } from './dom'
import { iconSvg, type IconName } from './icons'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { DEFAULT_SPEED, MAX_SPEED, MIN_SPEED, SPEED_LADDER, snapToRung } from '../speedLadder'
import { ENDED_LINE } from './hud'

export interface ControlState {
  speed: number
  effective: number
  lagging: boolean
  paused: boolean
  darkMatter: boolean
  planetOverlay: boolean
  canSlower: boolean
  canFaster: boolean
  canDive: boolean
  canNext: boolean
  ended?: boolean
  calendarOpen?: boolean
  dormant?: boolean
}

const NO_HABITABLE_TIP = 'No habitable worlds yet'
const SLOWEST_TIP = 'Already at the slowest speed'
const FASTEST_TIP = 'Already at the fastest speed'
const AT_ONE_TIP = 'Already at 1x'
const DIVE_BLOCKED_TIP = 'Select a star with planets first'
const ENDED_TIP = ENDED_LINE
const THUMB_PX = 8
const FRACTION_LABELS: ReadonlyMap<number, string> = new Map<number, string>([
  [0.25, '¼x'],
  [0.5, '½x'],
])

export function rungIndex(rate: number): number {
  return SPEED_LADDER.indexOf(snapToRung(rate))
}

export function rateAtIndex(index: number): number {
  const clamped = Math.min(SPEED_LADDER.length - 1, Math.max(0, Math.round(index)))
  return SPEED_LADDER[clamped]
}

export function rateFraction(rate: number): number {
  if (rate <= 0) {
    return 0
  }
  const low = Math.log2(MIN_SPEED)
  const high = Math.log2(MAX_SPEED)
  return Math.min(1, Math.max(0, (Math.log2(rate) - low) / (high - low)))
}

export function resetDisabled(rate: number): boolean {
  return rate === DEFAULT_SPEED
}

export function rateLabel(rate: number): string {
  const named = FRACTION_LABELS.get(rate)
  if (named !== undefined) {
    return named
  }
  const shown = rate >= 10 ? Math.round(rate) : Math.round(rate * 10) / 10
  return `${shown}x`
}

export function sliderValueText(rate: number): string {
  return `${rate} times`
}

export function lagTip(effective: number, requested: number): string {
  return `This device can't keep up with ${rateLabel(requested)}, so the universe runs at ${rateLabel(effective)}`
}

function group(id: string, ...nodes: HTMLElement[]): HTMLDivElement {
  const wrap = element('div', 'controls-group')
  wrap.dataset.group = id
  wrap.append(...nodes)
  return wrap
}

function stopLeft(fraction: number): string {
  return `calc(${THUMB_PX / 2}px * var(--ui-scale) + ${fraction} * (100% - ${THUMB_PX}px * var(--ui-scale)))`
}

export class ControlBar {
  private readonly playButton: HTMLButtonElement
  private readonly slowerButton: HTMLButtonElement
  private readonly fasterButton: HTMLButtonElement
  private readonly resetButton: HTMLButtonElement
  private readonly darkButton: HTMLButtonElement
  private readonly overlayButton: HTMLButtonElement
  private readonly nextWorldButton: HTMLButtonElement
  private readonly feedButton: HTMLButtonElement
  private readonly starsButton: HTMLButtonElement
  private readonly calendarButton: HTMLButtonElement
  private readonly feedBadge: HTMLSpanElement
  private readonly diveButton: HTMLButtonElement
  private readonly speedText: HTMLSpanElement
  private readonly track: HTMLDivElement
  private readonly slider: HTMLInputElement
  private readonly lagMarker: HTMLSpanElement
  private readonly tips: TipLayer
  private readonly pill: HTMLButtonElement
  private readonly root: HTMLElement
  private paused: boolean | null = null
  private endedShown = false
  private nextAvailable: boolean | null = null

  constructor(parent: HTMLElement, dispatch: (action: Action) => void, setRate: (rate: number) => void, tips: TipLayer) {
    this.tips = tips
    const root = element('div', 'controls')

    this.playButton = this.bind('pause', 'pause', dispatch)
    this.slowerButton = this.bind('slower', 'slower', dispatch)
    this.speedText = element('span', 'speed')
    this.speedText.setAttribute('aria-live', 'polite')
    this.track = element('div', 'speed-track')
    this.slider = element('input', 'speed-slider')
    this.slider.type = 'range'
    this.slider.min = '0'
    this.slider.max = String(SPEED_LADDER.length - 1)
    this.slider.step = '1'
    this.slider.setAttribute('aria-label', 'Simulation speed')
    this.slider.addEventListener('input', () => {
      setRate(rateAtIndex(Number(this.slider.value)))
    })
    const ticks = element('div', 'speed-ticks')
    for (let index = 0; index < SPEED_LADDER.length; index++) {
      const tick = element('span', 'speed-tick')
      tick.style.left = stopLeft(index / (SPEED_LADDER.length - 1))
      ticks.append(tick)
    }
    this.lagMarker = element('span', 'speed-lag')
    this.lagMarker.hidden = true
    this.track.append(this.slider, ticks, this.lagMarker)
    attachElementTip(this.tips, this.track)

    this.fasterButton = this.bind('faster', 'faster', dispatch)
    this.resetButton = iconButton('resetSpeed', ACTION_LABELS.resetSpeed.label, 'btn speed-reset')
    this.decorate(this.resetButton, ACTION_LABELS.resetSpeed.label, 'resetSpeed')
    attachElementTip(this.tips, this.resetButton)
    this.resetButton.addEventListener('click', () => {
      dispatch('resetSpeed')
    })
    this.darkButton = this.bind('toggleDarkMatter', 'darkMatter', dispatch)
    this.darkButton.setAttribute('aria-pressed', 'false')
    this.overlayButton = this.bind('planetOverlay', 'planets', dispatch)
    this.overlayButton.setAttribute('aria-pressed', 'false')
    const zoomOut = this.bind('zoomOut', 'zoomOut', dispatch)
    const zoomIn = this.bind('zoomIn', 'zoomIn', dispatch)
    this.diveButton = this.bind('diveIn', 'dive', dispatch)
    this.diveButton.disabled = true
    this.nextWorldButton = this.bind('nextWorld', 'nextWorld', dispatch)
    const reset = this.bind('resetView', 'reset', dispatch)
    this.feedButton = this.bind('eventLog', 'log', dispatch)
    this.feedBadge = element('span', 'badge')
    this.feedBadge.hidden = true
    this.feedButton.append(this.feedBadge)
    this.starsButton = this.bind('yourStars', 'star', dispatch)
    this.calendarButton = this.bind('calendar', 'calendar', dispatch)
    this.calendarButton.setAttribute('aria-pressed', 'false')
    const settings = this.bind('settings', 'gear', dispatch)
    const help = this.bind('help', 'help', dispatch)

    this.root = root
    root.append(
      group('time', this.playButton, this.slowerButton, this.speedText, this.track, this.fasterButton, this.resetButton),
      group('view', this.darkButton, this.overlayButton, zoomOut, zoomIn, this.diveButton, this.nextWorldButton, reset),
      group('panels', this.feedButton, this.starsButton, this.calendarButton, settings, help),
    )

    this.pill = element('button', 'speed-pill', 'PAUSED')
    this.pill.type = 'button'
    this.pill.hidden = true
    this.pill.setAttribute('aria-label', 'Paused, resume')
    this.pill.addEventListener('click', () => {
      dispatch('pause')
    })
    parent.append(root, this.pill)
  }

  update(state: ControlState): void {
    const ended = state.ended === true
    if (this.paused !== state.paused) {
      this.paused = state.paused
      this.playButton.innerHTML = iconSvg(state.paused ? 'play' : 'pause')
      this.playButton.classList.toggle('is-paused', state.paused)
      this.decorate(this.playButton, state.paused ? 'Play' : ACTION_LABELS.pause.label, 'pause')
    }
    this.pill.hidden = !state.paused || ended
    if (this.endedShown !== ended) {
      this.endedShown = ended
      if (ended) {
        this.playButton.disabled = true
        this.playButton.classList.remove('is-paused')
        this.playButton.dataset.tip = `${ACTION_LABELS.pause.label} — ${ACTION_LABELS.pause.hotkey} · ${ENDED_TIP}`
        refreshElementTip(this.tips, this.playButton)
      } else {
        this.playButton.disabled = false
        this.decorate(this.playButton, this.paused ? 'Play' : ACTION_LABELS.pause.label, 'pause')
      }
    }
    const lagging = state.lagging && !state.paused && state.ended !== true
    setText(this.speedText, lagging ? `${rateLabel(state.speed)} · running at ${rateLabel(state.effective)}` : rateLabel(state.speed))
    this.speedText.classList.toggle('lagging', lagging)
    this.speedText.classList.toggle('is-paused', state.paused)
    this.root.classList.toggle('is-dormant', state.dormant === true)
    this.lagMarker.hidden = !lagging
    if (lagging) {
      this.lagMarker.style.left = stopLeft(rateFraction(state.effective))
      this.track.dataset.tip = lagTip(state.effective, state.speed)
      this.track.dataset.tipTone = 'warn'
    } else if (ended) {
      this.track.dataset.tip = ENDED_TIP
      delete this.track.dataset.tipTone
    } else {
      delete this.track.dataset.tip
      delete this.track.dataset.tipTone
    }
    refreshElementTip(this.tips, this.track)
    const index = String(rungIndex(state.speed))
    if (this.slider.value !== index) {
      this.slider.value = index
    }
    this.slider.setAttribute('aria-valuetext', sliderValueText(state.speed))
    this.slider.disabled = ended
    this.track.classList.toggle('is-ended', ended)
    this.gate(this.resetButton, 'resetSpeed', ended || resetDisabled(state.speed), ended ? ENDED_TIP : AT_ONE_TIP)
    this.gate(this.slowerButton, 'slower', ended || !state.canSlower, ended ? ENDED_TIP : SLOWEST_TIP)
    this.gate(this.fasterButton, 'faster', ended || !state.canFaster, ended ? ENDED_TIP : FASTEST_TIP)
    this.gate(this.diveButton, 'diveIn', !state.canDive, DIVE_BLOCKED_TIP)
    if (this.nextAvailable !== state.canNext) {
      this.nextAvailable = state.canNext
      this.nextWorldButton.disabled = !state.canNext
      if (state.canNext) {
        this.decorate(this.nextWorldButton, ACTION_LABELS.nextWorld.label, 'nextWorld')
      } else {
        this.nextWorldButton.dataset.tip = NO_HABITABLE_TIP
        refreshElementTip(this.tips, this.nextWorldButton)
      }
    }
    this.darkButton.setAttribute('aria-pressed', String(state.darkMatter))
    this.overlayButton.setAttribute('aria-pressed', String(state.planetOverlay))
    this.calendarButton.setAttribute('aria-pressed', String(state.calendarOpen === true))
  }

  pulseNextWorld(): void {
    this.nextWorldButton.classList.remove('btn-nudge')
    void this.nextWorldButton.offsetWidth
    this.nextWorldButton.classList.add('btn-nudge')
  }

  setDevLog(on: boolean): void {
    this.feedButton.hidden = !on
  }

  setFeedBadge(unread: number): void {
    this.feedBadge.hidden = unread === 0
    setText(this.feedBadge, unread > 9 ? '9+' : unread > 0 ? String(unread) : '')
  }

  private bind(action: Action, icon: IconName, dispatch: (action: Action) => void): HTMLButtonElement {
    const button = iconButton(icon, ACTION_LABELS[action].label)
    button.dataset.action = action
    this.decorate(button, ACTION_LABELS[action].label, action)
    attachElementTip(this.tips, button)
    button.addEventListener('click', () => {
      dispatch(action)
    })
    return button
  }

  private decorate(button: HTMLButtonElement, label: string, action: Action): void {
    button.setAttribute('aria-label', label)
    button.dataset.tip = `${label} — ${ACTION_LABELS[action].hotkey}`
    refreshElementTip(this.tips, button)
  }

  private gate(button: HTMLButtonElement, action: Action, blocked: boolean, reason: string): void {
    button.disabled = blocked
    const { label, hotkey } = ACTION_LABELS[action]
    const tip = blocked ? `${label} — ${hotkey} · ${reason}` : `${label} — ${hotkey}`
    if (button.dataset.tip !== tip) {
      button.dataset.tip = tip
      refreshElementTip(this.tips, button)
    }
  }
}
