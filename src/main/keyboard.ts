// 스팀덱 게임 모드에서 글자 입력칸을 누르면 Steam 화상 키보드를 띄운다.
// 비 Steam 앱은 Steam이 키보드를 자동으로 열어 주지 않아서(STEAM + X 필요), 런처가 Steam에 요청한다.
export const KEYBOARD_URL = 'steam://open/keyboard'

const ALLOWED_DOMAINS = ['kakao.com', 'kakaogames.com']

// 로그인과 인증 페이지(카카오 계정, 카카오게임즈)에서 온 요청만 받는다.
export function isKeyboardOrigin(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url)
    if (protocol !== 'https:') return false
    return ALLOWED_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))
  } catch {
    return false
  }
}

// Steam Proton에서 실행 중이고 데스크톱 모드(KDE)가 아닐 때만 자동으로 연다.
// 일반 Windows PC나 데스크톱 모드에서는 물리 키보드를 쓰므로 방해하지 않는다.
export function shouldAutoOpenKeyboard(env: Record<string, string | undefined>): boolean {
  if (!env.STEAM_COMPAT_DATA_PATH) return false
  return env.XDG_CURRENT_DESKTOP?.toUpperCase() !== 'KDE'
}

export interface KeyboardOpener {
  (options?: { force?: boolean }): void
}

// 입력칸을 옮길 때마다 요청이 몰리지 않도록 자동 요청은 일정 간격으로 줄인다. 실패해도 런처 동작에는 영향이 없다.
export function createKeyboardOpener(
  open: (url: string) => Promise<void>,
  now: () => number = Date.now,
  minGapMs = 1500,
  warn: (message: string, error: unknown) => void = console.warn
): KeyboardOpener {
  let last = -Infinity
  return ({ force = false } = {}) => {
    const time = now()
    if (!force && time - last < minGapMs) return
    last = time
    open(KEYBOARD_URL).catch((error: unknown) => warn('Unable to open the Steam keyboard:', error))
  }
}
