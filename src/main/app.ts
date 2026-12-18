import { app, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { poe2Launch } from './poe2launch'
import type { UpdaterHandlers } from './updater'

export function createWindow(onReadyToShow?: () => void): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
      // 홈페이지는 너비 1280px 이하에서 게임 시작 버튼이 없는 모바일 레이아웃으로 바뀐다.
      // 스팀덱(1280x800)에서도 PC 레이아웃이 나오도록 축소해 CSS 너비를 약 1422px로 만든다.
      zoomFactor: 0.9
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    onReadyToShow?.()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (details.url.includes('kakaogames.com')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          frame: false,
          fullscreenable: false,
          parent: mainWindow,
          backgroundColor: 'black',
          webPreferences: {
            preload: join(__dirname, '../preload/index.mjs')
          }
        }
      }
    }
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('kakaogamesstarter://')) {
      // Origin Event Cancel
      event.preventDefault()

      void poe2Launch(mainWindow, url)
    }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  // 루트(/)는 게임 시작 버튼이 없는 poe2.kakaogames.com 으로 리다이렉트되므로 /main 으로 직접 진입
  mainWindow.loadURL('https://pathofexile2.kakaogames.com/main')
}

export function initializeApp(channel: 'prod' | 'test', updater?: UpdaterHandlers): void {
  const isTestChannel = channel === 'test'
  // 테스트 빌드가 upstream 릴리스로 자동 업데이트되어 덮어써지지 않게 한다.
  const activeUpdater = isTestChannel ? undefined : updater

  // 테스트 빌드는 기존 설치의 설정·세션·로그·설치 경로 캐시를 건드리지 않도록 이름과 userData를 분리한다.
  if (isTestChannel) {
    app.setName('poe2-kakao-launcher-test')
    app.setPath('userData', join(app.getPath('appData'), 'poe2-kakao-launcher-test'))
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

    createWindow(activeUpdater?.onReadyToShow)

    app.on('activate', function () {
      // On macOS it's common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (BrowserWindow.getAllWindows().length === 0) createWindow(activeUpdater?.onReadyToShow)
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

  activeUpdater?.registerListeners()
}
