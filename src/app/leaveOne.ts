import { escapeStep } from '../ui/actions'
import type { ActionDeps } from './actionTable'
import { stepOutOfSystem } from './stepOut'

type LeaveDeps = Pick<ActionDeps, 'guides' | 'hand' | 'help' | 'codex' | 'feed' | 'galaxyList' | 'selector' | 'ended' | 'settingsPanel' | 'civs' | 'closeUp' | 'camera' | 'cam' | 'floating'>

/* One press of Esc: the nearest thing that is open or held is left (the order: escapeStep in ui/actions.ts). */
export function leaveOne(d: LeaveDeps): void {
  const { help, codex, feed, galaxyList, selector, ended, settingsPanel, closeUp, camera, cam, floating } = d
  switch (escapeStep({ guideOpen: d.guides.isOpen, previewOpen: d.hand.previewOpen, helpOpen: help.isOpen, calendarOpen: codex.isOpen, logOpen: feed.isOpen, galaxiesOpen: galaxyList.isOpen, following: selector.snapshot().following, ended: ended.active, settingsOpen: settingsPanel.isOpen, uiHidden: settingsPanel.uiHidden, storyOpen: d.civs.storyOpen, asking: d.civs.questionUp, peopleEnded: d.civs.endedStands, watching: d.civs.watchActive, closeUp: closeUp.stop() !== 'system' && !closeUp.atSystemStop(), systemStop: camera.inSystemRange() && !cam.returning() })) {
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
    case 'closeStory':
      d.civs.closeStory()
      break
    case 'stay':
      break
    case 'dismissEnded':
      ended.dismiss()
      break
    case 'closePeople':
      d.civs.closePeople()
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
      d.civs.deselected()
      break
  }
}
