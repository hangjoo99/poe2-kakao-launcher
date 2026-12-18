import { app, BrowserWindow, WebContentsView, dialog, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { poe2Launch } from './poe2launch'
import type { UpdaterHandlers } from './updater'
import { loadSettings, updateSettings, type PreferredClient, type Settings } from './settings'
import {
  HOME_URL,
  goBackOrHome,
  isReportableLoadFailure,
  nextZoom,
  shortcutFor,
  type NavigationAction
} from './navigation'

export const TOOLBAR_HEIGHT = 48
const REMOTE_PRELOAD = '../preload/index.cjs'
const TOOLBAR_PRELOAD = '../preload/toolbar.cjs'

export interface LauncherState {
  zoomFactor: number
  preferredClient: PreferredClient
  panelOpen: boolean
  error: { kind: 'load' | 'crash'; description: string } | null
  updateReady: boolean
  updateAvailable: boolean
  popupOpen: boolean
}

export type ToolbarAction =
  | NavigationAction
  | 'retry'
  | 'togglePanel'
  | 'setPreferredClient'
  | 'installUpdate'
  | 'closePopup'

const TOOLBAR_ACTIONS: readonly ToolbarAction[] = [
  'back',
  'home',
  'reload',
  'zoomIn',
  'zoomOut',
  'zoomReset',
  'focusToolbar',
  'retry',
  'togglePanel',
  'setPreferredClient',
  'installUpdate',
  'closePopup'
]

const PREFERRED_CLIENTS: readonly PreferredClient[] = ['kakao', 'global', 'ask']

export interface WindowOptions {
  updater?: UpdaterHandlers
  isLaunchBusy?: () => boolean
  updateReady?: boolean
}

export interface WindowController {
  window: BrowserWindow
  markUpdateReady: () => void
}

function saveSettings(patch: Partial<Omit<Settings, 'schemaVersion'>>): void {
  try {
    updateSettings(patch)
  } catch (error) {
    console.warn('Unable to save settings:', error)
  }
}

export function createWindow(options: WindowOptions = {}): WindowController {
  const settings = loadSettings()
  const state: LauncherState = {
    zoomFactor: settings.zoomFactor,
    preferredClient: settings.preferredClient,
    panelOpen: false,
    error: null,
    updateReady: options.updateReady ?? false,
    updateAvailable: options.updater !== undefined,
    popupOpen: false
  }
  let retryUrl: string | null = null
  // 사이트가 연 팝업은 테두리가 없어 스스로 닫을 방법이 없다. 툴바와 단축키로 닫을 수 있게 추적한다.
  const popups: BrowserWindow[] = []

  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0d0d10',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, TOOLBAR_PRELOAD),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  const content = new WebContentsView({
    webPreferences: {
      preload: join(__dirname, REMOTE_PRELOAD),
      sandbox: false,
      // 홈페이지는 CSS 너비 1280px 이하에서 게임 시작 버튼이 없는 모바일 레이아웃으로 바뀐다.
      // 스팀덱(1280x800)에서도 PC 레이아웃이 나오도록 기본 90%로 축소한다.
      zoomFactor: settings.zoomFactor
    }
  })
  const web = content.webContents
  mainWindow.contentView.addChildView(content)

  const layout = (): void => {
    const { width, height } = mainWindow.getContentBounds()
    content.setBounds({
      x: 0,
      y: TOOLBAR_HEIGHT,
      width,
      height: Math.max(0, height - TOOLBAR_HEIGHT)
    })
  }
  layout()
  mainWindow.on('resize', layout)

  const publish = (): void => {
    if (mainWindow.isDestroyed() || web.isDestroyed()) return
    state.popupOpen = popups.length > 0
    content.setVisible(!state.panelOpen && state.error === null)
    mainWindow.webContents.send('launcher:state', state)
  }

  const closeTopPopup = (): boolean => {
    const popup = popups.pop()
    if (!popup) return false
    if (!popup.isDestroyed()) popup.close()
    return true
  }

  const load = (url: string): void => {
    // 실패는 did-fail-load에서 화면으로 알린다.
    web.loadURL(url).catch(() => undefined)
  }

  const runAction = (action: ToolbarAction, value?: unknown): void => {
    switch (action) {
      case 'back':
        state.panelOpen = false
        if (closeTopPopup()) break
        state.error = null
        goBackOrHome(web)
        break
      case 'closePopup':
        closeTopPopup()
        break
      case 'home':
        state.panelOpen = false
        state.error = null
        while (closeTopPopup()) {
          // 모든 팝업을 닫는다.
        }
        load(HOME_URL)
        break
      case 'reload':
      case 'retry':
        if (state.error && retryUrl) {
          state.error = null
          load(retryUrl)
        } else {
          state.error = null
          web.reload()
        }
        break
      case 'zoomIn':
      case 'zoomOut':
      case 'zoomReset':
        state.zoomFactor = nextZoom(state.zoomFactor, action)
        web.setZoomFactor(state.zoomFactor)
        saveSettings({ zoomFactor: state.zoomFactor })
        break
      case 'focusToolbar':
        mainWindow.webContents.focus()
        break
      case 'togglePanel':
        state.panelOpen = !state.panelOpen
        break
      case 'setPreferredClient':
        if (PREFERRED_CLIENTS.includes(value as PreferredClient)) {
          state.preferredClient = value as PreferredClient
          saveSettings({ preferredClient: state.preferredClient })
        }
        break
      case 'installUpdate':
        if (!state.updateReady || !options.updater) break
        if (options.isLaunchBusy?.()) {
          void dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'Path of Exile 2',
            message: '게임 실행 중에는 업데이트를 적용할 수 없습니다.',
            detail: '게임을 종료한 뒤 다시 눌러주세요. 런처를 종료할 때도 자동으로 적용됩니다.'
          })
          break
        }
        options.updater.install()
        break
    }
    publish()
  }

  mainWindow.webContents.ipc.handle(
    'launcher:action',
    (_event, action: unknown, value: unknown) => {
      if (TOOLBAR_ACTIONS.includes(action as ToolbarAction)) {
        runAction(action as ToolbarAction, value)
      }
    }
  )
  mainWindow.webContents.ipc.handle('launcher:get-state', () => {
    return state
  })

  const onInput = (event: Electron.Event, input: Electron.Input): void => {
    const action = shortcutFor(input)
    if (action) {
      event.preventDefault()
      runAction(action)
    }
  }
  web.on('before-input-event', onInput)
  mainWindow.webContents.on('before-input-event', onInput)

  web.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isReportableLoadFailure(errorCode, isMainFrame)) return
    retryUrl = validatedURL || retryUrl
    state.error = { kind: 'load', description: errorDescription }
    publish()
  })
  web.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return
    retryUrl = web.getURL() || HOME_URL
    state.error = { kind: 'crash', description: details.reason }
    publish()
  })
  web.on('did-navigate', () => {
    web.setZoomFactor(state.zoomFactor)
    state.error = null
    retryUrl = null
    publish()
  })
  web.on('did-navigate-in-page', publish)

  const trackPopup = (popup: BrowserWindow): void => {
    popups.push(popup)
    popup.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && (input.key === 'Escape' || shortcutFor(input) === 'back')) {
        event.preventDefault()
        popup.close()
      }
    })
    popup.webContents.on('did-create-window', trackPopup)
    popup.on('closed', () => {
      const index = popups.indexOf(popup)
      if (index !== -1) popups.splice(index, 1)
      publish()
    })
    publish()
  }
  web.on('did-create-window', trackPopup)

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    options.updater?.onReadyToShow()
  })

  mainWindow.on('closed', () => {
    if (!web.isDestroyed()) web.close()
  })

  web.setWindowOpenHandler((details) => {
    if (details.url.includes('kakaogames.com')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          frame: false,
          fullscreenable: false,
          parent: mainWindow,
          backgroundColor: 'black',
          webPreferences: {
            preload: join(__dirname, REMOTE_PRELOAD)
          }
        }
      }
    }
    return { action: 'deny' }
  })

  web.on('will-navigate', (event, url) => {
    if (url.startsWith('kakaogamesstarter://')) {
      // Origin Event Cancel
      event.preventDefault()

      void poe2Launch(mainWindow, url)
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  load(HOME_URL)

  return {
    window: mainWindow,
    markUpdateReady: (): void => {
      state.updateReady = true
      publish()
    }
  }
}

export function initializeApp(
  channel: 'prod' | 'test',
  updater?: UpdaterHandlers,
  isLaunchBusy?: () => boolean
): void {
  const isTestChannel = channel === 'test'
  // 테스트 빌드가 upstream 릴리스로 자동 업데이트되어 덮어써지지 않게 한다.
  const activeUpdater = isTestChannel ? undefined : updater
  const controllers = new Set<WindowController>()
  let updateReady = false

  // 테스트 빌드는 기존 설치의 설정·세션·로그·설치 경로 캐시를 건드리지 않도록 이름과 userData를 분리한다.
  if (isTestChannel) {
    app.setName('poe2-kakao-launcher-test')
    app.setPath('userData', join(app.getPath('appData'), 'poe2-kakao-launcher-test'))
  }

  const openWindow = (): void => {
    const controller = createWindow({ updater: activeUpdater, isLaunchBusy, updateReady })
    controllers.add(controller)
    controller.window.on('closed', () => controllers.delete(controller))
  }

  // This method will be called when Electron has finished
  // initialization and is ready to create browser windows.
  // Some APIs can only be used after this event occurs.
  app.whenReady().then(() => {
    // Set app user model id for windows
    electronApp.setAppUserModelId(
      isTestChannel ? 'com.hangjoo99.poe2launcher.test' : 'com.drsasimi.poe2launcher'
    )

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })

    // IPC test
    ipcMain.on('ping', () => console.log('pong'))

    openWindow()

    app.on('activate', function () {
      // On macOS it's common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (BrowserWindow.getAllWindows().length === 0) openWindow()
    })
  })

  // Quit when all windows are closed, except on macOS. There, it's common
  // for applications and their menu bar to stay active until the user quits
  // explicitly with Cmd + Q.
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  activeUpdater?.registerListeners(() => {
    updateReady = true
    controllers.forEach((controller) => controller.markUpdateReady())
  })
}
