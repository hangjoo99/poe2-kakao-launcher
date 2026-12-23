// 스팀덱 게임 모드에서 글자 입력칸을 누르면 Steam 화상 키보드를 띄운다.
// 비 Steam 앱은 Steam이 키보드를 자동으로 열어 주지 않아서(STEAM + X 필요), 런처가 Steam에 요청한다.
export const KEYBOARD_URL = 'steam://open/keyboard'
export const KEYBOARD_CLOSE_URL = 'steam://close/keyboard'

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

export interface SteamKeyboard {
  request: (options?: { force?: boolean }) => void
  // 런처가 연 키보드가 있을 때만 닫는다. STEAM + X로 직접 연 키보드는 건드리지 않는다.
  dismiss: () => void
}

// 입력칸을 옮길 때마다 요청이 몰리지 않도록 자동 요청은 일정 간격으로 줄인다. 실패해도 런처 동작에는 영향이 없다.
// 키보드가 떠 있으면 다른 버튼이 눌리지 않으므로, 입력을 마치면(Enter, 로그인 창 닫힘) 바로 닫는다.
export function createSteamKeyboard(
  open: (url: string) => Promise<void>,
  now: () => number = Date.now,
  minGapMs = 1500,
  warn: (message: string, error: unknown) => void = console.warn
): SteamKeyboard {
  let last = -Infinity
  let opened = false
  const send = (url: string): void => {
    open(url).catch((error: unknown) => warn('Unable to reach the Steam keyboard:', error))
  }
  return {
    request: ({ force = false } = {}): void => {
      const time = now()
      if (!force && time - last < minGapMs) return
      last = time
      opened = true
      send(KEYBOARD_URL)
    },
    dismiss: (): void => {
      if (!opened) return
      opened = false
      // Enter를 누르면 바로 다음 칸으로 넘어가기도 한다. 그때 키보드가 다시 열리도록 간격 제한을 푼다.
      last = -Infinity
      send(KEYBOARD_CLOSE_URL)
    }
  }
}
