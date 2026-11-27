import { BANDS, bandOfIndex, SPEED_LADDER, snapToRung, stopOfYears, type Band } from '../speedLadder'
import { element, setText } from './dom'
import { ENDED_LINE } from './hud'
import { iconSvg, type IconName } from './icons'
import { rateLabel, rateShort, rateWords } from './rateLabel'
import { attachElementTip, refreshElementTip, showElementTip, type TipLayer } from './tooltip'

/* The dock's clock (LB-128): the readout, the track and one mark, each at one fixed width in every state, so nothing in the dock moves when the machine lags, the clock is held, or a civilisation is watched.
   - The readout always says the rate the clock runs at: the pick, or the rate it is held at (gold).
   - The track is the ladder: a tick per stop, a tall tick at the default, a tint and a name per band with dividers between them; the thumb is the pick. A gold bar marks a held rate; a hollow gold square marks what the machine actually runs while it lags.
   - The mark is one button in a slot kept for it: an open ask (hourglass), the hold for the civilisation looked at (a click lets go), their pace while watching (the eye), or lag (its words in the tooltip, on hover and focus). Empty, it keeps its space. */

export const ASK_RATE = SPEED_LADDER[stopOfYears(1)]
export const THEIR_PACE_LABEL = 'Their pace'
const THEIR_PACE_ON_TIP = 'Their pace: the clock follows the civilisation you watch. [ and ] pick your own'
const THEIR_PACE_OFF_TIP = 'Back to their pace: the clock follows the civilisation you watch'
const ASK_TIP = 'A turning point waits for your answer: the clock holds at a year a second, then returns to this speed'
const LAST = SPEED_LADDER.length - 1

export interface CivHoldView {
  rate: number
  /* "The Nynolan", and the age the hold slows for: "farming age". */
  who: string
  age: string
}

export interface ClockState {
  /* The player's stop (kept while paused) and the rate the clock is told now (0 while paused). */
  pick: number
  rate: number
  effective: number
  lagging: boolean
  paused: boolean
  ended: boolean
  ask: boolean
  hold: CivHoldView | null
  theirPace: { on: boolean } | null
}

type MarkKind = 'none' | 'ask' | 'hold' | 'theirs' | 'lag'

const MARK_ICON: Readonly<Record<Exclude<MarkKind, 'none'>, IconName>> = { ask: 'hourglass', hold: 'hold', theirs: 'eye', lag: 'lag' }

export function rungIndex(rate: number): number {
  return SPEED_LADDER.indexOf(snapToRung(rate))
}

export function rateAtIndex(index: number): number {
  return SPEED_LADDER[Math.min(LAST, Math.max(0, Math.round(index)))]
}

/* Where a rate sits on the slider, 0 to 1: the stops are evenly spaced, so a rate between two stops (a measured one) is placed between them on a log scale. */
export function rateFraction(rate: number): number {
  if (!(rate > SPEED_LADDER[0])) {
    return 0
  }
  for (let index = 0; index < LAST; index++) {
    const low = SPEED_LADDER[index]
    const high = SPEED_LADDER[index + 1]
    if (rate <= high) {
      return (index + Math.log(rate / low) / Math.log(high / low)) / LAST
    }
  }
  return 1
}

export function bandOfRate(rate: number): Band {
  return bandOfIndex(rungIndex(rate))
}

export function sliderValueText(rate: number): string {
  return `${rateWords(rate)}, ${bandOfRate(rate).name}`
}

export function speedTip(rate: number): string {
  return `${rateWords(rate)} · ${bandOfRate(rate).name} · drag, or [ and ] to step, { and } to jump a band`
}

export function lagTip(effective: number, requested: number): string {
  return `Your machine holds about ${rateShort(effective)} a second, slower than ${rateShort(requested)}`
}

export function holdTip(hold: CivHoldView, pick: number): string {
  return `Held for ${hold.who.replace(/^The /, 'the ')}: their ${hold.age} would pass in a blink at ${rateLabel(pick)}. Click to let go, or [ and ] to pick your own`
}

export function bandTip(band: Band): string {
  return `${band.name}: ${rateShort(SPEED_LADDER[band.first])} to ${rateShort(SPEED_LADDER[band.last])} a second, ${band.moves}. Click to go there, or { and } to jump a band`
}

function stopLeft(fraction: number): string {
  return `round(calc(var(--s4) + ${fraction} * (100% - var(--s8))), var(--dp))`
}

function bandEdge(index: number): number {
  return Math.min(1, Math.max(0, index / LAST))
}

export interface ClockActions {
  setRate(rate: number): void
  theirPace(): void
  release(): void
}

export class ClockDock {
  readonly label: HTMLSpanElement
  readonly track: HTMLDivElement
  readonly mark: HTMLButtonElement
  private readonly slider: HTMLInputElement
  private readonly lagMarker: HTMLSpanElement
  private readonly heldMarker: HTMLSpanElement
  private readonly names: HTMLButtonElement[] = []
  private readonly tints: HTMLSpanElement[] = []
  private markKind: MarkKind = 'none'
  private sig = ''
  private askShown = false

  constructor(private readonly tips: TipLayer, private readonly act: ClockActions) {
    this.label = element('span', 'speed')
    this.label.setAttribute('aria-live', 'polite')
    this.track = element('div', 'speed-track')
    this.slider = element('input', 'speed-slider')
    this.slider.type = 'range'
    this.slider.min = '0'
    this.slider.max = String(LAST)
    this.slider.step = '1'
    this.slider.setAttribute('aria-label', 'Simulation speed')
    this.slider.addEventListener('input', () => {
      const rate = rateAtIndex(Number(this.slider.value))
      this.act.setRate(rate)
    })
    const tints = element('div', 'speed-bands')
    const names = element('div', 'speed-names')
    for (const band of BANDS) {
      const tint = element('span', 'speed-band')
      tint.dataset.band = band.id
      tint.style.setProperty('--from', stopLeft(bandEdge(band.first - 0.5)))
      tint.style.setProperty('--to', stopLeft(bandEdge(band.last + 0.5)))
      tints.append(tint)
      this.tints.push(tint)
      const name = element('button', 'speed-name', band.name)
      name.type = 'button'
      name.dataset.band = band.id
      name.style.setProperty('--from', stopLeft(bandEdge(band.first - 0.5)))
      name.style.setProperty('--to', stopLeft(bandEdge(band.last + 0.5)))
      name.dataset.tip = bandTip(band)
      name.setAttribute('aria-label', `${band.name}: go to ${rateShort(SPEED_LADDER[band.anchor])} a second`)
      name.addEventListener('click', () => this.act.setRate(SPEED_LADDER[band.anchor]))
      attachElementTip(this.tips, name)
      names.append(name)
      this.names.push(name)
    }
    const ticks = element('div', 'speed-ticks')
    for (let index = 0; index <= LAST; index++) {
      const tick = element('span', 'speed-tick')
      tick.style.left = stopLeft(index / LAST)
      tick.classList.toggle('is-default', index === SPEED_LADDER.indexOf(1))
      ticks.append(tick)
    }
    for (const band of BANDS.slice(1)) {
      const divider = element('span', 'speed-tick is-divider')
      divider.style.left = stopLeft((band.first - 0.5) / LAST)
      ticks.append(divider)
    }
    this.heldMarker = element('span', 'speed-held')
    this.heldMarker.hidden = true
    this.lagMarker = element('span', 'speed-lag')
    this.lagMarker.hidden = true
    this.track.append(tints, ticks, this.slider, this.heldMarker, this.lagMarker, names)
    attachElementTip(this.tips, this.track, false)
    this.track.addEventListener('focusin', (event) => {
      if (event.target === this.slider && this.slider.matches(':focus-visible')) {
        showElementTip(this.tips, this.track)
      }
    })
    this.track.addEventListener('focusout', () => this.tips.hide(this.track))
    this.mark = element('button', 'btn speed-mark')
    this.mark.type = 'button'
    this.mark.dataset.mark = 'none'
    this.quietMark(true)
    attachElementTip(this.tips, this.mark)
    this.mark.addEventListener('click', () => {
      if (this.markKind === 'hold') {
        this.act.release()
      } else if (this.markKind === 'theirs') {
        this.act.theirPace()
      }
    })
    this.showMark('none', '')
  }

  /* On the input event, before any frame: the readout and the thumb follow the new pick at once. */
  quick(rate: number, pick: number): void {
    if (this.askShown) {
      return
    }
    setText(this.label, rateLabel(rate > 0 ? rate : pick))
    const index = String(rungIndex(pick))
    if (this.slider.value !== index) {
      this.slider.value = index
    }
  }

  update(s: ClockState): void {
    const live = !s.paused && !s.ended
    const ask = live && s.ask && s.pick > ASK_RATE
    const hold = live && !ask && s.hold !== null && s.hold.rate < s.pick ? s.hold : null
    const lagging = live && s.lagging && !ask && hold === null
    const shown = ask ? ASK_RATE : hold !== null ? hold.rate : s.rate > 0 ? s.rate : s.pick
    const lagAt = lagging ? Math.round(rateFraction(s.effective) * 500) : -1
    const sig = `${s.pick}|${shown}|${s.paused}|${s.ended}|${ask}|${hold?.who ?? ''}|${hold?.age ?? ''}|${lagAt}|${lagging ? rateShort(s.effective) : ''}|${s.theirPace === null ? '' : s.theirPace.on}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.askShown = ask
    setText(this.label, rateLabel(shown))
    this.label.classList.toggle('is-held', ask || hold !== null)
    this.label.classList.toggle('is-paused', s.paused)
    this.label.classList.toggle('is-theirs', live && s.theirPace?.on === true)
    const index = String(rungIndex(s.pick))
    if (this.slider.value !== index) {
      this.slider.value = index
    }
    this.slider.disabled = s.ended
    this.slider.setAttribute('aria-valuetext', sliderValueText(s.pick))
    this.track.classList.toggle('is-ended', s.ended)
    this.track.classList.toggle('is-held', ask || hold !== null)
    const current = bandOfRate(shown).id
    for (const node of [...this.names, ...this.tints]) {
      node.classList.toggle('is-current', node.dataset.band === current)
    }
    this.heldMarker.hidden = !(ask || hold !== null)
    if (!this.heldMarker.hidden) {
      this.heldMarker.style.left = stopLeft(rateFraction(shown))
    }
    this.lagMarker.hidden = !lagging
    if (lagging) {
      this.lagMarker.style.left = stopLeft(lagAt / 500)
    }
    this.track.dataset.tip = s.ended ? ENDED_LINE : hold !== null ? `Your pick: ${rateWords(s.pick)} · held at ${rateShort(hold.rate)} a second` : speedTip(s.pick)
    refreshElementTip(this.tips, this.track)
    if (ask) {
      this.showMark('ask', ASK_TIP)
    } else if (hold !== null) {
      this.showMark('hold', holdTip(hold, s.pick))
    } else if (s.theirPace !== null) {
      this.showMark('theirs', s.theirPace.on ? THEIR_PACE_ON_TIP : THEIR_PACE_OFF_TIP, s.theirPace.on)
    } else if (lagging) {
      this.showMark('lag', lagTip(s.effective, s.pick))
    } else {
      this.showMark('none', '')
    }
  }

  /* An empty slot keeps its width but is no control: unseen, disabled, out of the tab order and the accessibility tree. */
  private quietMark(quiet: boolean): void {
    this.mark.disabled = quiet
    this.mark.tabIndex = quiet ? -1 : 0
    this.mark.setAttribute('aria-hidden', String(quiet))
  }

  private showMark(kind: MarkKind, tip: string, pressed = false): void {
    if (kind !== this.markKind) {
      this.markKind = kind
      this.mark.dataset.mark = kind
      this.mark.innerHTML = kind === 'none' ? '' : iconSvg(MARK_ICON[kind])
      this.mark.classList.toggle('speed-theirs', kind === 'theirs')
      this.quietMark(kind === 'none')
    }
    if (kind === 'theirs') {
      this.mark.setAttribute('aria-pressed', String(pressed))
    } else {
      this.mark.removeAttribute('aria-pressed')
    }
    if (kind === 'none') {
      this.mark.removeAttribute('aria-label')
    } else {
      this.mark.setAttribute('aria-label', kind === 'theirs' ? `${THEIR_PACE_LABEL}. ${tip}` : tip)
    }
    if (this.mark.dataset.tip !== tip) {
      this.mark.dataset.tip = tip
      refreshElementTip(this.tips, this.mark)
    }
  }
}
