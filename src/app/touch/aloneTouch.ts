import { ART_SCALE } from '../../config'
import { PilotScene } from '../../render/menu/pilot/pilotScene'
import { MenuStage } from '../../render/menu/menuStage'
import { TouchScene } from '../../render/touch/touchScene'
import { element } from '../../ui/dom'
import { reducedMotion } from '../../ui/motion'
import { loadSettings, mouseControlOf } from '../../ui/settingsModel'
import { browserStorage } from '../../ui/storage'
import { rollKeyFrom } from '../bangStage'
import { Touch } from './touch'

/* The window a Story card would have, in shares of the view, and its clock. */
const CARD = { x: 0.262, y: 0.54, w: 0.457, h: 0.813, time: 6 } as const

/* The scene with no menu before it, for a page that goes straight into Story. */
export function aloneTouch(root: HTMLElement, seed: number): Touch {
  const canvas = element('canvas', 'menu-stage')
  const over = element('div', 'menu')
  over.append(canvas)
  root.append(over)
  const stage = new MenuStage(canvas, seed)
  stage.resize(window.innerWidth, window.innerHeight)
  const w = Math.round((window.innerWidth / ART_SCALE) * CARD.w)
  const h = Math.round((window.innerHeight / ART_SCALE) * CARD.h)
  const pilot = new PilotScene()
  const card = { cx: Math.round((window.innerWidth / ART_SCALE) * CARD.x), cy: Math.round((window.innerHeight / ART_SCALE) * CARD.y), w, h, wake: 1 }
  const touch = new Touch({ canvas, stage, scene: new TouchScene(pilot, card, stage), time: CARD.time, roll: rollKeyFrom(location.search), calm: reducedMotion(), mouse: mouseControlOf(loadSettings(browserStorage())), gone: () => over.remove() })
  touch.run()
  return touch
}
