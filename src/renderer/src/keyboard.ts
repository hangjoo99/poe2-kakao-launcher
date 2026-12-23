// 런처 키보드의 자판 배치와 Shift 상태. 화면에 그리는 일은 renderer.ts가 한다.
export type Page = 'letters' | 'symbols'
// once: 다음 한 글자만 대문자, lock: 끌 때까지 대문자
export type Shift = 'off' | 'once' | 'lock'

export interface KeyboardView {
  page: Page
  shift: Shift
}

export interface KeySpec {
  // 페이지에 보낼 글자나 키 이름. Shift와 Page는 자판만 바꾸고 Close는 키보드를 닫는다.
  key: string
  label: string
  // 비밀번호를 한글 자판 기준으로 외운 사람을 위해 작게 적는 자모
  jamo?: string
  // 소리로 읽어 줄 이름. 없으면 label을 읽는다.
  name?: string
  size?: number
}

export const START_VIEW: KeyboardView = { page: 'letters', shift: 'off' }

const JAMO = new Map(
  [
    ['qwertyuiop', 'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ'],
    ['asdfghjkl', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ'],
    ['zxcvbnm', 'ㅋㅌㅊㅍㅠㅜㅡ'],
    ['QWERTYUIOP', 'ㅃㅉㄸㄲㅆㅛㅕㅑㅒㅖ'],
    ['ASDFGHJKL', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ'],
    ['ZXCVBNM', 'ㅋㅌㅊㅍㅠㅜㅡ']
  ].flatMap(([letters, jamo]) => [...letters].map((letter, i) => [letter, jamo[i]] as const))
)

const keys = (characters: string): KeySpec[] =>
  [...characters].map((key) => ({ key, label: key, jamo: JAMO.get(key) }))

const BACKSPACE: KeySpec = { key: 'Backspace', label: '지우기', size: 1.5 }
const ENTER: KeySpec = { key: 'Enter', label: 'Enter', size: 2 }
const SPACE: KeySpec = { key: ' ', label: '', name: '띄어쓰기', size: 6 }
const NEXT_FIELD: KeySpec = { key: 'Tab', label: '다음 칸', size: 1.5 }
const CLOSE: KeySpec = { key: 'Close', label: '닫기', size: 1.5 }

export function keyRows({ page, shift }: KeyboardView): KeySpec[][] {
  const numbers = [...keys('1234567890'), BACKSPACE]
  const bottom = (label: string): KeySpec[] => [
    { key: 'Page', label, size: 1.5 },
    SPACE,
    NEXT_FIELD,
    CLOSE
  ]
  if (page === 'symbols') {
    return [
      numbers,
      keys('!@#$%^&*()~'),
      [...keys('-_=+[]{}\\'), ENTER],
      keys('|`;:\'",.<>/?'),
      bottom('ABC')
    ]
  }
  const letters = (row: string): KeySpec[] => keys(shift === 'off' ? row : row.toUpperCase())
  return [
    numbers,
    [...letters('qwertyuiop'), ...keys('@')],
    [...letters('asdfghjkl'), ENTER],
    [
      { key: 'Shift', label: shift === 'lock' ? 'Shift 고정' : 'Shift', size: 1.5 },
      ...letters('zxcvbnm'),
      ...keys('-_.')
    ],
    bottom('!#$')
  ]
}

const NEXT_SHIFT: Record<Shift, Shift> = { off: 'once', once: 'lock', lock: 'off' }

export function pressKey(
  view: KeyboardView,
  key: string
): { view: KeyboardView; send: string | null } {
  if (key === 'Shift') return { view: { ...view, shift: NEXT_SHIFT[view.shift] }, send: null }
  if (key === 'Page') {
    return {
      view: { page: view.page === 'letters' ? 'symbols' : 'letters', shift: 'off' },
      send: null
    }
  }
  const used = view.shift === 'once' && /^[A-Z]$/.test(key)
  return { view: used ? { ...view, shift: 'off' } : view, send: key }
}
