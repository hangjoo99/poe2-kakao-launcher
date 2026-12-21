import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { app, dialog, type BrowserWindow } from 'electron'
import * as fs from 'fs'
import { spawn, type ChildProcess } from 'child_process'
import { EventEmitter } from 'events'
import { download, CancelError } from 'electron-dl'
import {
  isLaunchActive,
  onGameRunningChange,
  poe2Launch as launchGame,
  type ChooseInstall
} from '../poe2launch'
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
const compatdata = 'Z:\\home\\deck\\.local\\share\\Steam\\steamapps\\compatdata'
const otherInstall = `${compatdata}\\123\\pfx\\drive_c\\Kakaogames\\Path of Exile2`
const otherExe = `${otherInstall}\\PathOfExile_x64_KG.exe`
const chooseInstall = vi.fn<ChooseInstall>()

function poe2Launch(window: BrowserWindow, url: string): Promise<void> {
  return launchGame(window, url, chooseInstall)
}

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
    vi.stubEnv('STEAM_COMPAT_DATA_PATH', undefined)
    chooseInstall.mockResolvedValue({ kind: 'cancel' })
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
    vi.unstubAllEnvs()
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
    chooseInstall.mockResolvedValueOnce({ kind: 'setup' })
    vi.mocked(download).mockRejectedValueOnce(new CancelError())

    await poe2Launch(win, launchUrl)

    expect(download).toHaveBeenCalledOnce()
    expect(dialog.showMessageBox).not.toHaveBeenCalled()
    expect(fs.promises.readdir).not.toHaveBeenCalledWith('Z:\\', expect.anything())
    expect(spawn).not.toHaveBeenCalled()
    expect(isLaunchActive()).toBe(false)
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledTimes(2)
  })

  it('keeps the request locked while the installer runs and permits retry when it exits', async () => {
    setExistingFiles()
    chooseInstall.mockResolvedValueOnce({ kind: 'setup' })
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

    expect(dialog.showMessageBox).toHaveBeenCalledOnce()
    expect(dialog.showMessageBox).toHaveBeenLastCalledWith(
      win,
      expect.objectContaining({ type: 'info' })
    )
    expect(isLaunchActive()).toBe(false)
  })

  it('reports installer spawn failures separately from cancellation', async () => {
    setExistingFiles()
    chooseInstall.mockResolvedValueOnce({ kind: 'setup' })
    vi.mocked(spawn).mockImplementationOnce(() => {
      queueMicrotask(() => child.emit('error', new Error('installer spawn failed')))
      return child as ChildProcess
    })

    await poe2Launch(win, launchUrl)

    expect(dialog.showMessageBox).toHaveBeenCalledOnce()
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
    const readdir: (root: fs.PathLike, options: { withFileTypes: true }) => Promise<fs.Dirent[]> =
      fs.promises.readdir
    const readdir: (
      root: fs.PathLike,
      options: { withFileTypes: true }
    ) => Promise<fs.Dirent[]> = fs.promises.readdir
    vi.mocked(readdir).mockImplementation(async (root) => {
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

  function setPrefixes(...ids: string[]): void {
    vi.stubEnv('STEAM_COMPAT_DATA_PATH', '/home/deck/.local/share/Steam/steamapps/compatdata/999')
    const readdir: (root: fs.PathLike, options: { withFileTypes: true }) => Promise<fs.Dirent[]> =
      fs.promises.readdir
    vi.mocked(readdir).mockImplementation(async (root) => {
      if (root !== compatdata) throw missing
      return ids.map((name) => ({
        name,
        isDirectory: (): boolean => true
      })) as unknown as fs.Dirent[]
    })
  }

  it('offers setup/manual/cancel without scanning other prefixes when Steam env is missing', async () => {
    setExistingFiles(otherExe)
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledExactlyOnceWith([])
    expect(fs.promises.readdir).not.toHaveBeenCalledWith(compatdata, expect.anything())
    expect(spawn).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    expect(dialog.showOpenDialog).not.toHaveBeenCalled()
    expect(isLaunchActive()).toBe(false)
  })

  it('uses a verified local installation without offering other installs', async () => {
    setPreference('kakao')
    setPrefixes('123', '999')
    setExistingFiles(executable, otherExe)
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).not.toHaveBeenCalled()
    expect(spawn).toHaveBeenCalledWith(executable, expect.anything(), expect.anything())
  })

  it('offers no candidates when the sibling directory cannot be read', async () => {
    setExistingFiles()
    setPrefixes()
    vi.mocked(fs.promises.readdir).mockRejectedValue(Object.assign(new Error(), { code: 'EACCES' }))
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledExactlyOnceWith([])
    expect(spawn).not.toHaveBeenCalled()
  })

  it('offers only verified executable matches in sibling prefixes, not the current item', async () => {
    setPrefixes('123', '456', '789', '999', 'not-a-steam-item')
    const second = `${compatdata}\\456\\pfx\\drive_c\\Daum Games\\Path of Exile2`
    setExistingFiles(
      otherExe,
      `${second}\\PathOfExile_x64_KG.exe`,
      `${compatdata}\\999\\pfx\\drive_c\\Kakaogames\\Path of Exile2\\PathOfExile_x64_KG.exe`
    )
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledExactlyOnceWith([
      {
        installPath: otherInstall,
        steamItem: '123',
        displayPath: 'C:\\Kakaogames\\Path of Exile2'
      },
      { installPath: second, steamItem: '456', displayPath: 'C:\\Daum Games\\Path of Exile2' }
    ])
    expect(spawn).not.toHaveBeenCalled()
    expect(fs.promises.writeFile).not.toHaveBeenCalled()
  })

  // SD카드(또는 USB) 저장소 시뮬레이션: 실제 마운트 없이 Proton이 보는 Z: 경로 모양만 재현한다.
  function setLibraryAt(
    posixCompatdata: string,
    ownItem: string,
    entries: { name: string; symlink?: boolean }[]
  ): string {
    vi.stubEnv('STEAM_COMPAT_DATA_PATH', `${posixCompatdata}/${ownItem}`)
    const root = `Z:${posixCompatdata.replaceAll('/', '\\')}`
    const readdir: (root: fs.PathLike, options: { withFileTypes: true }) => Promise<fs.Dirent[]> =
      fs.promises.readdir
    vi.mocked(readdir).mockImplementation(async (dir) => {
      if (dir !== root) throw missing
      return entries.map(({ name, symlink }) => ({
        name,
        isDirectory: (): boolean => !symlink,
        isSymbolicLink: (): boolean => symlink === true
      })) as unknown as fs.Dirent[]
    })
    return root
  }

  it.each([
    ['SD card mount point', '/run/media/mmcblk0p1/steamapps/compatdata'],
    [
      'SD card with a volume label containing a space',
      '/run/media/deck/Game SD/steamapps/compatdata'
    ]
  ])('offers a verified sibling install on an external library: %s', async (_name, posix) => {
    const root = setLibraryAt(posix, '999', [{ name: '123' }, { name: '999' }])
    const install = `${root}\\123\\pfx\\drive_c\\Kakaogames\\Path of Exile2`
    setExistingFiles(`${install}\\PathOfExile_x64_KG.exe`)
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledExactlyOnceWith([
      { installPath: install, steamItem: '123', displayPath: 'C:\\Kakaogames\\Path of Exile2' }
    ])
    expect(spawn).not.toHaveBeenCalled()
  })

  it('offers an install behind a symlinked prefix, as left by moving a library between drives', async () => {
    const root = setLibraryAt('/run/media/mmcblk0p1/steamapps/compatdata', '999', [
      { name: '123', symlink: true }
    ])
    const install = `${root}\\123\\pfx\\drive_c\\Kakaogames\\Path of Exile2`
    setExistingFiles(`${install}\\PathOfExile_x64_KG.exe`)
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledExactlyOnceWith([
      { installPath: install, steamItem: '123', displayPath: 'C:\\Kakaogames\\Path of Exile2' }
    ])
  })

  it('offers no candidates, without crashing, when the SD card is unmounted', async () => {
    setLibraryAt('/run/media/mmcblk0p1/steamapps/compatdata', '999', [])
    vi.mocked(fs.promises.readdir).mockRejectedValue(missing)
    setExistingFiles()
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledExactlyOnceWith([])
    expect(spawn).not.toHaveBeenCalled()
    expect(isLaunchActive()).toBe(false)
  })

  it('reads only the launcher own compatdata folder, never other libraries', async () => {
    const root = setLibraryAt('/home/deck/.local/share/Steam/steamapps/compatdata', '999', [])
    setExistingFiles()
    await poe2Launch(win, launchUrl)
    const scanned = vi.mocked(fs.promises.readdir).mock.calls.map(([dir]) => String(dir))
    expect(scanned.filter((dir) => dir.includes('run\\media'))).toEqual([])
    expect(scanned).toContain(root)
  })

  it('uses an explicitly picked sibling installation and revalidates its cache on retry', async () => {
    setPreference('kakao')
    setPrefixes('123')
    setExistingFiles(otherExe)
    chooseInstall.mockImplementationOnce(async (candidates) => ({
      kind: 'candidate',
      installPath: candidates[0].installPath
    }))
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledExactlyOnceWith([
      { installPath: otherInstall, steamItem: '123', displayPath: 'C:\\Kakaogames\\Path of Exile2' }
    ])
    expect(fs.promises.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('poe2-install-path.json'),
      JSON.stringify({ installPath: otherInstall }, null, 2)
    )
    expect(spawn).toHaveBeenCalledWith(otherExe, expect.anything(), expect.anything())
    child.emit('exit', 0, null)
    vi.mocked(fs.promises.readFile).mockResolvedValue(JSON.stringify({ installPath: otherInstall }))
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenCalledOnce()
    expect(spawn).toHaveBeenCalledTimes(2)
    child.emit('exit', 0, null)
    setExistingFiles()
    await poe2Launch(win, launchUrl)
    expect(chooseInstall).toHaveBeenLastCalledWith([])
    expect(spawn).toHaveBeenCalledTimes(2)
  })

  it('does not cache or launch a candidate whose executable disappeared while picking', async () => {
    setPrefixes('123')
    setExistingFiles(otherExe)
    chooseInstall.mockImplementationOnce(async (candidates) => {
      setExistingFiles()
      return { kind: 'candidate', installPath: candidates[0].installPath }
    })
    await poe2Launch(win, launchUrl)
    expect(fs.promises.writeFile).not.toHaveBeenCalled()
    expect(spawn).not.toHaveBeenCalled()
    expect(dialog.showMessageBox).toHaveBeenCalledWith(
      win,
      expect.objectContaining({ type: 'error' })
    )
    expect(isLaunchActive()).toBe(false)
  })

  it('opens the native file picker only when advanced manual selection is chosen', async () => {
    setExistingFiles()
    chooseInstall.mockResolvedValueOnce({ kind: 'manual' })
    vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({ canceled: true, filePaths: [] })
    await poe2Launch(win, launchUrl)
    expect(dialog.showOpenDialog).toHaveBeenCalledOnce()
    expect(download).not.toHaveBeenCalled()
    expect(spawn).not.toHaveBeenCalled()
  })
})
