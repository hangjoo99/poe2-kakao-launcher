import { describe, expect, it } from 'vitest'
import { START_VIEW, keyRows, pressKey, type KeyboardView } from '../keyboard'

const keysOf = (view: KeyboardView): string[] =>
  keyRows(view).flatMap((row) => row.map((k) => k.key))
const jamoOf = (view: KeyboardView, key: string): string | undefined =>
  keyRows(view)
    .flat()
    .find((spec) => spec.key === key)?.jamo

describe('launcher keyboard layout', () => {
  it('can type every printable ASCII character', () => {
    const typed = new Set([
      ...keysOf(START_VIEW),
      ...keysOf({ page: 'letters', shift: 'once' }),
      ...keysOf({ page: 'symbols', shift: 'off' })
    ])
    const missing = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).filter(
      (character) => !typed.has(character)
    )
    expect(missing).toEqual([])
  })

  it('shows each key once per page and keeps the editing keys on both pages', () => {
    for (const page of ['letters', 'symbols'] as const) {
      const keys = keysOf({ page, shift: 'off' })
      expect(new Set(keys).size).toBe(keys.length)
      expect(keys).toEqual(
        expect.arrayContaining(['Backspace', 'Enter', 'Tab', ' ', 'Page', 'Close', '1'])
      )
    }
  })

  it('marks the Korean letters of a standard two-set keyboard', () => {
    const letters = 'qwertyuiopasdfghjklzxcvbnm'
    expect([...letters].map((key) => jamoOf(START_VIEW, key)).join('')).toBe(
      'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔㅁㄴㅇㄹㅎㅗㅓㅏㅣㅋㅌㅊㅍㅠㅜㅡ'
    )
    const shifted: KeyboardView = { page: 'letters', shift: 'lock' }
    expect([...'QWERTOPA'].map((key) => jamoOf(shifted, key)).join('')).toBe('ㅃㅉㄸㄲㅆㅒㅖㅁ')
    expect(jamoOf(START_VIEW, '1')).toBeUndefined()
  })
})

describe('launcher keyboard keys', () => {
  const type = (keys: string[], start = START_VIEW): [string, KeyboardView] =>
    keys.reduce<[string, KeyboardView]>(
      ([text, view], key) => {
        const result = pressKey(view, key)
        return [text + (result.send ?? ''), result.view]
      },
      ['', start]
    )

  it('capitalises one letter after Shift and all letters after a second Shift', () => {
    expect(type(['Shift', 'A'])).toEqual(['A', START_VIEW])
    expect(type(['Shift', '1', '_'])[1].shift).toBe('once')
    expect(type(['Shift', 'Shift', 'A', 'B'])).toEqual(['AB', { page: 'letters', shift: 'lock' }])
    expect(type(['Shift', 'Shift', 'Shift'])).toEqual(['', START_VIEW])
  })

  it('switches between letters and symbols without typing anything', () => {
    expect(type(['Page'])).toEqual(['', { page: 'symbols', shift: 'off' }])
    expect(type(['Shift', 'Page', '!', 'Page'])).toEqual(['!', START_VIEW])
  })
})
