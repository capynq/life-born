import { morphLabel } from '../../galaxies/morphology'
import { flightMs, panPathLength } from '../../render/camera'
import { nearImage } from '../../render/period'
import { Flag, Kind } from '../../sim/bodies'
import { moonKind, planetSeed } from '../../surface'
import { type Offset, cardSystem, drawnOffsetInto, hostCut, hostMask, hostSystemId, lostCause, starSystemSeed, visibleSpec } from '../../systems'
import { pairAt } from '../../systems/pairDisplay'
import { closeButtonFor } from '../../ui/actions'
import { cardLines, endedStatusText, galaxyCardLines, moonCardLines, pairCardLine, planetCardLines, rogueCardLines, systemSummary } from '../../ui/describe'
import { lostSlotStatus } from '../../ui/planetStrip'
import { type Vec2, portraitLightInto } from '../../ui/portrait'
import { keplerYears } from '../../ui/timeScale'
import type { FrameData } from '../../worker/protocol'
import { clockOf } from '../frameIntake'
import type { LoopDeps } from '../loopDeps'
import type { Focus, LoopState } from '../loopState'
import type { TickContext } from '../tickContext'

const SYSTEM_PICK_ALPHA = 0.5
const NO_HOST = { designation: '', planets: [], belts: [] }

type CardPhaseDeps = Pick<LoopDeps, 'params' | 'camera' | 'scene' | 'glide' | 'closeGlide' | 'followCentre' | 'followMemory' | 'selection' | 'card' | 'naming' | 'galaxyWatch' | 'rogueCauses' | 'settingsUi' | 'focusAt' | 'viewMinPx' | 'bodyOfSelection' | 'endingOfSelection' | 'currentStop' | 'inCloseLock' | 'startFlight' | 'bodyKey' | 'focusWorld' | 'diveZoomOf' | 'offScreenAt' | 'updateParentMarker' | 'hostSpecOf' | 'hostLightOf' | 'lightMassOf' | 'worldStateOf' | 'siblingStrip' | 'planetMarker' | 'bodyMarker'>

export class CardPhase {
  private readonly portraitOffset: Offset = { dx: 0, dy: 0 }
  private readonly portraitLight: Vec2 = { x: 0, y: 0 }
  private readonly d: CardPhaseDeps
  private readonly ls: LoopState

  constructor(deps: CardPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  show(c: TickContext, frame: FrameData): void {
    const { params, camera, scene, glide, closeGlide, followCentre, followMemory, selection, card, naming, galaxyWatch, rogueCauses, settingsUi, focusAt, viewMinPx, bodyOfSelection, endingOfSelection, currentStop, inCloseLock, startFlight, bodyKey, focusWorld, diveZoomOf, offScreenAt, updateParentMarker, hostSpecOf, hostLightOf, lightMassOf, worldStateOf, siblingStrip, planetMarker, bodyMarker } = this.d
    const ls = this.ls
    const { at, realTime, index, status, systemAlpha, view, systemTime, trackedGalaxy, galaxyNow } = c
    if (index >= 0) {
      c.labelStarId = selection.id ?? undefined
      const starMarker = bodyMarker(view, index, realTime)
      c.selected = starMarker
      const sysId = hostSystemId(frame, index)
      if (card.renaming && naming.renameStale()) {
        card.cancelRename()
      }
      const rogueHere = frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0
      const shown = cardSystem(params.seed, frame.kind[index], frame.sysId[index], frame.id[index], rogueHere)
      const host = shown === null ? NO_HOST : hostSpecOf(sysId, rogueHere ? undefined : frame.id[index])
      const mask = hostMask(frame, index)
      const cut = hostCut(frame, index)
      if (ls.planetSel !== null && systemAlpha >= SYSTEM_PICK_ALPHA) {
        c.selected = planetMarker(view, index, sysId, ls.planetSel.index, systemTime, ls.planetSel.moon).marker
      }
      if (selection.following && !glide.active && !closeGlide.active) {
        let tx = view.x[index]
        let ty = view.y[index]
        let key = `s${selection.id}`
        let focus: Focus = { kind: 'star', id: frame.id[index] }
        const body = selection.followsBody ? (ls.closeBody ?? bodyOfSelection()) : null
        if (body !== null && focusWorld(body, view, systemTime, focusAt)) {
          tx = focusAt.x
          ty = focusAt.y
          key = bodyKey(body)
          focus = { kind: 'body', body }
        }
        if (followMemory.fresh(key) && offScreenAt(tx, ty)) {
          followMemory.set(key)
          startFlight({ from: ls.attached, to: focus, zoom: diveZoomOf(focus), arrive: 'follow', swap: null })
        } else {
          if (followMemory.fresh(key)) {
            ls.followSpanMs = flightMs(panPathLength((Math.hypot(tx - camera.x, ty - camera.y) * camera.zoom) / viewMinPx()))
            ls.transferUntil = at + ls.followSpanMs
          }
          followMemory.set(key)
          followCentre.follow(key, tx, ty, camera, at, ls.followSpanMs)
          ls.attached = focus
        }
      }
      updateParentMarker()
      if (ls.planetSel !== null) {
        const planet = host.planets[ls.planetSel.index]
        const hostName = host.designation
        const mass = lightMassOf(frame, index)
        const planetInfo = worldStateOf(planet, frame, index)
        const planetYears = keplerYears(planetInfo.aAU, mass)
        const strip = shown === null ? undefined : siblingStrip(frame, index, host, sysId, mask, cut, ls.planetSel.index)
        if (ls.planetSel.moon !== null && planet.moons[ls.planetSel.moon] !== undefined) {
          card.showMoon(moonCardLines(planet.moons[ls.planetSel.moon], planet.name, planetYears, planet.period, moonKind(planet.moons[ls.planetSel.moon], planetInfo.cls, planetSeed(starSystemSeed(params.seed, sysId), ls.planetSel.index))), selection.following, planet.name, strip)
        } else {
          card.showPlanet(
            planetCardLines(planet, planetInfo, hostName, hostLightOf(frame, index), mass),
            selection.following,
            hostName,
            planet.moons.map((m) => m.name),
            strip,
          )
        }
        const stopNow = currentStop()
        card.setCloseUp({ ...closeButtonFor(stopNow), inClose: stopNow === 'close', clouds: settingsUi.clouds && ls.planetSel.moon === null })
        card.portrait.show(planet, planetInfo.cls, starSystemSeed(params.seed, sysId), ls.planetSel.index, planetInfo.tempK)
        drawnOffsetInto(this.portraitOffset, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
        if (!inCloseLock()) {
          card.portrait.frame(systemTime, portraitLightInto(this.portraitLight, this.portraitOffset), at)
        }
      } else if (frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0) {
        const origin = rogueCauses.get(sysId, frame.rogueIdx[index])?.origin ?? host.designation
        const cause = rogueCauses.get(sysId, frame.rogueIdx[index])?.cause ?? 'ejected'
        card.show(
          rogueCardLines(
            frame.mass[index],
            frame.age[index],
            origin,
            frame.rogueIdx[index],
            cause,
          ),
          selection.following,
          false,
        )
      } else {
        const visible = visibleSpec(host, mask, cut)
        const statuses = host.planets.map((p) => {
          const entry = rogueCauses.get(sysId, p.index)
          return lostSlotStatus(lostCause(p, mask, cut), entry?.cause, entry?.rogue ?? false)
        })
        const allStates = host.planets.map((p) => worldStateOf(p, frame, index))
        const states = allStates.filter((_, k) => lostCause(host.planets[k], mask, cut) === null)
        const heart = frame.kind[index] === Kind.BlackHole ? galaxyWatch.heartTitle(frame.id[index]) : null
        const lines = cardLines(
          frame.kind[index],
          frame.mass[index],
          frame.flags[index],
          frame.age[index],
          frame.life[index],
          naming.namingOf(frame.id[index], frame.kind[index], host.designation),
        )
        if (frame.kind[index] === Kind.BlackHole) {
          lines.kind = heart === null ? 'STELLAR BLACK HOLE' : `SUPERMASSIVE BLACK HOLE · ${heart}`
        }
        lines.notes = naming.notesOf(frame.id[index])
        if (frame.kind[index] === Kind.WhiteDwarf && visible.planets.length > 0) {
          lines.kind = 'WHITE DWARF · frozen worlds'
        }
        const pair = pairAt(params.seed, frame, index, frame.id[index])
        if (pair !== null) {
          lines.kind = pairCardLine(pair)
        }
        if (shown === null && frame.sysId[index] >= 0) {
          lines.kind = 'PLANETS lost in the collapse'
        }
        card.show(
          lines,
          selection.following,
          false,
          shown === null ? undefined : systemSummary(host, states),
          shown === null ? undefined : { key: frame.id[index], starSeed: starSystemSeed(params.seed, sysId), planets: host.planets, states: allStates, statuses },
        )
      }
    } else if (trackedGalaxy !== undefined && galaxyWatch.sel !== null && galaxyNow !== null) {
      card.showGalaxy(
        galaxyCardLines({ name: trackedGalaxy.name, tag: trackedGalaxy.tag }, morphLabel(galaxyWatch.chronicleView(trackedGalaxy.uid)?.type ?? trackedGalaxy.morph, trackedGalaxy.size), galaxyNow, galaxyWatch.haloFacts(trackedGalaxy.uid), galaxyWatch.holeFacts(trackedGalaxy, galaxyNow), scene.borders.outerCountOf(galaxyWatch.sel.uid), galaxyWatch.historyOf(trackedGalaxy.uid, clockOf(frame))),
        galaxyWatch.sel.following,
      )
      if (galaxyWatch.sel.following && !glide.active) {
        const anchor = scene.borders.anchorOf(galaxyWatch.sel.uid)
        const gx = anchor?.x ?? nearImage(galaxyNow.x, camera.x, frame?.period ?? 0)
        const gy = anchor?.y ?? nearImage(galaxyNow.y, camera.y, frame?.period ?? 0)
        const gKey = `g${galaxyWatch.sel.uid}`
        const focus: Focus = { kind: 'galaxy', uid: galaxyWatch.sel.uid }
        if (followCentre.following !== gKey && offScreenAt(gx, gy)) {
          startFlight({ from: ls.attached, to: focus, zoom: diveZoomOf(focus), arrive: 'follow', swap: null })
        } else {
          if (followCentre.following !== gKey) {
            ls.followSpanMs = flightMs(panPathLength((Math.hypot(gx - camera.x, gy - camera.y) * camera.zoom) / viewMinPx()))
          }
          followCentre.follow(gKey, gx, gy, camera, at, ls.followSpanMs)
          ls.attached = focus
        }
      }
    } else if (selection.id !== null && status === 'absorbed') {
      card.showEnded(endedStatusText(endingOfSelection()))
    } else {
      card.hide()
    }
  }
}
