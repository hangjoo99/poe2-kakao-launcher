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
const SPACE: KeySpec = { key: ' ', label: '', name: '띄어쓰기', size: 7.5 }
const CLOSE: KeySpec = { key: 'Close', label: '닫기', size: 1.5 }

export function keyRows({ page, shift }: KeyboardView): KeySpec[][] {
  const numbers = [...keys('1234567890'), BACKSPACE]
  const bottom = (label: string): KeySpec[] => [{ key: 'Page', label, size: 1.5 }, SPACE, CLOSE]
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

export const REPEAT_DELAY_MS = 450
export const REPEAT_MS = 70
// 손가락을 끄는 것과 다른 손가락이 새로 닿은 것을 가르는 거리
const JUMP_PX = 40

export interface KeyInput {
  // key가 없으면 글자 키가 아닌 곳을 눌렀다.
  down: (key: string | undefined, x: number, y: number) => void
  move: (key: string | undefined, x: number, y: number) => void
  up: () => void
  // 소문자 자판으로 되돌린다.
  reset: () => void
}

// 누르는 순간 글자를 넣고, 지우기는 누르고 있으면 이어서 지운다.
export function createKeyInput(
  send: (key: string) => void,
  draw: (view: KeyboardView) => void
): KeyInput {
  let view = START_VIEW
  let last = { x: 0, y: 0 }
  let repeating: ReturnType<typeof setTimeout> | undefined
  const used = new Set<string>()
  const up = (): void => clearTimeout(repeating)
  const eraseAgain = (): void => {
    send('Backspace')
    repeating = setTimeout(eraseAgain, REPEAT_MS)
  }
  const use = (key: string): void => {
    up()
    used.add(key.toLowerCase())
    const result = pressKey(view, key)
    if (result.send !== null) send(result.send)
    if (result.send === 'Backspace') repeating = setTimeout(eraseAgain, REPEAT_DELAY_MS)
    if (result.view !== view) draw((view = result.view))
  }
  return {
    down: (key, x, y): void => {
      up()
      used.clear()
      last = { x, y }
      if (key !== undefined) use(key)
    },
    // 게임 모드는 터치를 마우스 하나로 바꿔 준다. 첫 손가락을 떼기 전에 둘째 손가락이 닿으면 새로 누른 신호 없이
    // 포인터만 그 자리로 건너뛴다. 두 엄지로 빨리 칠 때 글자가 빠지지 않게 이것도 누른 것으로 본다.
    // 첫 손가락이 조금 움직이면 포인터가 되돌아오므로, 한 번 넣은 키는 손을 뗄 때까지 다시 넣지 않는다.
    move: (key, x, y): void => {
      const jumped = Math.hypot(x - last.x, y - last.y) > JUMP_PX
      last = { x, y }
      if (jumped && key !== undefined && !used.has(key.toLowerCase())) use(key)
    },
    up,
    reset: (): void => {
      up()
      draw((view = START_VIEW))
    }
  }
}
