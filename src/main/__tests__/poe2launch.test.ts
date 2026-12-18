import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { app, dialog, type BrowserWindow } from 'electron'
import * as fs from 'fs'
import { spawn } from 'child_process'
import { poe2Launch } from '../poe2launch'

vi.mock('electron', () => ({
  app: { getPath: vi.fn() },
  dialog: { showMessageBox: vi.fn(), showOpenDialog: vi.fn() }
}))

vi.mock('fs', () => ({
  readFileSync: vi.fn(),
  existsSync: vi.fn(),
  readdirSync: vi.fn(),
  mkdirSync: vi.fn(),
  writeFileSync: vi.fn()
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

describe('poe2Launch', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.mocked(app.getPath).mockReturnValue('C:\\Fake App Data')
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify({ installPath }))
    vi.mocked(fs.existsSync).mockImplementation((filePath) => filePath === executable)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('spawns the Kakao client with --kakao, decoded token and userCode in order', async () => {
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 0, checkboxChecked: false })

    await poe2Launch(win, launchUrl)

    expect(vi.mocked(spawn).mock.calls).toEqual([
      [executable, ['--kakao', 'fake token', 'fakeUser'], { cwd: installPath }]
    ])
  })

  it('spawns the global client without an argument array', async () => {
    vi.mocked(dialog.showMessageBox).mockResolvedValue({ response: 1, checkboxChecked: false })

    await poe2Launch(win, launchUrl)

    expect(vi.mocked(spawn).mock.calls).toEqual([[executable, { cwd: installPath }]])
  })
})
