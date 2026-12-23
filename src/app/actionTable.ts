import { ZOOM_STEP, type Camera } from '../render/camera'
import type { OverlayPrefs } from '../render/planetOverlay'
import type { Action } from '../ui/actions'
import { escapeStep } from '../ui/actions'
import type { Codex, CodexTab } from '../ui/codex'
import { refFor, refKey, type SavedBook } from './savedBodies'
import type { EventFeed } from '../ui/eventFeed'
import type { HelpOverlay } from '../ui/help'
import type { Hud } from '../ui/hud'
import type { Milestones } from '../ui/milestones'
import { say } from '../ui/messages'
import type { Onboarding } from '../ui/onboarding'
import type { FloatingPanels } from '../ui/panels'
import type { GalaxyList } from '../ui/galaxyList'
import type { SettingsPanel } from '../ui/settings'
import type { SpeedControl } from '../ui/speed'
import type { Toasts } from '../ui/toasts'
import type { PlanetToasts, ToastSink } from '../ui/toastPolicy'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { EndedStar } from './endedStar'
import type { NextWorld } from './nextWorld'
import type { PageFlags } from './pageFlags'
import { stepOutOfSystem } from './stepOut'
import type { SelectionControl } from './selectionControl'
import type { SettingsUi } from './settingsWiring'
import type { CivPage } from './civWiring'
import type { GuideControl } from '../ui/guideControl'
import type { HandWiring } from './handWiring'

export interface ActionDeps {
  speed: SpeedControl
  syncSpeed: () => void
  onboarding: Pick<Onboarding, 'notify'>
  milestones: Pick<Milestones, 'markDone'>
  flags: PageFlags
  hud: Pick<Hud, 'stats' | 'setStats'>
  camera: Pick<Camera, 'viewW' | 'centreY' | 'inSystemRange'>
  cam: CameraControl
  closeUp: CloseUp
  selector: SelectionControl
  ended: Pick<EndedStar, 'active' | 'dismiss'>
  settingsUi: Pick<SettingsUi, 'clouds' | 'setClouds'>
  settingsPanel: Pick<SettingsPanel, 'toggleHidden' | 'setHidden' | 'isOpen' | 'uiHidden'>
  overlayPrefs: OverlayPrefs
  overlayToasts: { onEnabled: () => ReturnType<PlanetToasts['observe']> }
  toasts: ToastSink
  toastDisplay: Pick<Toasts, 'clearEvents'>
  nextWorld: NextWorld
  floating: FloatingPanels
  feed: Pick<EventFeed, 'isOpen'>
  help: Pick<HelpOverlay, 'isOpen'>
  guides: Pick<GuideControl, 'isOpen' | 'close' | 'fromKey'>
  codex: Pick<Codex, 'isOpen' | 'toggle' | 'press' | 'close' | 'show' | 'savedNameOf'>
  savedBook: Pick<SavedBook, 'toggle'>
  galaxyList: Pick<GalaxyList, 'isOpen'>
  civs: Pick<CivPage, 'toggleView' | 'nextCiv' | 'toggleWatch' | 'watchActive' | 'stopWatch' | 'questionUp'>
  hand: Pick<HandWiring, 'previewOpen' | 'closePreview'>
  zoomBy: (ax: number, ay: number, factor: number) => void
  now: () => number
  devLog: boolean
}

/* One entry per action. The record type makes a missing action a compile error. */
export function buildActions(d: ActionDeps): Record<Action, () => void> {
  const { speed, syncSpeed, onboarding, milestones, flags, hud, camera, cam, closeUp, selector, ended, settingsUi, settingsPanel, overlayPrefs, overlayToasts, toasts, toastDisplay, nextWorld, floating, feed, help, codex, savedBook, galaxyList, now, devLog } = d
  const pressCodex = (tab: CodexTab): void => {
    if (codex.isOpen) {
      codex.press(tab)
      return
    }
    floating.toggle('codex')
    codex.show(tab)
  }
  const speedChanged = (): void => {
    syncSpeed()
    onboarding.notify('speedChanged', now())
  }
  return {
    pause: () => {
      speed.togglePause()
      speedChanged()
    },
    slower: () => {
      speed.slower()
      speedChanged()
    },
    resetSpeed: () => {
      speed.reset()
      syncSpeed()
    },
    faster: () => {
      speed.faster()
      speedChanged()
      milestones.markDone('stars')
    },
    slowerBand: () => {
      speed.bandSlower()
      speedChanged()
    },
    fasterBand: () => {
      speed.bandFaster()
      speedChanged()
    },
    toggleDarkMatter: () => {
      flags.toggleDarkMatter()
      onboarding.notify('darkMatterToggled', now())
    },
    zoomIn: () => {
      d.zoomBy(camera.viewW / 2, camera.centreY, ZOOM_STEP)
    },
    zoomOut: () => {
      d.zoomBy(camera.viewW / 2, camera.centreY, 1 / ZOOM_STEP)
    },
    resetView: () => {
      cam.resetView()
    },
    diveIn: () => {
      closeUp.diveIn()
    },
    diveOut: () => {
      closeUp.backOutStep()
    },
    clouds: () => {
      settingsUi.setClouds(!settingsUi.clouds)
    },
    help: () => {
      d.guides.close()
      floating.toggle('help')
    },
    guide: () => {
      if (!d.guides.fromKey()) {
        floating.toggle('help')
      }
    },
    planetOverlay: () => {
      if (overlayPrefs.toggle()) {
        toasts.push(overlayToasts.onEnabled())
      }
    },
    nextWorld: () => {
      nextWorld.go()
      milestones.markDone('habitable')
    },
    eventLog: () => {
      pressCodex('story')
    },
    bookmark: () => {
      if (d.civs.questionUp) {
        return
      }
      const ref = refFor(selector.snapshot().star, selector.planet)
      if (ref !== null && savedBook.toggle(ref)) {
        const name = codex.savedNameOf(refKey(ref))
        if (name !== undefined) {
          toasts.push([say('starAdopted', name)])
        }
      }
    },
    devLog: () => {
      if (!devLog) {
        return
      }
      if (floating.toggle('log')) {
        toastDisplay.clearEvents()
      }
    },
    calendar: () => {
      pressCodex('timeline')
    },
    codex: () => {
      floating.toggle('codex')
    },
    galaxies: () => {
      floating.toggle('galaxies')
    },
    civView: () => {
      d.civs.toggleView()
    },
    nextCiv: () => {
      d.civs.nextCiv()
    },
    watchCiv: () => {
      if (!d.civs.questionUp) {
        d.civs.toggleWatch()
      }
    },
    yourStars: () => {
      pressCodex('saved')
    },
    stats: () => {
      hud.setStats(!hud.stats)
    },
    quiet: () => {
      flags.setQuiet(!flags.quiet)
    },
    settings: () => {
      floating.toggle('settings')
    },
    hideUi: () => {
      settingsPanel.toggleHidden()
    },
    toParent: () => {
      closeUp.toParent()
    },
    follow: () => {
      if (ended.active || d.civs.questionUp) {
        return
      }
      selector.toggleFollow()
    },
    deselect: () => {
      switch (escapeStep({ guideOpen: d.guides.isOpen, previewOpen: d.hand.previewOpen, helpOpen: help.isOpen, calendarOpen: codex.isOpen, logOpen: feed.isOpen, galaxiesOpen: galaxyList.isOpen, following: selector.snapshot().following, ended: ended.active, settingsOpen: settingsPanel.isOpen, uiHidden: settingsPanel.uiHidden, asking: d.civs.questionUp, watching: d.civs.watchActive, closeUp: closeUp.stop() !== 'system' && !closeUp.atSystemStop(), systemStop: camera.inSystemRange() && !cam.returning() })) {
        case 'closeGuide':
          d.guides.close()
          break
        case 'closePreview':
          d.hand.closePreview()
          break
        case 'closeSettings':
          floating.close('settings')
          break
        case 'showUi':
          settingsPanel.setHidden(false)
          break
        case 'closeHelp':
          floating.close('help')
          break
        case 'closeCalendar':
          floating.close('codex')
          break
        case 'closeLog':
          floating.close('log')
          break
        case 'closeGalaxies':
          floating.close('galaxies')
          break
        case 'stay':
          break
        case 'dismissEnded':
          ended.dismiss()
          break
        case 'stopWatching':
          d.civs.stopWatch()
          break
        case 'leaveCloseUp':
          closeUp.leave()
          break
        case 'stepOut':
          if (closeUp.pairs.out()) {
            break
          }
          closeUp.selectParentOfMoon()
          stepOutOfSystem(cam, selector)
          break
        case 'stopFollowing':
          cam.cancelMotion()
          selector.stopFollowing('key-escape')
          break
        case 'deselect':
          if (!cam.returning()) {
            cam.cancelMotion()
          }
          selector.clear('key-deselect')
          break
      }
    },
  }
}
