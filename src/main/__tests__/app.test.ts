import { beforeEach, describe, expect, it, vi } from 'vitest'
import { join } from 'path'
import { initializeApp, createWindow } from '../app'
import { createUpdaterHandlers } from '../updater'
import { poe2Launch } from '../poe2launch'

const mocks = vi.hoisted(() => {
  const window = {
    on: vi.fn<(event: string, handler: () => void) => void>(),
    show: vi.fn(),
    loadURL: vi.fn(),
    webContents: {
      setWindowOpenHandler: vi.fn(),
      on: vi.fn<
        (
          event: string,
          handler: (event: { preventDefault: () => void }, url: string) => void
        ) => void
      >()
    }
  }

  return {
    window,
    BrowserWindow: Object.assign(
      vi.fn(function () {
        return window
      }),
      { getAllWindows: vi.fn() }
    ),
    app: {
      setName: vi.fn(),
      setPath: vi.fn(),
      getPath: vi.fn(),
      whenReady: vi.fn<() => Promise<void>>(),
      on: vi.fn(),
      quit: vi.fn()
    },
    ipcMain: { on: vi.fn() },
    electronApp: { setAppUserModelId: vi.fn() },
    optimizer: { watchWindowShortcuts: vi.fn() },
    updater: {
      on: vi.fn<(event: string, handler: () => void) => void>(),
      checkForUpdates: vi.fn(),
      quitAndInstall: vi.fn()
    },
    log: { info: vi.fn(), error: vi.fn() }
  }
})

vi.mock('electron', () => ({
  app: mocks.app,
  BrowserWindow: mocks.BrowserWindow,
  ipcMain: mocks.ipcMain
}))

vi.mock('@electron-toolkit/utils', () => ({
  electronApp: mocks.electronApp,
  optimizer: mocks.optimizer
}))

vi.mock('electron-updater', () => ({
  default: { autoUpdater: mocks.updater }
}))

vi.mock('../poe2launch', () => ({ poe2Launch: vi.fn() }))

function emitReadyToShow(): void {
  const [, handler] = mocks.window.on.mock.calls.find(([event]) => event === 'ready-to-show')!
  handler()
}

function emitWillNavigate(url: string, preventDefault: () => void): void {
  const [, handler] = mocks.window.webContents.on.mock.calls.find(
    ([event]) => event === 'will-navigate'
  )!
  handler({ preventDefault }, url)
}

describe('initializeApp', () => {
  let ready: Promise<void>
  let resolveReady: () => void

  beforeEach(() => {
    vi.resetAllMocks()
    ready = new Promise<void>((resolve) => {
      resolveReady = resolve
    })
    mocks.app.whenReady.mockReturnValue(ready)
    mocks.app.getPath.mockReturnValue('fake-app-data')
  })

  it('keeps the production identity and updater lifecycle', async () => {
    initializeApp('prod', createUpdaterHandlers(mocks.log))

    expect(mocks.app.setName).not.toHaveBeenCalled()
    expect(mocks.app.setPath).not.toHaveBeenCalled()
    expect(mocks.updater.on.mock.calls.map(([event]) => event)).toEqual([
      'checking-for-update',
      'error',
      'update-downloaded'
    ])
    expect(mocks.BrowserWindow).not.toHaveBeenCalled()

    resolveReady()
    await ready

    expect(mocks.electronApp.setAppUserModelId).toHaveBeenCalledWith('com.drsasimi.poe2launcher')
    expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled()
    emitReadyToShow()
    expect(mocks.window.show).toHaveBeenCalledOnce()
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledOnce()

    const [, updateDownloaded] = mocks.updater.on.mock.calls.find(
      ([event]) => event === 'update-downloaded'
    )!
    updateDownloaded()
    expect(mocks.updater.quitAndInstall).toHaveBeenCalledOnce()
  })

  it('sets the isolated test identity before readiness and disables all updater activity', async () => {
    initializeApp('test', createUpdaterHandlers(mocks.log))

    expect(mocks.app.setName).toHaveBeenCalledWith('poe2-kakao-launcher-test')
    expect(mocks.app.getPath).toHaveBeenCalledWith('appData')
    expect(mocks.app.setPath).toHaveBeenCalledWith(
      'userData',
      join('fake-app-data', 'poe2-kakao-launcher-test')
    )
    expect(mocks.app.setName).toHaveBeenCalledBefore(mocks.app.whenReady)
    expect(mocks.app.setPath).toHaveBeenCalledBefore(mocks.app.whenReady)
    expect(mocks.BrowserWindow).not.toHaveBeenCalled()

    resolveReady()
    await ready

    expect(mocks.electronApp.setAppUserModelId).toHaveBeenCalledWith(
      'com.hangjoo99.poe2launcher.test'
    )
    emitReadyToShow()
    expect(mocks.window.show).toHaveBeenCalledOnce()
    expect(mocks.updater.on).not.toHaveBeenCalled()
    expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled()
    expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
  })
})

describe('createWindow navigation', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    createWindow()
  })

  it('prevents Kakao starter navigation and forwards the original URL to poe2Launch', () => {
    const url = 'kakaogamesstarter://fakeGame%7CfakeStatus%7CfakeExe%7CfakeToken%7CfakeUser'
    const preventDefault = vi.fn()

    emitWillNavigate(url, preventDefault)

    expect(preventDefault).toHaveBeenCalledOnce()
    expect(poe2Launch).toHaveBeenCalledExactlyOnceWith(mocks.window, url)
    expect(preventDefault).toHaveBeenCalledBefore(vi.mocked(poe2Launch))
  })

  it.each([
    'https://pathofexile2.kakaogames.com/main',
    'https://example.invalid/path/kakaogamesstarter://fake'
  ])('does not intercept %s', (url) => {
    const preventDefault = vi.fn()

    emitWillNavigate(url, preventDefault)

    expect(preventDefault).not.toHaveBeenCalled()
    expect(poe2Launch).not.toHaveBeenCalled()
  })
})
