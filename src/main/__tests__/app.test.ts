import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { join } from 'path'
import { initializeApp, createWindow, TOOLBAR_HEIGHT, type LauncherState } from '../app'
import { createUpdaterHandlers } from '../updater'
import { onGameRunningChange, poe2Launch } from '../poe2launch'
import { updateSettings } from '../settings'
import { HOME_URL } from '../navigation'

type Handler = (...args: unknown[]) => void

const mocks = vi.hoisted(() => {
  const makeEmitter = (): {
    on: ReturnType<typeof vi.fn>
    emit: (event: string, ...args: unknown[]) => void
  } => {
    const on = vi.fn()
    return {
      on,
      emit: (event, ...args): void => {
        for (const [name, handler] of on.mock.calls) {
          if (name === event) (handler as Handler)(...args)
        }
      }
    }
  }
  const windowEvents = makeEmitter()
  const toolbarEvents = makeEmitter()
  const contentEvents = makeEmitter()
  const ipcHandlers = new Map<string, Handler>()

  const toolbar = {
    on: toolbarEvents.on,
    send: vi.fn(),
    focus: vi.fn(),
    ipc: { handle: vi.fn((channel: string, handler: Handler) => ipcHandlers.set(channel, handler)) }
  }
  const window = {
    on: windowEvents.on,
    show: vi.fn(),
    loadFile: vi.fn(() => Promise.resolve()),
    loadURL: vi.fn(() => Promise.resolve()),
    isDestroyed: vi.fn(() => false),
    getContentBounds: vi.fn(() => ({ x: 0, y: 0, width: 1280, height: 800 })),
    contentView: { addChildView: vi.fn() },
    webContents: toolbar
  }
  const content = {
    on: contentEvents.on,
    ipc: { on: vi.fn() },
    setWindowOpenHandler: vi.fn(),
    loadURL: vi.fn(() => Promise.resolve()),
    reload: vi.fn(),
    setZoomFactor: vi.fn(),
    getURL: vi.fn(() => ''),
    isDestroyed: vi.fn(() => false),
    close: vi.fn(),
    canGoBack: vi.fn(() => false),
    goBack: vi.fn(),
    clearHistory: vi.fn()
  }
  const view = { webContents: content, setBounds: vi.fn(), setVisible: vi.fn() }

  return {
    windowEvents,
    toolbarEvents,
    contentEvents,
    ipcHandlers,
    window,
    content,
    view,
    BrowserWindow: Object.assign(
      vi.fn(function () {
        return window
      }),
      { getAllWindows: vi.fn(), getFocusedWindow: vi.fn<() => unknown>(() => window) }
    ),
    WebContentsView: vi.fn(function () {
      return view
    }),
    dialog: { showMessageBox: vi.fn(() => Promise.resolve({ response: 0 })) },
    shell: { openExternal: vi.fn(() => Promise.resolve()) },
    app: {
      setName: vi.fn(),
      setPath: vi.fn(),
      getPath: vi.fn(),
      getVersion: vi.fn(() => '0.1.14'),
      whenReady: vi.fn<() => Promise<void>>(),
      on: vi.fn(),
      quit: vi.fn()
    },
    ipcMain: { on: vi.fn() },
    nativeTheme: { themeSource: 'system' },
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
  WebContentsView: mocks.WebContentsView,
  dialog: mocks.dialog,
  ipcMain: mocks.ipcMain,
  shell: mocks.shell,
  nativeTheme: mocks.nativeTheme
}))

vi.mock('@electron-toolkit/utils', () => ({
  electronApp: mocks.electronApp,
  optimizer: mocks.optimizer,
  is: { dev: false }
}))

vi.mock('electron-updater', () => ({
  default: { autoUpdater: mocks.updater }
}))

vi.mock('../poe2launch', () => ({
  poe2Launch: vi.fn(),
  onGameRunningChange: vi.fn((): (() => void) => () => undefined)
}))

vi.mock('../settings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../settings')>()
  return {
    ...actual,
    loadSettings: vi.fn(() => ({ ...actual.DEFAULT_SETTINGS })),
    updateSettings: vi.fn()
  }
})

function action(name: string, value?: unknown): void {
  mocks.ipcHandlers.get('launcher:action')!({}, name, value)
}

function gamepad(name: string): void {
  mocks.ipcHandlers.get('launcher:gamepad')!({}, name)
}

function lastState(): LauncherState {
  const calls = mocks.window.webContents.send.mock.calls
  return calls[calls.length - 1][1] as LauncherState
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.ipcHandlers.clear()
  mocks.window.isDestroyed.mockReturnValue(false)
  mocks.content.isDestroyed.mockReturnValue(false)
  mocks.content.canGoBack.mockReturnValue(false)
  mocks.BrowserWindow.getFocusedWindow.mockReturnValue(mocks.window)
})

describe('initializeApp', () => {
  let ready: Promise<void>
  let resolveReady: () => void

  beforeEach(() => {
    ready = new Promise<void>((resolve) => {
      resolveReady = resolve
    })
    mocks.app.whenReady.mockReturnValue(ready)
    mocks.app.getPath.mockReturnValue('fake-app-data')
  })

  it('keeps the production identity and asks before installing a downloaded update', async () => {
    initializeApp('prod', createUpdaterHandlers(mocks.log))

    expect(mocks.app.setName).not.toHaveBeenCalled()
    expect(mocks.app.setPath).not.toHaveBeenCalled()
    expect(mocks.updater.on.mock.calls.map(([event]) => event)).toEqual([
      'checking-for-update',
      'update-available',
      'update-not-available',
      'download-progress',
      'error',
      'update-downloaded'
    ])

    resolveReady()
    await ready

    expect(mocks.electronApp.setAppUserModelId).toHaveBeenCalledWith('com.drsasimi.poe2launcher')
    mocks.windowEvents.emit('ready-to-show')
    expect(mocks.window.show).toHaveBeenCalledOnce()
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledOnce()

    const [, updateDownloaded] = mocks.updater.on.mock.calls.find(
      ([event]) => event === 'update-downloaded'
    )!
    updateDownloaded()
    expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
    expect(lastState()).toMatchObject({ updateAvailable: true, updateReady: true })

    action('installUpdate')
    expect(mocks.updater.quitAndInstall).toHaveBeenCalledOnce()
  })

  it('refuses to restart for an update while a game launch is busy', async () => {
    initializeApp('prod', createUpdaterHandlers(mocks.log), () => true)
    resolveReady()
    await ready

    mocks.updater.on.mock.calls.find(([event]) => event === 'update-downloaded')![1]()
    action('installUpdate')

    expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
    expect(mocks.dialog.showMessageBox).toHaveBeenCalledOnce()
  })

  it('sets the isolated test identity before readiness and disables all updater activity', async () => {
    initializeApp('test', createUpdaterHandlers(mocks.log))

    expect(mocks.app.setName).toHaveBeenCalledWith('poe2-kakao-launcher-test')
    expect(mocks.app.setPath).toHaveBeenCalledWith(
      'userData',
      join('fake-app-data', 'poe2-kakao-launcher-test')
    )
    expect(mocks.app.setName).toHaveBeenCalledBefore(mocks.app.whenReady)
    expect(mocks.app.setPath).toHaveBeenCalledBefore(mocks.app.whenReady)

    resolveReady()
    await ready

    expect(mocks.electronApp.setAppUserModelId).toHaveBeenCalledWith(
      'com.hangjoo99.poe2launcher.test'
    )
    mocks.windowEvents.emit('ready-to-show')
    expect(mocks.window.show).toHaveBeenCalledOnce()
    expect(mocks.updater.on).not.toHaveBeenCalled()
    expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled()
    action('installUpdate')
    expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
  })
})

describe('createWindow', () => {
  beforeEach(() => {
    createWindow()
  })

  it('places the official site below the local toolbar at 90% zoom and loads /main', () => {
    expect((mocks.WebContentsView.mock.calls[0] as unknown[])[0]).toMatchObject({
      webPreferences: { zoomFactor: 0.9 }
    })
    expect(mocks.view.setBounds).toHaveBeenCalledWith({
      x: 0,
      y: TOOLBAR_HEIGHT,
      width: 1280,
      height: 800 - TOOLBAR_HEIGHT
    })
    expect(mocks.content.loadURL).toHaveBeenCalledWith(HOME_URL)
    expect(mocks.window.loadFile).toHaveBeenCalledOnce()
  })

  it('shows the official site in the light theme regardless of the system theme', () => {
    expect(mocks.nativeTheme.themeSource).toBe('light')
  })

  it('opens Kakao login popups on a white window that keeps the page script after navigation', () => {
    const handler = mocks.content.setWindowOpenHandler.mock.calls[0][0] as (details: {
      url: string
    }) => { action: string; overrideBrowserWindowOptions?: Record<string, unknown> }

    const allowed = handler({ url: 'https://member.kakaogames.com/login' })
    expect(allowed.action).toBe('allow')
    expect(allowed.overrideBrowserWindowOptions).toMatchObject({
      // 검정이면 배경색이 없는 카카오 로그인 페이지의 어두운 글씨가 보이지 않는다.
      backgroundColor: '#ffffff',
      webPreferences: { sandbox: false }
    })
    expect(handler({ url: 'https://example.com/' }).action).toBe('deny')
  })

  it('prevents Kakao starter navigation and forwards the original URL to poe2Launch', () => {
    const url = 'kakaogamesstarter://fakeGame%7CfakeStatus%7CfakeExe%7CfakeToken%7CfakeUser'
    const preventDefault = vi.fn()

    mocks.contentEvents.emit('will-navigate', { preventDefault }, url)

    expect(preventDefault).toHaveBeenCalledOnce()
    expect(poe2Launch).toHaveBeenCalledExactlyOnceWith(mocks.window, url, expect.any(Function))
  })

  it.each([
    'https://pathofexile2.kakaogames.com/main',
    'https://example.invalid/path/kakaogamesstarter://fake'
  ])('does not intercept %s', (url) => {
    const preventDefault = vi.fn()
    mocks.contentEvents.emit('will-navigate', { preventDefault }, url)
    expect(preventDefault).not.toHaveBeenCalled()
    expect(poe2Launch).not.toHaveBeenCalled()
  })

  it('goes back when possible and home otherwise', () => {
    action('back')
    expect(mocks.content.loadURL).toHaveBeenLastCalledWith(HOME_URL)

    mocks.content.canGoBack.mockReturnValue(true)
    action('back')
    expect(mocks.content.goBack).toHaveBeenCalledOnce()
  })

  it('shows a recoverable error for main-frame load failures and retries the failed URL', () => {
    const failed = 'https://pathofexile2.kakaogames.com/news/fake'
    mocks.contentEvents.emit('did-fail-load', {}, -106, 'ERR_INTERNET_DISCONNECTED', failed, true)

    expect(lastState().error).toEqual({ kind: 'load', description: 'ERR_INTERNET_DISCONNECTED' })
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(false)

    action('retry')
    expect(mocks.content.loadURL).toHaveBeenLastCalledWith(failed)
    expect(lastState().error).toBeNull()
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(true)
  })

  it('ignores aborted and sub-frame load failures', () => {
    mocks.contentEvents.emit('did-fail-load', {}, -3, 'ERR_ABORTED', 'https://x.invalid', true)
    mocks.contentEvents.emit('did-fail-load', {}, -106, 'ERR', 'https://x.invalid', false)
    expect(mocks.window.webContents.send).not.toHaveBeenCalled()
  })

  it('shows an error when the page renderer crashes and clears it after navigating', () => {
    mocks.contentEvents.emit('render-process-gone', {}, { reason: 'crashed' })
    expect(lastState().error).toEqual({ kind: 'crash', description: 'crashed' })

    mocks.contentEvents.emit('did-navigate')
    expect(lastState().error).toBeNull()
  })

  it('keeps zoom fixed at 90% and persists the preferred client from the toolbar', () => {
    const zoomKey = { preventDefault: vi.fn() }
    mocks.contentEvents.emit('before-input-event', zoomKey, {
      type: 'keyDown',
      key: '=',
      alt: false,
      control: true
    })
    expect(zoomKey.preventDefault).toHaveBeenCalledOnce()
    mocks.contentEvents.emit('zoom-changed', {}, 'in')
    expect(mocks.content.setZoomFactor).toHaveBeenLastCalledWith(0.9)

    action('setPreferredClient', 'ask')
    expect(updateSettings).toHaveBeenLastCalledWith({ preferredClient: 'ask' })
    action('setPreferredClient', 'bogus')
    expect(updateSettings).toHaveBeenCalledOnce()
    expect(lastState().preferredClient).toBe('ask')
  })

  it('rests the official site while the game runs and restores it when the game exits', async () => {
    const [listener] = vi.mocked(onGameRunningChange).mock.calls.at(-1)!

    listener(true)
    expect(mocks.content.loadURL).toHaveBeenLastCalledWith('about:blank')
    expect(lastState()).toMatchObject({ resting: true, gameRunning: true })
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(false)

    listener(false)
    expect(mocks.content.loadURL).toHaveBeenLastCalledWith(HOME_URL)
    expect(lastState()).toMatchObject({ resting: false, gameRunning: false })
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(true)
    await Promise.resolve()
    expect(mocks.content.clearHistory).toHaveBeenCalledOnce()

    listener(true)
    action('togglePanel')
    action('home')
    expect(mocks.content.loadURL).toHaveBeenLastCalledWith(HOME_URL)
    expect(lastState()).toMatchObject({ resting: false, panelOpen: false, gameRunning: true })
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(true)
    const loads = mocks.content.loadURL.mock.calls.length
    listener(false)
    expect(mocks.content.loadURL.mock.calls.length).toBe(loads)
  })

  it('runs gamepad navigation only while a launcher window is focused and no game runs', () => {
    gamepad('home')
    expect(mocks.content.loadURL).toHaveBeenLastCalledWith(HOME_URL)
    gamepad('reload')
    expect(mocks.content.reload).toHaveBeenCalledOnce()
    gamepad('focusToolbar')
    expect(mocks.window.webContents.focus).toHaveBeenCalledOnce()
    gamepad('togglePanel')
    expect(lastState().panelOpen).toBe(false)

    mocks.BrowserWindow.getFocusedWindow.mockReturnValue(null)
    gamepad('reload')
    expect(mocks.content.reload).toHaveBeenCalledOnce()

    mocks.BrowserWindow.getFocusedWindow.mockReturnValue(mocks.window)
    const [listener] = vi.mocked(onGameRunningChange).mock.calls.at(-1)!
    listener(true)
    action('home')
    const loads = mocks.content.loadURL.mock.calls.length
    gamepad('home')
    gamepad('back')
    expect(mocks.content.loadURL.mock.calls.length).toBe(loads)

    listener(false)
    gamepad('reload')
    expect(mocks.content.reload).toHaveBeenCalledTimes(2)
  })

  it('handles navigation shortcuts from the page', () => {
    const preventDefault = vi.fn()
    mocks.contentEvents.emit(
      'before-input-event',
      { preventDefault },
      { type: 'keyDown', key: 'F5', alt: false, control: false }
    )
    expect(preventDefault).toHaveBeenCalledOnce()
    expect(mocks.content.reload).toHaveBeenCalledOnce()
  })

  it('lets the toolbar, Back and Escape close frameless site popups', () => {
    const makePopup = (): {
      emit: (event: string, ...args: unknown[]) => void
      popup: Record<string, unknown>
    } => {
      const events = new Map<string, Handler>()
      const listeners: Array<[string, Handler]> = []
      const popup = {
        on: vi.fn((event: string, handler: Handler) => events.set(event, handler)),
        isDestroyed: vi.fn(() => false),
        close: vi.fn(() => events.get('closed')?.()),
        webContents: {
          on: vi.fn((event: string, handler: Handler) => listeners.push([event, handler])),
          ipc: { on: vi.fn() },
          setWindowOpenHandler: vi.fn(),
          getURL: vi.fn(() => 'https://pathofexile2.kakaogames.com/main')
        }
      }
      const emit = (event: string, ...args: unknown[]): void => {
        for (const [name, handler] of listeners) if (name === event) handler(...args)
      }
      return { emit, popup }
    }

    const first = makePopup()
    const second = makePopup()
    mocks.contentEvents.emit('did-create-window', first.popup)
    first.emit('did-create-window', second.popup)
    expect(lastState().popupOpen).toBe(true)

    action('back')
    expect(second.popup.close).toHaveBeenCalledOnce()
    expect(first.popup.close).not.toHaveBeenCalled()
    expect(mocks.content.goBack).not.toHaveBeenCalled()

    const escape = { preventDefault: vi.fn() }
    first.emit('before-input-event', escape, { type: 'keyDown', key: 'Escape' })
    expect(escape.preventDefault).toHaveBeenCalledOnce()
    expect(first.popup.close).toHaveBeenCalledOnce()
    expect(lastState().popupOpen).toBe(false)

    const third = makePopup()
    mocks.contentEvents.emit('did-create-window', third.popup)
    action('home')
    expect(third.popup.close).toHaveBeenCalledOnce()
    expect(mocks.content.loadURL).toHaveBeenLastCalledWith(HOME_URL)
    expect(lastState().popupOpen).toBe(false)
  })

  it('ignores unknown toolbar actions', () => {
    action('bogus')
    expect(mocks.window.webContents.send).not.toHaveBeenCalled()
  })

  function openPicker(
    candidates = [
      {
        installPath: 'Z:\\compatdata\\123\\pfx\\drive_c\\Kakaogames\\Path of Exile2',
        steamItem: '123',
        displayPath: 'C:\\Kakaogames\\Path of Exile2'
      }
    ]
  ): Promise<unknown> {
    mocks.contentEvents.emit(
      'will-navigate',
      { preventDefault: vi.fn(), isMainFrame: true },
      'kakaogamesstarter://fakeGame%7CfakeStatus%7CfakeExe%7CfakeToken%7CfakeUser'
    )
    return vi.mocked(poe2Launch).mock.calls.at(-1)![2](candidates)
  }

  it('hides the remote site and accepts only a current main-issued candidate id', async () => {
    action('selectInstall', 'C:\\arbitrary')
    expect(mocks.window.webContents.send).not.toHaveBeenCalled()
    const selection = openPicker()
    const rows = lastState().installPrompt!
    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatchObject({
      label: 'C:\\Kakaogames\\Path of Exile2',
      detail: expect.stringContaining('다른 Steam 항목에 설치됨 · 동작 미확인')
    })
    expect(rows[0]).not.toHaveProperty('installPath')
    expect(rows.at(-1)).toMatchObject({ label: '취소', safe: true })
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(false)
    expect(mocks.window.webContents.focus).toHaveBeenCalledOnce()
    action('selectInstall', 'C:\\arbitrary')
    mocks.contentEvents.emit(
      'before-input-event',
      { preventDefault: vi.fn() },
      { type: 'keyDown', key: 'BrowserBack' }
    )
    expect(lastState().installPrompt).not.toBeNull()
    action('selectInstall', rows[0].id)
    await expect(selection).resolves.toEqual({
      kind: 'candidate',
      installPath: 'Z:\\compatdata\\123\\pfx\\drive_c\\Kakaogames\\Path of Exile2'
    })
    expect(lastState().installPrompt).toBeNull()
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(true)

    const next = openPicker([])
    expect(lastState().installPrompt).toHaveLength(3)
    action('selectInstall', rows[0].id)
    expect(lastState().installPrompt).not.toBeNull()
    action('selectInstall', lastState().installPrompt!.at(-1)!.id)
    await expect(next).resolves.toEqual({ kind: 'cancel' })
  })

  it('only accepts picker gamepad input when focused and from the allow-list', async () => {
    const selection = openPicker()
    const candidateId = lastState().installPrompt![0].id
    const gamepadWithValue = (name: string, value: unknown): void => {
      mocks.ipcHandlers.get('launcher:gamepad')!({}, name, value)
    }
    gamepadWithValue('selectInstall', 'invalid')
    gamepad('installUpdate')
    gamepad('home')
    expect(lastState().installPrompt).not.toBeNull()
    mocks.BrowserWindow.getFocusedWindow.mockReturnValue(null)
    gamepadWithValue('selectInstall', candidateId)
    gamepad('back')
    expect(lastState().installPrompt).not.toBeNull()
    mocks.BrowserWindow.getFocusedWindow.mockReturnValue(mocks.window)
    gamepad('back')
    await expect(selection).resolves.toEqual({ kind: 'cancel' })
    expect(mocks.content.goBack).not.toHaveBeenCalled()

    const next = openPicker()
    gamepadWithValue('selectInstall', lastState().installPrompt![0].id)
    await expect(next).resolves.toMatchObject({ kind: 'candidate' })
  })

  it('resolves the empty picker setup and manual choices and cancels on window close', async () => {
    const setup = openPicker([])
    action('selectInstall', lastState().installPrompt![0].id)
    await expect(setup).resolves.toEqual({ kind: 'setup' })

    const manual = openPicker([])
    action('selectInstall', lastState().installPrompt![1].id)
    await expect(manual).resolves.toEqual({ kind: 'manual' })

    const pending = openPicker([])
    mocks.windowEvents.emit('closed')
    await expect(pending).resolves.toEqual({ kind: 'cancel' })
  })

  it('quits only after confirmation and lets any other control cancel the prompt', () => {
    action('confirmQuit')
    expect(mocks.app.quit).not.toHaveBeenCalled()

    action('quit')
    expect(lastState().quitPrompt).toBe('confirm')
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(false)
    action('back')
    expect(lastState().quitPrompt).toBeNull()
    expect(mocks.content.goBack).not.toHaveBeenCalled()
    expect(mocks.view.setVisible).toHaveBeenLastCalledWith(true)

    action('quit')
    action('cancelQuit')
    expect(lastState().quitPrompt).toBeNull()
    expect(mocks.app.quit).not.toHaveBeenCalled()

    action('togglePanel')
    action('quit')
    expect(lastState()).toMatchObject({ quitPrompt: 'confirm', panelOpen: false })
    action('confirmQuit')
    expect(mocks.app.quit).toHaveBeenCalledOnce()
  })

  it('blocks quitting while the game runs or a launch is in progress', () => {
    const [listener] = vi.mocked(onGameRunningChange).mock.calls.at(-1)!
    action('quit')
    listener(true)
    expect(lastState().quitPrompt).toBe('blocked')
    action('confirmQuit')
    expect(mocks.app.quit).not.toHaveBeenCalled()
    action('cancelQuit')
    action('quit')
    expect(lastState().quitPrompt).toBe('blocked')

    let busy = true
    createWindow({ isLaunchBusy: () => busy })
    action('quit')
    expect(lastState().quitPrompt).toBe('blocked')
    action('cancelQuit')
    busy = false
    action('quit')
    busy = true
    action('confirmQuit')
    expect(lastState().quitPrompt).toBe('blocked')
    expect(mocks.app.quit).not.toHaveBeenCalled()
  })
})

describe('Steam keyboard', () => {
  const KEYBOARD_URL = 'steam://open/keyboard'
  let textFocus: (event: unknown) => void

  const focusFrom = (url: string): void => textFocus({ senderFrame: { url } })

  beforeEach(() => {
    vi.stubEnv('STEAM_COMPAT_DATA_PATH', '/home/deck/.local/share/Steam/steamapps/compatdata/999')
    vi.stubEnv('XDG_CURRENT_DESKTOP', 'gamescope')
    createWindow()
    textFocus = mocks.content.ipc.on.mock.calls.find(
      ([channel]) => channel === 'launcher:text-focus'
    )![1] as (event: unknown) => void
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('opens the Steam keyboard when a Kakao login field gets focus', () => {
    focusFrom('https://accounts.kakao.com/login')
    expect(mocks.shell.openExternal).toHaveBeenCalledExactlyOnceWith(KEYBOARD_URL)
  })

  it('ignores focus reports from pages outside the Kakao domains or without a frame', () => {
    focusFrom('https://evil.example/?x=kakao.com')
    focusFrom('http://accounts.kakao.com/login')
    textFocus({})
    expect(mocks.shell.openExternal).not.toHaveBeenCalled()
  })

  it('stays quiet in desktop mode and on a plain Windows PC', () => {
    vi.stubEnv('XDG_CURRENT_DESKTOP', 'KDE')
    focusFrom('https://accounts.kakao.com/login')
    vi.stubEnv('XDG_CURRENT_DESKTOP', '')
    vi.stubEnv('STEAM_COMPAT_DATA_PATH', '')
    focusFrom('https://accounts.kakao.com/login')
    expect(mocks.shell.openExternal).not.toHaveBeenCalled()
  })

  it('can be turned off and back on, and the choice is saved', () => {
    action('setAutoKeyboard', false)
    expect(lastState().autoKeyboard).toBe(false)
    expect(updateSettings).toHaveBeenCalledWith({ autoKeyboard: false })
    focusFrom('https://accounts.kakao.com/login')
    expect(mocks.shell.openExternal).not.toHaveBeenCalled()
    action('setAutoKeyboard', true)
    focusFrom('https://accounts.kakao.com/login')
    expect(mocks.shell.openExternal).toHaveBeenCalledOnce()
    action('setAutoKeyboard', 'yes')
    expect(lastState().autoKeyboard).toBe(true)
  })

  it('opens the keyboard from the toolbar button even when automatic opening is off', () => {
    action('setAutoKeyboard', false)
    action('openKeyboard')
    action('openKeyboard')
    expect(mocks.shell.openExternal).toHaveBeenCalledTimes(2)
    expect(mocks.shell.openExternal).toHaveBeenCalledWith(KEYBOARD_URL)
  })
})

describe('update status', () => {
  let ready: Promise<void>
  let resolveReady: () => void

  const emit = (event: string, ...args: unknown[]): void => {
    const [, handler] = mocks.updater.on.mock.calls.find(([name]) => name === event)! as [
      string,
      (...values: unknown[]) => void
    ]
    handler(...args)
  }

  beforeEach(async () => {
    ready = new Promise<void>((resolve) => {
      resolveReady = resolve
    })
    mocks.app.whenReady.mockReturnValue(ready)
    mocks.app.getPath.mockReturnValue('fake-app-data')
    initializeApp('prod', createUpdaterHandlers(mocks.log))
    resolveReady()
    await ready
  })

  it('starts idle with the current version and follows the updater events', () => {
    const initial = mocks.ipcHandlers.get('launcher:get-state')!({}) as unknown as LauncherState
    expect(initial).toMatchObject({ appVersion: '0.1.14', update: { phase: 'idle' } })

    emit('checking-for-update')
    expect(lastState().update).toEqual({ phase: 'checking', version: undefined })
    emit('update-available', { version: '0.2.0' })
    expect(lastState().update).toMatchObject({ phase: 'available', version: '0.2.0' })
    emit('download-progress', { percent: 41.6 })
    expect(lastState().update).toMatchObject({
      phase: 'downloading',
      percent: 42,
      version: '0.2.0'
    })
    emit('update-downloaded', { version: '0.2.0' })
    expect(lastState().update).toMatchObject({ phase: 'ready', version: '0.2.0', lastOk: true })
    expect(lastState().update.checkedAt).toBeTypeOf('number')
    expect(lastState().updateReady).toBe(true)
  })

  it('reports the latest version and a failed check', () => {
    emit('update-not-available')
    expect(lastState().update.phase).toBe('latest')
    emit('error', new Error('offline'))
    expect(lastState().update.phase).toBe('error')
    expect(lastState().updateReady).toBe(false)
  })

  it('checks on demand, but not while a check or download is in flight or an update is ready', () => {
    mocks.windowEvents.emit('ready-to-show')
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledTimes(1)

    emit('update-not-available')
    action('checkUpdate')
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledTimes(2)

    emit('checking-for-update')
    action('checkUpdate')
    emit('download-progress', { percent: 10 })
    action('checkUpdate')
    emit('update-downloaded', { version: '0.2.0' })
    action('checkUpdate')
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledTimes(2)

    emit('error', new Error('offline'))
    action('checkUpdate')
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledTimes(3)
  })

  it('shows updates as off and ignores the check when no updater exists', () => {
    createWindow()
    const state = mocks.ipcHandlers.get('launcher:get-state')!({}) as unknown as LauncherState
    expect(state.update.phase).toBe('off')
    const before = mocks.updater.checkForUpdates.mock.calls.length
    action('checkUpdate')
    expect(mocks.updater.checkForUpdates.mock.calls.length).toBe(before)
  })
})
