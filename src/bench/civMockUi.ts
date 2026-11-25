import { HUE_RGB, nameOf } from './civMockText'
import type { CivInfo } from './civMockState'
import type { Caption } from './civMockFx'
import { LIFE } from './civMockFx'

/* The mock's page furniture: a control bar, the caption stack and the live-civ list over the pixel map. Controls call back into the lab; nothing here knows the model. */

export const RATES = [
  { x: 1, label: '1X  2.8 MYR/S' },
  { x: 16, label: '16X  45 MYR/S' },
  { x: 32, label: '32X  90 MYR/S' },
]

export interface Handlers {
  seed(n: number): void
  play(on: boolean): void
  rate(x: number): void
  seek(min: number): void
  galaxy(): void
  home(on: boolean): void
}

const PATTERN_WORD: Record<string, string> = {
  expansion: 'SPREADING',
  overreach: 'OVERREACHING',
  breakaway: 'BREAKING AWAY',
  civilWar: 'CIVIL WAR',
  stagnation: 'QUIET',
  tradeBoom: 'TRADE BOOM',
  darkAge: 'DARK AGE',
  golden: 'GOLDEN AGE',
}

const BUTTON = 'background:#10131d;color:#aab6d0;border:1px solid #2a3350;padding:3px 8px;font:inherit;cursor:pointer;'
const LIVE = 'border-color:#7f93c8;color:#fff;'

function node<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  el.style.cssText = css
  el.textContent = text
  return el
}

function colour(hue: number, alpha = 1): string {
  const [r, g, b] = HUE_RGB[((hue % HUE_RGB.length) + HUE_RGB.length) % HUE_RGB.length]
  return `rgba(${r},${g},${b},${alpha})`
}

export class Ui {
  readonly root = node('div', 'position:fixed;inset:0;background:#05060c;color:#8b9bb4;font:11px ui-monospace,Menlo,monospace;letter-spacing:0.04em;overflow:hidden;')
  readonly bar = node('div', 'position:absolute;left:0;right:0;top:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 10px;background:#090b14;border-bottom:1px solid #1b2236;z-index:2;')
  readonly stage = node('div', 'position:absolute;left:0;right:0;bottom:0;overflow:hidden;')
  private readonly seeds: HTMLButtonElement[] = []
  private readonly rates: HTMLButtonElement[] = []
  private readonly playButton = node('button', BUTTON, 'PAUSE')
  private readonly slider = node('input', 'flex:1;min-width:140px;accent-color:#7f93c8;')
  private readonly clock = node('span', 'min-width:210px;color:#cfd8ee;')
  private readonly galaxyButton = node('button', BUTTON, 'GALAXY')
  private readonly homeBox = node('input', '')
  private readonly captions = node('div', 'position:absolute;left:12px;bottom:12px;display:flex;flex-direction:column;gap:3px;pointer-events:none;')
  private readonly list = node('div', 'position:absolute;right:12px;top:10px;min-width:230px;display:flex;flex-direction:column;gap:2px;pointer-events:none;text-align:left;')
  private readonly notice = node('div', 'position:absolute;left:12px;top:10px;color:#6c7a99;pointer-events:none;')
  private captionRows: HTMLElement[] = []

  constructor(handlers: Handlers) {
    document.body.appendChild(this.root)
    this.root.append(this.bar, this.stage)
    this.stage.append(this.captions, this.list, this.notice)
    this.bar.appendChild(node('b', 'color:#cfd8ee;', 'CIV MOCK'))
    this.bar.appendChild(node('span', 'color:#55627f;', 'SEED'))
    for (const n of [1, 2, 3]) {
      const b = node('button', BUTTON, String(n))
      b.onclick = () => handlers.seed(n)
      this.seeds.push(b)
      this.bar.appendChild(b)
    }
    this.playButton.onclick = () => handlers.play(this.playButton.textContent === 'PLAY')
    this.bar.appendChild(this.playButton)
    for (const rate of RATES) {
      const b = node('button', BUTTON, rate.label)
      b.onclick = () => handlers.rate(rate.x)
      this.rates.push(b)
      this.bar.appendChild(b)
    }
    this.slider.type = 'range'
    this.slider.min = '33'
    this.slider.max = '60'
    this.slider.step = '0.05'
    this.slider.oninput = () => handlers.seek(Number(this.slider.value))
    this.bar.append(this.slider, this.clock, this.galaxyButton)
    this.galaxyButton.onclick = () => handlers.galaxy()
    this.homeBox.type = 'checkbox'
    this.homeBox.onchange = () => handlers.home(this.homeBox.checked)
    const home = node('label', 'color:#6c7a99;cursor:pointer;', ' HOME EVENTS [H]')
    home.prepend(this.homeBox)
    this.bar.appendChild(home)
  }

  get barHeight(): number {
    return this.bar.offsetHeight
  }

  layout(): { w: number; h: number } {
    const top = this.barHeight
    this.stage.style.top = `${top}px`
    return { w: window.innerWidth, h: window.innerHeight - top }
  }

  mount(canvas: HTMLCanvasElement, scale: number): void {
    canvas.style.cssText = `position:absolute;left:0;top:0;width:${canvas.width * scale}px;height:${canvas.height * scale}px;image-rendering:pixelated;`
    this.stage.prepend(canvas)
  }

  say(text: string): void {
    this.notice.textContent = text
  }

  mark(seed: number, rate: number, playing: boolean, home: boolean): void {
    this.seeds.forEach((b, i) => (b.style.cssText = BUTTON + (i + 1 === seed ? LIVE : '')))
    this.rates.forEach((b, i) => (b.style.cssText = BUTTON + (RATES[i].x === rate ? LIVE : '')))
    this.playButton.textContent = playing ? 'PAUSE' : 'PLAY'
    this.homeBox.checked = home
  }

  time(tGame: number, gyr: number, alive: number): void {
    const min = Math.floor(tGame / 60)
    const sec = Math.floor(tGame % 60)
    this.clock.textContent = `${min}:${String(sec).padStart(2, '0')} GAME-MIN  ${gyr.toFixed(2)} GYR  CIVS ${alive}`
    if (document.activeElement !== this.slider) {
      this.slider.value = String(tGame / 60)
    }
  }

  galaxyLabel(text: string): void {
    this.galaxyButton.textContent = text
  }

  showCaptions(list: readonly Caption[]): void {
    while (this.captionRows.length < list.length) {
      const row = node('div', 'padding:3px 8px;background:rgba(5,6,12,0.72);border-left:3px solid #fff;white-space:nowrap;')
      this.captionRows.push(row)
      this.captions.appendChild(row)
    }
    this.captionRows.forEach((row, i) => {
      const c = list[i]
      row.style.display = c === undefined ? 'none' : 'block'
      if (c !== undefined) {
        const fade = Math.min(1, (LIFE.caption - c.age) / 1.2)
        row.style.opacity = String(Math.max(0, fade))
        row.style.borderLeftColor = colour(c.hue)
        row.style.color = '#d8e0f4'
        row.textContent = `${c.text}  #${c.civ}`
      }
    })
  }

  showCivs(civs: CivInfo[]): void {
    const alive = civs.filter((c) => c.ended < 0 && c.lights > 0).sort((a, b) => b.lights - a.lights).slice(0, 14)
    this.list.replaceChildren(
      ...alive.map((c) => {
        const row = node('div', 'padding:1px 6px;background:rgba(5,6,12,0.6);white-space:nowrap;color:#aeb9d3;')
        const chip = node('span', `display:inline-block;width:8px;height:8px;margin-right:6px;background:${colour(c.hue)};`)
        row.append(chip, document.createTextNode(`${nameOf(c.hue)} #${c.civ}  ${String(c.lights).padStart(3)}  ${PATTERN_WORD[c.pattern] ?? ''}`))
        return row
      }),
    )
  }
}
