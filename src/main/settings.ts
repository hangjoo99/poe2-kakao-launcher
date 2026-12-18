import { app } from 'electron'
import * as fs from 'fs'
import * as path from 'path'

export type PreferredClient = 'kakao' | 'global' | 'ask'

export interface Settings {
  schemaVersion: 1
  preferredClient: PreferredClient
  zoomFactor: number
}

export const ZOOM_MIN = 0.75
// 창 너비 1280px에서 100%로 보면 사이트가 게임 시작 버튼이 없는 모바일 레이아웃으로 바뀐다.
export const ZOOM_MAX = 0.95

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: 1,
  preferredClient: 'kakao',
  // 홈페이지는 CSS 너비 1280px 이하에서 게임 시작 버튼이 없는 모바일 레이아웃으로 바뀐다.
  zoomFactor: 0.9
}

const SETTINGS_FILE = 'settings.json'

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), SETTINGS_FILE)
}

function normalize(raw: unknown): Settings {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const preferredClient = ['kakao', 'global', 'ask'].includes(source.preferredClient as string)
    ? (source.preferredClient as PreferredClient)
    : DEFAULT_SETTINGS.preferredClient
  const zoom = source.zoomFactor
  const zoomFactor =
    typeof zoom === 'number' && Number.isFinite(zoom) && zoom >= ZOOM_MIN && zoom <= ZOOM_MAX
      ? zoom
      : DEFAULT_SETTINGS.zoomFactor
  return { schemaVersion: 1, preferredClient, zoomFactor }
}

export function loadSettings(): Settings {
  try {
    return normalize(JSON.parse(fs.readFileSync(getSettingsPath(), 'utf-8')))
  } catch (error) {
    if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) {
      console.warn('Unable to read settings, using defaults:', error)
    }
    return { ...DEFAULT_SETTINGS }
  }
}

export function updateSettings(patch: Partial<Omit<Settings, 'schemaVersion'>>): Settings {
  const next = normalize({ ...loadSettings(), ...patch })
  const settingsPath = getSettingsPath()
  const tempPath = `${settingsPath}.tmp`
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true })
  fs.writeFileSync(tempPath, JSON.stringify(next, null, 2))
  fs.renameSync(tempPath, settingsPath)
  return next
}
