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

export function isSteamProton(env: Record<string, string | undefined>): boolean {
  return Boolean(env.STEAM_COMPAT_DATA_PATH)
}

// Steam Proton에서 실행 중이고 데스크톱 모드(KDE)가 아닐 때만 자동으로 연다.
// 일반 Windows PC나 데스크톱 모드에서는 물리 키보드를 쓰므로 방해하지 않는다.
export function shouldAutoOpenKeyboard(env: Record<string, string | undefined>): boolean {
  if (!isSteamProton(env)) return false
  return env.XDG_CURRENT_DESKTOP?.toUpperCase() !== 'KDE'
}

export interface SteamKeyboard {
  request: (options?: { force?: boolean }) => void
  // 런처가 연 키보드가 있을 때만 닫는다. STEAM + X로 직접 연 키보드는 건드리지 않는다.
  dismiss: () => void
  // 닫으려던 것만 취소한다. 닫혀 있는 키보드를 열지는 않는다.
  keep: () => void
}

// Enter를 누르면 페이지가 바로 다음 칸으로 넘어가기도 한다. 그때는 키보드를 닫지 않고 그대로 둔다.
// 닫기와 열기를 연달아 보내면 Proton에서 순서가 뒤바뀌어 키보드가 닫힌 채로 남을 수 있기 때문이다.
export const DISMISS_DELAY_MS = 400
// 다음 칸이 늦게 나타나면 닫은 직후에 다시 열게 된다. 같은 이유로 이만큼 띄운다.
// DISMISS_DELAY_MS보다 짧아야 미뤄 둔 열기가 다음 닫기보다 항상 먼저 나간다.
export const REOPEN_GAP_MS = 150

// 입력칸을 옮길 때마다 요청이 몰리지 않도록 자동 요청은 일정 간격으로 줄인다. 실패해도 런처 동작에는 영향이 없다.
// 키보드가 떠 있으면 다른 버튼이 눌리지 않으므로, 입력을 마치면(Enter, 로그인 창 닫힘) 바로 닫는다.
export function createSteamKeyboard(
  open: (url: string) => Promise<void>,
  now: () => number = Date.now,
  minGapMs = 1500,
  warn: (message: string, error: unknown) => void = console.warn
): SteamKeyboard {
  let last = -Infinity
  let closedAt = -Infinity
  let opened = false
  let closing: ReturnType<typeof setTimeout> | undefined
  const keep = (): void => clearTimeout(closing)
  const sendOpen = (): void => {
    open(KEYBOARD_URL).catch((error: unknown) => {
      opened = false
      warn('Unable to open the Steam keyboard:', error)
    })
  }
  return {
    keep,
    request: ({ force = false } = {}): void => {
      keep()
      const time = now()
      if (!force && time - last < minGapMs) return
      last = time
      opened = true
      // 절전에서 깨어날 때처럼 시계가 뒤로 가도 이 간격보다 오래 기다리지 않는다.
      const wait = Math.min(closedAt + REOPEN_GAP_MS - time, REOPEN_GAP_MS)
      if (wait > 0) setTimeout(sendOpen, wait)
      else sendOpen()
    },
    dismiss: (): void => {
      keep()
      closing = setTimeout(() => {
        if (!opened) return
        opened = false
        closedAt = now()
        // 닫은 뒤 다시 칸을 누르면 간격 제한 없이 바로 열려야 한다.
        last = -Infinity
        open(KEYBOARD_CLOSE_URL).catch((error: unknown) =>
          warn('Unable to close the Steam keyboard:', error)
        )
      }, DISMISS_DELAY_MS)
    }
  }
}
