import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { execFile } from 'child_process'
import { darkenPatchWindow } from '../patchWindow'

vi.mock('child_process', () => ({ execFile: vi.fn() }))

function answer(error: Error | null): void {
  vi.mocked(execFile).mockImplementation(((
    _file: string,
    _args: string[],
    _options: object,
    callback: (error: Error | null) => void
  ) => callback(error)) as unknown as typeof execFile)
}

describe('darkenPatchWindow', () => {
  beforeEach(() => {
    vi.mocked(execFile).mockReset()
    vi.stubEnv('SystemRoot', 'C:\\windows')
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('does nothing outside Proton', async () => {
    vi.stubEnv('STEAM_COMPAT_DATA_PATH', '')
    await darkenPatchWindow()
    expect(execFile).not.toHaveBeenCalled()
  })

  it('sets only the temporary Wine colors on Proton', async () => {
    vi.stubEnv('STEAM_COMPAT_DATA_PATH', '/fake/compatdata/1')
    answer(null)
    await darkenPatchWindow()
    const calls = vi.mocked(execFile).mock.calls
    expect(calls).toHaveLength(2)
    for (const [file, args] of calls as unknown as [string, string[]][]) {
      expect(file).toBe('C:\\windows\\system32\\reg.exe')
      expect(args[1]).toBe(
        'HKCU\\Software\\Wine\\Temporary System Parameters\\Control Panel\\Colors'
      )
    }
    expect(calls.map((call) => (call[1] as string[])[3])).toEqual(['Window', 'WindowText'])
  })

  it('does not stop the launch when the colors cannot be set', async () => {
    vi.stubEnv('STEAM_COMPAT_DATA_PATH', '/fake/compatdata/1')
    answer(new Error('failed'))
    await expect(darkenPatchWindow()).resolves.toBeUndefined()
  })
})
