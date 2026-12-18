import type { LauncherState } from '../../preload/index.d'

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T
}

function render(state: LauncherState): void {
  const zoomText = `${Math.round(state.zoomFactor * 100)}%`
  byId('zoom').textContent = zoomText
  byId('zoom-panel').textContent = zoomText
  byId('update').hidden = !(state.updateAvailable && state.updateReady)
  byId('close-popup').hidden = !state.popupOpen
  byId('settings').setAttribute('aria-pressed', String(state.panelOpen))

  byId('panel').hidden = !state.panelOpen
  byId('error').hidden = state.panelOpen || state.error === null
  if (state.error) {
    byId('error-title').textContent =
      state.error.kind === 'crash' ? '페이지가 응답하지 않습니다' : '페이지를 불러오지 못했습니다'
    byId('error-detail').textContent = state.error.description
  }

  document.querySelectorAll<HTMLButtonElement>('[data-client]').forEach((button) => {
    button.setAttribute('aria-checked', String(button.dataset.client === state.preferredClient))
  })
}

function focusableButtons(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('button')).filter(
    (button) => !button.disabled && button.offsetParent !== null
  )
}

function moveFocus(step: number): void {
  const buttons = focusableButtons()
  if (buttons.length === 0) return
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const next = index === -1 ? 0 : (index + step + buttons.length) % buttons.length
  buttons[next].focus()
}

function init(): void {
  document.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest('button')
    if (!target) return
    if (target.dataset.client) {
      void window.launcher.action('setPreferredClient', target.dataset.client)
    } else if (target.dataset.action) {
      void window.launcher.action(target.dataset.action)
    }
  })

  // 게임패드 방향키를 Steam Input에서 화살표 키로 쓰면 버튼 사이를 이동할 수 있다.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault()
      moveFocus(1)
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveFocus(-1)
    } else if (event.key === 'Escape' && !byId('panel').hidden) {
      void window.launcher.action('togglePanel')
    }
  })

  window.addEventListener('focus', () => {
    if (!(document.activeElement instanceof HTMLButtonElement)) moveFocus(1)
  })

  window.launcher.onState((state) => render(state))
  void window.launcher.getState().then(render)
}

init()
