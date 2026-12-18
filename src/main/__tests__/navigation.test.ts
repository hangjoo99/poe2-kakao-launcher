import { describe, expect, it, vi } from 'vitest'
import type { Input, WebContents } from 'electron'
import {
  HOME_URL,
  clampZoom,
  goBackOrHome,
  isReportableLoadFailure,
  nextZoom,
  shortcutFor
} from '../navigation'

vi.mock('electron', () => ({ app: { getPath: vi.fn() } }))

function key(key: string, mods: Partial<Input> = {}): Input {
  return { type: 'keyDown', key, alt: false, control: false, ...mods } as Input
}

describe('zoom', () => {
  it('steps by 5% within 75%–95% and resets to 90%', () => {
    expect(nextZoom(0.9, 'zoomIn')).toBe(0.95)
    // 100%에서는 사이트가 모바일 레이아웃으로 바뀌어 게임 시작 버튼이 사라진다.
    expect(nextZoom(0.95, 'zoomIn')).toBe(0.95)
    expect(nextZoom(0.75, 'zoomOut')).toBe(0.75)
    expect(nextZoom(0.8, 'zoomReset')).toBe(0.9)
    expect(clampZoom(0.8500000001)).toBe(0.85)
  })
})

describe('goBackOrHome', () => {
  it('prefers navigationHistory when available', () => {
    const history = { canGoBack: vi.fn(() => true), goBack: vi.fn() }
    const contents = { navigationHistory: history, loadURL: vi.fn() } as unknown as WebContents
    goBackOrHome(contents)
    expect(history.goBack).toHaveBeenCalledOnce()
    expect(contents.loadURL).not.toHaveBeenCalled()
  })

  it('falls back to webContents history and goes home when there is nothing to go back to', () => {
    const contents = {
      canGoBack: vi.fn(() => false),
      goBack: vi.fn(),
      loadURL: vi.fn(() => Promise.resolve())
    } as unknown as WebContents
    goBackOrHome(contents)
    expect(contents.goBack).not.toHaveBeenCalled()
    expect(contents.loadURL).toHaveBeenCalledWith(HOME_URL)
  })
})

describe('isReportableLoadFailure', () => {
  it('reports main-frame failures except user-aborted navigations', () => {
    expect(isReportableLoadFailure(-106, true)).toBe(true)
    expect(isReportableLoadFailure(-3, true)).toBe(false)
    expect(isReportableLoadFailure(-106, false)).toBe(false)
  })
})

describe('shortcutFor', () => {
  it.each([
    [key('ArrowLeft', { alt: true }), 'back'],
    [key('BrowserBack'), 'back'],
    [key('Home', { alt: true }), 'home'],
    [key('F5'), 'reload'],
    [key('F6'), 'focusToolbar'],
    [key('=', { control: true }), 'zoomIn'],
    [key('-', { control: true }), 'zoomOut'],
    [key('0', { control: true }), 'zoomReset']
  ])('maps %o to %s', (input, action) => {
    expect(shortcutFor(input)).toBe(action)
  })

  it('ignores plain typing and key-up events', () => {
    expect(shortcutFor(key('ArrowLeft'))).toBeNull()
    expect(shortcutFor(key('a'))).toBeNull()
    expect(shortcutFor({ ...key('F5'), type: 'keyUp' } as Input)).toBeNull()
  })
})
