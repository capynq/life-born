import { ACTION_LABELS, hotkeyTip, keyTip, type Action } from './actions'
import { element, iconButton, setText } from './dom'
import { iconSvg, type IconName } from './icons'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { DEFAULT_SPEED } from '../speedLadder'
import { ENDED_LINE } from './hud'
import { rateLabel, rateShort, rateWords } from './rateLabel'
import { guideButton } from './guideButton'
import { ClockDock, type CivHoldView } from './clockDock'

export { rateLabel, rateShort, rateWords }
export { ASK_RATE, bandOfRate, holdTip, lagTip, rateAtIndex, rateFraction, rungIndex, sliderValueText, speedTip, THEIR_PACE_LABEL, type CivHoldView } from './clockDock'

export interface ControlState {
  /* The player's stop, kept while paused. */
  speed: number
  /* The rate the clock is told now: the pick, or a held rate below it (PaceControl.rate); absent reads as the pick. */
  rate?: number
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
  dormant?: boolean
  /* Until the Big Bang is called (Input.viewLocked): the buttons that move the view are off, for the keyboard too. */
  viewLocked?: boolean
  /* A watched civ's turning point holds the clock at a year a second (LB-9 C5); the thumb keeps the player's pick. */
  held?: boolean
  /* The hold for the civilisation looked at (LB-128), or null. */
  hold?: CivHoldView | null
  /* Watching a civilisation (LB-124): the "Their pace" mark, pressed while the clock follows them; null when not watching. */
  theirPace?: { on: boolean } | null
}

const NO_HABITABLE_TIP = 'no habitable worlds yet'
const SLOWEST_TIP = 'Already at the slowest speed'
const FASTEST_TIP = 'Already at the fastest speed'
const AT_DEFAULT_TIP = 'Already at the default speed'
const DIVE_BLOCKED_TIP = 'Select a body or galaxy first'
const ENDED_TIP = ENDED_LINE

export function resetDisabled(rate: number): boolean {
  return rate === DEFAULT_SPEED
}

function group(id: string, ...nodes: HTMLElement[]): HTMLDivElement {
  const wrap = element('div', 'controls-group')
  wrap.dataset.group = id
  wrap.append(...nodes)
  return wrap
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
  private readonly feedBadge: HTMLSpanElement
  private readonly diveButton: HTMLButtonElement
  private readonly viewButtons: HTMLButtonElement[]
  private readonly clock: ClockDock
  private readonly tips: TipLayer
  private readonly pill: HTMLButtonElement
  private theirAction: (() => void) | null = null
  private releaseAction: (() => void) | null = null
  private readonly root: HTMLElement
  private paused: boolean | null = null
  private endedShown = false
  private nextAvailable: boolean | null = null

  constructor(parent: HTMLElement, dispatch: (action: Action) => void, setRate: (rate: number) => void, tips: TipLayer) {
    this.tips = tips
    const root = element('div', 'controls')

    this.playButton = this.bind('pause', 'pause', dispatch)
    this.slowerButton = this.bind('slower', 'slower', dispatch)
    this.clock = new ClockDock(tips, {
      setRate,
      theirPace: () => this.theirAction?.(),
      release: () => this.releaseAction?.(),
    })
    this.fasterButton = this.bind('faster', 'faster', dispatch)
    this.resetButton = iconButton('resetSpeed', ACTION_LABELS.resetSpeed.label)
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
    this.viewButtons = [zoomOut, zoomIn, reset]
    this.feedButton = this.bind('devLog', 'log', dispatch)
    this.feedBadge = element('span', 'badge')
    this.feedBadge.hidden = true
    this.feedButton.append(this.feedBadge)
    const settings = this.bind('settings', 'gear', dispatch)
    const help = this.bind('help', 'help', dispatch)

    this.root = root
    root.append(
      group('time', this.playButton, this.slowerButton, this.clock.label, this.clock.track, this.fasterButton, this.resetButton, this.clock.mark),
      group('view', this.darkButton, this.overlayButton, zoomOut, zoomIn, this.diveButton, this.nextWorldButton, reset),
      group('panels', this.feedButton, settings, help),
      guideButton('dock', true),
    )

    this.pill = element('button', 'speed-pill', 'Paused')
    this.pill.type = 'button'
    this.pill.hidden = true
    this.pill.setAttribute('aria-label', 'Paused, press Space to resume')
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
      this.decorate(this.playButton, state.paused ? 'Play' : ACTION_LABELS.pause.label, 'pause')
    }
    this.pill.hidden = !state.paused || ended
    if (this.endedShown !== ended) {
      this.endedShown = ended
      if (ended) {
        this.playButton.disabled = true
        this.playButton.dataset.tip = keyTip('pause', ENDED_TIP)
        refreshElementTip(this.tips, this.playButton)
      } else {
        this.playButton.disabled = false
        this.decorate(this.playButton, this.paused ? 'Play' : ACTION_LABELS.pause.label, 'pause')
      }
    }
    this.root.classList.toggle('is-dormant', state.dormant === true)
    this.clock.update({
      pick: state.speed,
      rate: state.paused ? 0 : (state.rate ?? state.speed),
      effective: state.effective,
      lagging: state.lagging,
      paused: state.paused,
      ended,
      ask: state.held === true,
      hold: state.hold ?? null,
      theirPace: state.theirPace ?? null,
    })
    this.gate(this.resetButton, 'resetSpeed', ended || resetDisabled(state.speed), ended ? ENDED_TIP : AT_DEFAULT_TIP)
    this.gate(this.slowerButton, 'slower', ended || !state.canSlower, ended ? ENDED_TIP : SLOWEST_TIP)
    this.gate(this.fasterButton, 'faster', ended || !state.canFaster, ended ? ENDED_TIP : FASTEST_TIP)
    this.gate(this.diveButton, 'diveIn', !state.canDive, DIVE_BLOCKED_TIP)
    for (const button of this.viewButtons) {
      button.disabled = state.viewLocked === true
    }
    if (this.nextAvailable !== state.canNext) {
      this.nextAvailable = state.canNext
      this.nextWorldButton.disabled = !state.canNext
      if (state.canNext) {
        this.decorate(this.nextWorldButton, ACTION_LABELS.nextWorld.label, 'nextWorld')
      } else {
        this.nextWorldButton.dataset.tip = keyTip('nextWorld', NO_HABITABLE_TIP)
        refreshElementTip(this.tips, this.nextWorldButton)
      }
    }
    this.darkButton.setAttribute('aria-pressed', String(state.darkMatter))
    this.overlayButton.setAttribute('aria-pressed', String(state.planetOverlay))
  }

  /* On the input event (PaceControl.onSync): the readout and thumb follow a new pick before the next tick. */
  quick(rate: number, pick: number): void {
    this.clock.quick(rate, pick)
  }

  /* The watch mode's action for the "Their pace" mark. */
  onTheirPace(action: () => void): void {
    this.theirAction = action
  }

  /* The civ hold's let-go, for the hold mark (LB-128). */
  onRelease(action: () => void): void {
    this.releaseAction = action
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
    button.dataset.tip = hotkeyTip(label, ACTION_LABELS[action].hotkey)
    refreshElementTip(this.tips, button)
  }

  private gate(button: HTMLButtonElement, action: Action, blocked: boolean, reason: string): void {
    button.disabled = blocked
    const tip = keyTip(action, blocked ? reason : undefined)
    if (button.dataset.tip !== tip) {
      button.dataset.tip = tip
      refreshElementTip(this.tips, button)
    }
  }
}
