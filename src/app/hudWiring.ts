import type { SimClient } from '../worker/client'
import type { HabitableHold } from '../render/planetOverlay'
import { crumbAction, type CrumbLevel, type CrumbSource } from '../ui/breadcrumb'
import type { CosmicCalendar } from '../ui/calendar'
import type { ControlBar } from '../ui/controls'
import type { EventFeed } from '../ui/eventFeed'
import type { Hud } from '../ui/hud'
import type { Milestones } from '../ui/milestones'
import type { SpeedControl, SpeedLag } from '../ui/speed'
import type { CosmicClock } from '../ui/timeScale'
import type { CrumbPort } from './ports'

export function pushSpeed(client: Pick<SimClient, 'setSpeed'>, speed: SpeedControl): void {
  client.setSpeed(speed.speed)
}

export function crumbSourceOf(port: CrumbPort): CrumbSource {
  const starId = port.starId()
  if (starId === null) {
    return { galaxy: port.galaxyNameOfSelection(), star: null, planet: null, moon: null }
  }
  const planet = port.planet()
  const moon = planet !== null && planet.moon !== null ? port.moonName(starId, planet.index, planet.moon) : null
  return {
    galaxy: port.galaxyOfStarName(starId),
    star: port.bodyTitle(starId),
    planet: planet === null ? null : port.planetName(),
    moon,
  }
}

export function crumbAct(port: CrumbPort, level: CrumbLevel): void {
  if (level === 'universe') {
    port.resetView()
    return
  }
  if (level === 'galaxy') {
    const starId = port.starId()
    const uid = port.galaxyUid() ?? (starId === null ? undefined : port.galaxyOfStarUid(starId))
    if (uid !== undefined) {
      port.selectGalaxy(uid)
      port.dive()
    }
    return
  }
  const starId = port.starId()
  if (starId === null) {
    return
  }
  const stop = port.stop()
  const planet = port.planet()
  const action = crumbAction(level, { inClose: stop === 'close', fromMoon: planet !== null && planet.moon !== null && stop === 'close' })
  if (action === 'toSystem') {
    port.leaveTo('system')
  } else if (action === 'toPlanetClose' && planet !== null) {
    port.selectPlanet(starId, planet.index, planet.name)
    port.closeInto({ starId, planetIndex: planet.index, moonIndex: null })
  } else if (level === 'star') {
    port.selectStar(starId)
    port.dive()
  } else if (level === 'planet' && planet !== null) {
    port.selectPlanet(starId, planet.index, planet.name)
  }
}

export interface HudView {
  at: number
  stats: Parameters<Hud['update']>[0]
  hud: Hud
  feed: EventFeed
  quiet: boolean
  lag: SpeedLag
  lagSpeed: number
  lagEffective: number
  milestones: Milestones
  controls: ControlBar
  calendar: CosmicCalendar
  calendarClock: CosmicClock
  calendarName: Parameters<CosmicCalendar['update']>[2]
  nextHold: HabitableHold
  habitableTotal: number
  controlsState: Omit<Parameters<ControlBar['update']>[0], 'calendarOpen' | 'lagging' | 'canNext'>
}

export function updateHud(view: HudView): void {
  view.hud.update(view.stats)
  const lagging = view.lag.update(view.lagSpeed, view.lagEffective, view.at).lagging
  if (view.feed.unread > 0) {
    view.milestones.notify('logBadge', view.at)
  }
  if (view.milestones.takePulse() !== null) {
    view.controls.pulseNextWorld()
  }
  view.controls.setFeedBadge(view.quiet ? 0 : view.feed.unread)
  view.calendar.update(view.feed.log.entries, view.calendarClock, view.calendarName, view.at)
  view.controls.update({
    ...view.controlsState,
    calendarOpen: view.calendar.isOpen,
    lagging,
    canNext: view.nextHold.update(view.habitableTotal, view.at),
  })
}
