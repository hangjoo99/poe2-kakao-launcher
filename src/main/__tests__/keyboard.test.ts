import { describe, expect, it, vi } from 'vitest'
import {
  KEYBOARD_CLOSE_URL,
  KEYBOARD_URL,
  createSteamKeyboard,
  isKeyboardOrigin,
  shouldAutoOpenKeyboard
} from '../keyboard'

describe('isKeyboardOrigin', () => {
  it.each([
    'https://accounts.kakao.com/login',
    'https://pathofexile2.kakaogames.com/main',
    'https://kakaogames.com/'
  ])('accepts %s', (url) => {
    expect(isKeyboardOrigin(url)).toBe(true)
  })

  it.each([
    'http://accounts.kakao.com/login',
    'https://kakao.com.evil.example/',
    'https://evil.example/?next=kakao.com',
    'https://notkakao.com/',
    'about:blank',
    'steam://open/keyboard',
    'not a url',
    ''
  ])('rejects %s', (url) => {
    expect(isKeyboardOrigin(url)).toBe(false)
  })
})

describe('shouldAutoOpenKeyboard', () => {
  it('opens only under Steam Proton outside the desktop mode', () => {
    expect(
      shouldAutoOpenKeyboard({ STEAM_COMPAT_DATA_PATH: '/x', XDG_CURRENT_DESKTOP: 'gamescope' })
    ).toBe(true)
    expect(shouldAutoOpenKeyboard({ STEAM_COMPAT_DATA_PATH: '/x' })).toBe(true)
  })

  it('stays quiet on desktop mode and on a plain Windows PC', () => {
    expect(
      shouldAutoOpenKeyboard({ STEAM_COMPAT_DATA_PATH: '/x', XDG_CURRENT_DESKTOP: 'KDE' })
    ).toBe(false)
    expect(shouldAutoOpenKeyboard({})).toBe(false)
  })
})

describe('createSteamKeyboard', () => {
  it('requests the Steam keyboard URL and throttles automatic repeats', () => {
    const open = vi.fn(() => Promise.resolve())
    let time = 10_000
    const keyboard = createSteamKeyboard(open, () => time, 1500)
    keyboard.request()
    time += 500
    keyboard.request()
    expect(open).toHaveBeenCalledExactlyOnceWith(KEYBOARD_URL)
    time += 1500
    keyboard.request()
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('lets a manual request through even inside the throttle window', () => {
    const open = vi.fn(() => Promise.resolve())
    const keyboard = createSteamKeyboard(open, () => 10_000, 1500)
    keyboard.request()
    keyboard.request({ force: true })
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('closes only a keyboard the launcher opened, once', () => {
    const open = vi.fn(() => Promise.resolve())
    const keyboard = createSteamKeyboard(open, () => 10_000, 1500)
    keyboard.dismiss()
    expect(open).not.toHaveBeenCalled()
    keyboard.request()
    keyboard.dismiss()
    keyboard.dismiss()
    expect(open.mock.calls).toEqual([[KEYBOARD_URL], [KEYBOARD_CLOSE_URL]])
  })

  it('opens again for the next field right after it was closed', () => {
    const open = vi.fn(() => Promise.resolve())
    const keyboard = createSteamKeyboard(open, () => 10_000, 1500)
    keyboard.request()
    keyboard.dismiss()
    keyboard.request()
    expect(open.mock.calls).toEqual([[KEYBOARD_URL], [KEYBOARD_CLOSE_URL], [KEYBOARD_URL]])
  })

  it('swallows an open failure with a warning', async () => {
    const warn = vi.fn()
    const failure = new Error('no handler')
    const keyboard = createSteamKeyboard(
      () => Promise.reject(failure),
      () => 0,
      1500,
      warn
    )
    keyboard.request()
    await Promise.resolve()
    await Promise.resolve()
    expect(warn).toHaveBeenCalledWith(expect.any(String), failure)
  })
})
