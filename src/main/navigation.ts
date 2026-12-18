import type { Input, WebContents } from 'electron'
import { DEFAULT_SETTINGS, ZOOM_MAX, ZOOM_MIN } from './settings'

// 루트(/)는 게임 시작 버튼이 없는 poe2.kakaogames.com 으로 리다이렉트되므로 /main 으로 직접 진입
export const HOME_URL = 'https://pathofexile2.kakaogames.com/main'
export const ZOOM_STEP = 0.05
const ERR_ABORTED = -3

export type NavigationAction =
  | 'back'
  | 'home'
  | 'reload'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset'
  | 'focusToolbar'

export function clampZoom(zoom: number): number {
  const rounded = Math.round(zoom * 100) / 100
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, rounded))
}

export function nextZoom(current: number, action: 'zoomIn' | 'zoomOut' | 'zoomReset'): number {
  if (action === 'zoomReset') return DEFAULT_SETTINGS.zoomFactor
  return clampZoom(current + (action === 'zoomIn' ? ZOOM_STEP : -ZOOM_STEP))
}

interface HistoryLike {
  canGoBack(): boolean
  goBack(): void
}

// Electron 32부터 webContents.goBack 계열이 navigationHistory로 옮겨갔다.
function historyOf(contents: WebContents): HistoryLike {
  const history = (contents as unknown as { navigationHistory?: Partial<HistoryLike> })
    .navigationHistory
  return history && typeof history.canGoBack === 'function' && typeof history.goBack === 'function'
    ? (history as HistoryLike)
    : contents
}

export function goBackOrHome(contents: WebContents): void {
  const history = historyOf(contents)
  if (history.canGoBack()) {
    history.goBack()
  } else {
    void contents.loadURL(HOME_URL)
  }
}

// 사용자가 다른 링크를 눌러 이전 로딩이 취소된 경우(ERR_ABORTED)와 하위 프레임 실패는 오류 화면 대상이 아니다.
export function isReportableLoadFailure(errorCode: number, isMainFrame: boolean): boolean {
  return isMainFrame && errorCode !== ERR_ABORTED
}

// Steam Input에서 버튼을 아래 키에 연결하면 터치 없이 조작할 수 있다.
export function shortcutFor(input: Input): NavigationAction | null {
  if (input.type !== 'keyDown') return null
  const key = input.key
  if (key === 'BrowserBack' || (input.alt && key === 'ArrowLeft')) return 'back'
  if (key === 'BrowserHome' || (input.alt && key === 'Home')) return 'home'
  if (key === 'F5' || key === 'BrowserRefresh') return 'reload'
  if (key === 'F6') return 'focusToolbar'
  if (input.control && (key === '=' || key === '+')) return 'zoomIn'
  if (input.control && key === '-') return 'zoomOut'
  if (input.control && key === '0') return 'zoomReset'
  return null
}
