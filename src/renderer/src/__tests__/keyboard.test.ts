import { readFileSync } from 'fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  REPEAT_DELAY_MS,
  REPEAT_MS,
  START_VIEW,
  createKeyInput,
  keyRows,
  pressKey,
  type KeyInput,
  type KeyboardView
} from '../keyboard'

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
        expect.arrayContaining(['Backspace', 'Enter', ' ', 'Page', 'Close', '1'])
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

describe('launcher keyboard touches', () => {
  let typed: string[]
  let shown: KeyboardView
  let input: KeyInput

  beforeEach(() => {
    vi.useFakeTimers()
    typed = []
    shown = START_VIEW
    input = createKeyInput(
      (key) => typed.push(key),
      (view) => (shown = view)
    )
  })

  afterEach(() => vi.useRealTimers())

  it('types on touch, not on release, and only once per touch', () => {
    input.down('h', 700, 650)
    expect(typed).toEqual(['h'])
    input.up()
    input.down('h', 700, 650)
    input.up()
    expect(typed).toEqual(['h', 'h'])
    input.down(undefined, 5, 505)
    expect(typed).toEqual(['h', 'h'])
  })

  // 게임 모드는 둘째 손가락을 '누른 채로 포인터가 건너뜀'으로만 알려 준다.
  it('types the second key of two overlapping thumbs, even if the first thumb trembles', () => {
    input.down('h', 640, 650)
    input.move('a', 60, 650)
    input.move('h', 641, 651)
    input.move('a', 61, 650)
    input.up()
    input.down('n', 760, 710)
    expect(typed).toEqual(['h', 'a', 'n'])
  })

  it('does not type the keys a finger slides over', () => {
    input.down('h', 640, 650)
    for (let x = 640; x <= 900; x += 20) input.move(x > 700 ? 'j' : 'h', x, 650)
    expect(typed).toEqual(['h'])
  })

  it('capitalises with Shift held under the other thumb', () => {
    input.down('Shift', 80, 710)
    expect(shown.shift).toBe('once')
    input.move('P', 1100, 590)
    expect(shown.shift).toBe('off')
    input.move('Shift', 80, 711)
    input.move('p', 1100, 590)
    expect(typed).toEqual(['P'])
  })

  it('keeps erasing while held and stops on release, another key or closing', () => {
    const hold = (): void => {
      typed.length = 0
      input.down('Backspace', 1190, 535)
      vi.advanceTimersByTime(REPEAT_DELAY_MS + REPEAT_MS * 2)
      expect(typed).toEqual(['Backspace', 'Backspace', 'Backspace', 'Backspace'])
    }
    const stopped = (): void => {
      typed.length = 0
      vi.advanceTimersByTime(5000)
      expect(typed).toEqual([])
    }
    hold()
    input.up()
    stopped()
    hold()
    input.move('a', 60, 650)
    stopped()
    hold()
    input.reset()
    stopped()
  })

  it('starts from small letters each time it opens', () => {
    input.down('Page', 90, 765)
    expect(shown.page).toBe('symbols')
    input.reset()
    expect(shown).toEqual(START_VIEW)
    input.down('Shift', 80, 710)
    input.up()
    input.reset()
    input.down('a', 60, 650)
    expect(typed).toEqual(['a'])
  })
})

it('has the same height as the room the launcher makes for it', () => {
  const root = new URL('../../../', import.meta.url)
  const css = readFileSync(new URL('renderer/assets/main.css', root), 'utf-8')
  const app = readFileSync(new URL('main/app.ts', root), 'utf-8')
  const drawn = /#onscreen-keyboard \{[^}]*?\bheight: (\d+)px/.exec(css)![1]
  const reserved = /KEYBOARD_HEIGHT = (\d+)/.exec(app)![1]
  expect(drawn).toBe(reserved)
})
