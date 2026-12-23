import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {}

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit'
])

function isTextEntry(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return !target.readOnly
  if (target instanceof HTMLInputElement) {
    return !target.readOnly && !NON_TEXT_INPUT_TYPES.has(target.type)
  }
  return target instanceof HTMLElement && target.isContentEditable
}

// 입력칸에 포커스가 가면 런처에 알린다. 사용자가 누른 경우와 페이지가 스스로 포커스를 준 경우 모두 해당한다.
// 페이지가 만든 가짜 이벤트(isTrusted=false)는 무시한다.
// 페이지에는 아무 API도 노출하지 않고, 런처는 요청한 페이지의 주소를 다시 확인한다.
const reportTextFocus = (): void => ipcRenderer.send('launcher:text-focus')

window.addEventListener(
  'focusin',
  (event) => {
    if (event.isTrusted && isTextEntry(event.target)) reportTextFocus()
  },
  true
)

// 키보드를 닫은 뒤 이미 선택된 칸을 다시 누르면 focusin이 생기지 않는다. 이때도 키보드가 열리게 따로 알린다.
let pressedWhileFocused = false
window.addEventListener(
  'pointerdown',
  (event) => {
    pressedWhileFocused = event.isTrusted && event.target === document.activeElement
  },
  true
)
window.addEventListener(
  'click',
  (event) => {
    if (pressedWhileFocused && event.isTrusted && isTextEntry(event.target)) reportTextFocus()
    pressedWhileFocused = false
  },
  true
)

// 사이트와 로그인 창은 메인 창 안에 있어서, 페이지의 window.close()가 런처 창을 닫아 버린다.
// 런처에 요청만 보내고 어떤 화면을 닫을지는 런처가 정한다.
if (process.contextIsolated) {
  contextBridge.executeInMainWorld({
    func: (requestClose: () => void) => {
      window.close = (): void => requestClose()
    },
    args: [(): void => ipcRenderer.send('launcher:close-request')]
  })
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
