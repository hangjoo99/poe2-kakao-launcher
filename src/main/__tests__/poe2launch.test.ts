import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { app, dialog, type BrowserWindow } from 'electron'
import * as fs from 'fs'
import { spawn, type ChildProcess } from 'child_process'
import { EventEmitter } from 'events'
import { download, CancelError } from 'electron-dl'
import { isLaunchActive, onGameRunningChange, poe2Launch } from '../poe2launch'
import type { PreferredClient } from '../settings'

vi.mock('electron', () => ({
  app: { getPath: vi.fn() },
  dialog: { showMessageBox: vi.fn(), showOpenDialog: vi.fn() }
}))

vi.mock('fs', () => ({
  readFileSync: vi.fn(),
  promises: {
    readFile: vi.fn(),
    stat: vi.fn(),
    readdir: vi.fn(),
    mkdir: vi.fn(),
    writeFile: vi.fn()
  }
}))

vi.mock('child_process', () => ({ spawn: vi.fn() }))

vi.mock('electron-dl', () => ({
  download: vi.fn(),
  CancelError: class extends Error {}
}))

const installPath = 'C:\\Fake Games\\Path of Exile2'
const executable = 'C:\\Fake Games\\Path of Exile2\\PathOfExile_x64_KG.exe'
const launchUrl = 'kakaogamesstarter://fakeGame%7CfakeStatus%7CfakeExe%7Cfake%20token%7CfakeUser'
const win = {} as BrowserWindow
const missing = Object.assign(new Error('Not found'), { code: 'ENOENT' })

function setPreference(preferredClient: PreferredClient): void {
  vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify({ preferredClient }))
}

function setExistingFiles(...files: string[]): void {
  vi.mocked(fs.promises.stat).mockImplementation(async (filePath) => {
    if (!files.includes(String(filePath))) throw missing
    return { isFile: () => true } as fs.Stats
  })
}

describe('poe2Launch', () => {
  let child: EventEmitter

  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(app.getPath).mockReturnValue('C:\\Fake App Data')
    setPreference('ask')
    vi.mocked(fs.promises.readFile).mockResolvedValue(JSON.stringify({ installPath }))
    setExistingFiles(executable)
    vi.mocked(fs.promises.readdir).mockRejectedValue(missing)
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 0, checkboxChecked: false })
    child = new EventEmitter()
    vi.mocked(spawn).mockImplementation(() => {
      queueMicrotask(() => child.emit('spawn'))
      return child as ChildProcess
    })
  })

  afterEach(() => {
    child.emit('exit', 0, null)
    vi.restoreAllMocks()
  })

  it('spawns the Kakao client with --kakao, decoded token and userCode in order', async () => {
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 0, checkboxChecked: false })

    await poe2Launch(win, launchUrl)

    expect(vi.mocked(spawn).mock.calls).toEqual([
      [executable, ['--kakao', 'fake token', 'fakeUser'], { cwd: installPath, stdio: 'ignore' }]
    ])
    expect(dialog.showMessageBox).toHaveBeenCalledOnce()
  })

  it('spawns the global client without an argument array', async () => {
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 1, checkboxChecked: false })

    await poe2Launch(win, launchUrl)

    expect(vi.mocked(spawn).mock.calls).toEqual([
      [executable, { cwd: installPath, stdio: 'ignore' }]
    ])
    expect(dialog.showMessageBox).toHaveBeenCalledOnce()
  })

  it.each(['kakao', 'global'] as const)(
    'launches %s directly without asking',
    async (preference) => {
      setPreference(preference)

      await poe2Launch(win, launchUrl)

      expect(dialog.showMessageBox).not.toHaveBeenCalled()
      expect(vi.mocked(spawn).mock.calls).toEqual([
        preference === 'kakao'
          ? [
              executable,
              ['--kakao', 'fake token', 'fakeUser'],
              { cwd: installPath, stdio: 'ignore' }
            ]
          : [executable, { cwd: installPath, stdio: 'ignore' }]
      ])
    }
  )

  it('announces when the game starts and stops running', async () => {
    setPreference('kakao')
    const listener = vi.fn()
    const stop = onGameRunningChange(listener)

    await poe2Launch(win, launchUrl)
    expect(listener.mock.calls).toEqual([[true]])

    child.emit('exit', 0, null)
    expect(listener.mock.calls).toEqual([[true], [false]])
    stop()
  })

  it('blocks duplicate requests during resolution, client selection, spawn and game lifetime', async () => {
    let answer!: (result: Electron.MessageBoxReturnValue) => void
    let opened!: () => void
    const dialogOpened = new Promise<void>((resolve) => (opened = resolve))
    vi.mocked(dialog.showMessageBox).mockImplementationOnce(() => {
      opened()
      return new Promise((resolve) => (answer = resolve))
    })
    let started!: () => void
    const spawnCalled = new Promise<void>((resolve) => (started = resolve))
    vi.mocked(spawn).mockImplementationOnce(() => {
      started()
      return child as ChildProcess
    })

    const launch = poe2Launch(win, launchUrl)
    expect(isLaunchActive()).toBe(true)
    await poe2Launch(win, launchUrl)
    await dialogOpened
    await poe2Launch(win, launchUrl)
    expect(dialog.showMessageBox).toHaveBeenCalledOnce()
    answer({ response: 0, checkboxChecked: false })
    await spawnCalled
    expect(isLaunchActive()).toBe(true)
    await poe2Launch(win, launchUrl)
    child.emit('spawn')
    await launch
    expect(isLaunchActive()).toBe(true)
    await poe2Launch(win, launchUrl)
    expect(spawn).toHaveBeenCalledOnce()

    child.emit('exit', 0, null)
    expect(isLaunchActive()).toBe(false)
    await poe2Launch(win, launchUrl)
    expect(spawn).toHaveBeenCalledTimes(2)
  })

  it('reports spawn failure without exposing credentials and releases the lock', async () => {
    setPreference('kakao')
    vi.mocked(spawn).mockImplementationOnce(() => {
      queueMicrotask(() => child.emit('error', new Error('spawn failed: fake token fakeUser')))
      return child as ChildProcess
    })

    await poe2Launch(win, launchUrl)

    expect(dialog.showMessageBox).toHaveBeenCalledExactlyOnceWith(
      win,
      expect.objectContaining({ type: 'error', message: expect.stringContaining('실행') })
    )
    expect(JSON.stringify(vi.mocked(dialog.showMessageBox).mock.calls)).not.toMatch(
      /fake token|fakeUser/
    )
    expect(isLaunchActive()).toBe(false)
    child = new EventEmitter()
    await poe2Launch(win, launchUrl)
    expect(isLaunchActive()).toBe(true)
  })

  it('treats a cancelled download as cancellation and permits another request', async () => {
    setExistingFiles()
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 1, checkboxChecked: false })
    vi.mocked(download).mockRejectedValueOnce(new CancelError())

    await poe2Launch(win, launchUrl)

    expect(download).toHaveBeenCalledOnce()
    expect(dialog.showMessageBox).toHaveBeenCalledOnce()
    expect(fs.promises.readdir).not.toHaveBeenCalledWith('Z:\\', expect.anything())
    expect(spawn).not.toHaveBeenCalled()
    expect(isLaunchActive()).toBe(false)
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 2, checkboxChecked: false })
    await poe2Launch(win, launchUrl)
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(2)
  })

  it('keeps the request locked while the installer runs and permits retry when it exits', async () => {
    setExistingFiles()
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 1, checkboxChecked: false })
    let installerReady!: () => void
    const installerStarted = new Promise<void>((resolve) => (installerReady = resolve))
    vi.mocked(spawn).mockImplementationOnce(() => {
      queueMicrotask(() => {
        child.emit('spawn')
        installerReady()
      })
      return child as ChildProcess
    })

    const launch = poe2Launch(win, launchUrl)
    await installerStarted
    expect(isLaunchActive()).toBe(true)
    await poe2Launch(win, launchUrl)
    expect(spawn).toHaveBeenCalledOnce()
    expect(download).toHaveBeenCalledOnce()
    child.emit('exit', 1, null)
    await launch

    expect(dialog.showMessageBox).toHaveBeenCalledTimes(2)
    expect(dialog.showMessageBox).toHaveBeenLastCalledWith(
      win,
      expect.objectContaining({ type: 'info' })
    )
    expect(isLaunchActive()).toBe(false)
  })

  it('reports installer spawn failures separately from cancellation', async () => {
    setExistingFiles()
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 1, checkboxChecked: false })
    vi.mocked(spawn).mockImplementationOnce(() => {
      queueMicrotask(() => child.emit('error', new Error('installer spawn failed')))
      return child as ChildProcess
    })

    await poe2Launch(win, launchUrl)

    expect(dialog.showMessageBox).toHaveBeenCalledTimes(2)
    expect(dialog.showMessageBox).toHaveBeenLastCalledWith(
      win,
      expect.objectContaining({ type: 'error', message: expect.stringContaining('설치 프로그램') })
    )
    expect(isLaunchActive()).toBe(false)
  })

  it('replaces an invalid cache with the known install path found asynchronously', async () => {
    setPreference('kakao')
    const detected = 'D:\\Kakaogames\\Path of Exile2'
    const detectedExe = `${detected}\\PathOfExile_x64_KG.exe`
    setExistingFiles(detectedExe)

    await poe2Launch(win, launchUrl)

    expect(fs.promises.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('poe2-install-path.json'),
      JSON.stringify({ installPath: detected }, null, 2)
    )
    expect(spawn).toHaveBeenCalledWith(detectedExe, ['--kakao', 'fake token', 'fakeUser'], {
      cwd: detected,
      stdio: 'ignore'
    })
  })

  it('caches a fast-scan match and excludes Z: from directory enumeration', async () => {
    setPreference('kakao')
    const detected = 'Y:\\Games\\Path of Exile2'
    const detectedExe = `${detected}\\PathOfExile_x64_KG.exe`
    setExistingFiles(detectedExe)
    vi.mocked(fs.promises.readdir).mockImplementation(async (root) => {
      if (root !== 'Y:\\') throw missing
      return [{ name: 'Games', isDirectory: (): boolean => true }] as unknown as fs.Dirent[]
    })

    await poe2Launch(win, launchUrl)

    expect(fs.promises.readdir).toHaveBeenCalledWith('Y:\\', { withFileTypes: true })
    expect(fs.promises.readdir).not.toHaveBeenCalledWith('Z:\\', expect.anything())
    expect(fs.promises.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('poe2-install-path.json'),
      JSON.stringify({ installPath: detected }, null, 2)
    )
    expect(spawn).toHaveBeenCalledWith(detectedExe, ['--kakao', 'fake token', 'fakeUser'], {
      cwd: detected,
      stdio: 'ignore'
    })
  })
})
