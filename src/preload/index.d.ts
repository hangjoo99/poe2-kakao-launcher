import { ElectronAPI } from '@electron-toolkit/preload'

export interface LauncherState {
  preferredClient: 'kakao' | 'global' | 'ask'
  panelOpen: boolean
  error: { kind: 'load' | 'crash'; description: string } | null
  updateReady: boolean
  updateAvailable: boolean
  popupOpen: boolean
  resting: boolean
}

export interface LauncherAPI {
  action: (name: string, value?: unknown) => Promise<void>
  getState: () => Promise<LauncherState>
  onState: (callback: (state: LauncherState) => void) => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: unknown
    launcher: LauncherAPI
  }
}
