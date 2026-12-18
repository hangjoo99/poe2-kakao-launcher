import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as fs from 'fs'
import { join } from 'path'
import { DEFAULT_SETTINGS, loadSettings, updateSettings } from '../settings'

vi.mock('electron', () => ({ app: { getPath: vi.fn(() => 'fake-user-data') } }))

const files = new Map<string, string>()

vi.mock('fs', () => ({
  readFileSync: vi.fn((p: string) => {
    if (!files.has(p)) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
    return files.get(p)
  }),
  writeFileSync: vi.fn((p: string, data: string) => files.set(p, data)),
  renameSync: vi.fn((from: string, to: string) => {
    files.set(to, files.get(from)!)
    files.delete(from)
  }),
  mkdirSync: vi.fn()
}))

const settingsPath = join('fake-user-data', 'settings.json')

describe('settings', () => {
  beforeEach(() => {
    files.clear()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('uses Kakao launch and 90% zoom when no settings file exists', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('falls back per field for corrupt or out-of-range values', () => {
    files.set(settingsPath, JSON.stringify({ preferredClient: 'bogus', zoomFactor: 3 }))
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    files.set(settingsPath, '{not json')
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('persists updates through a temp file rename and keeps other fields', () => {
    updateSettings({ zoomFactor: 0.8 })
    const saved = updateSettings({ preferredClient: 'ask' })

    expect(saved).toEqual({ schemaVersion: 1, preferredClient: 'ask', zoomFactor: 0.8 })
    expect(JSON.parse(files.get(settingsPath)!)).toEqual(saved)
    expect(files.has(`${settingsPath}.tmp`)).toBe(false)
    expect(fs.renameSync).toHaveBeenCalledWith(`${settingsPath}.tmp`, settingsPath)
  })
})
