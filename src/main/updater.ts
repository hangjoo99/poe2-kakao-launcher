import electronUpdater, { type AppUpdater } from 'electron-updater'
import type { LogFunctions } from 'electron-log'

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'latest'
  | 'error'
  | 'off'

export interface UpdateStatus {
  phase: UpdatePhase
  version?: string
  percent?: number
}

export interface UpdaterHandlers {
  registerListeners: (onStatus: (patch: UpdateStatus) => void) => void
  onReadyToShow: () => void
  checkNow: () => void
  install: () => void
}

export interface UpdaterOptions {
  // 시험용 가짜 업데이트 서버(루프백 주소). 지정하면 GitHub 대신 이 서버만 보고, 설치는 하지 않는다.
  feedUrl?: string
}

// 가짜 업데이트 서버는 이 PC 안(루프백) 주소만 허용한다. 다른 주소로 업데이트 파일을 받아 오는 경로를 만들지 않기 위해서다.
export function parseTestFeed(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    const { protocol, hostname, port } = new URL(value)
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(hostname)
    if (!['http:', 'https:'].includes(protocol) || !loopback || !port) return undefined
    return value.replace(/\/+$/, '')
  } catch {
    return undefined
  }
}

export function getAutoUpdater(): AppUpdater {
  // Using destructuring to access autoUpdater due to the CommonJS module of 'electron-updater'.
  // It is a workaround for ESM compatibility issues, see https://github.com/electron-userland/electron-builder/issues/7976.
  const { autoUpdater } = electronUpdater
  return autoUpdater
}

export function createUpdaterHandlers(
  log: Pick<LogFunctions, 'info' | 'error'>,
  options: UpdaterOptions = {}
): UpdaterHandlers {
  let report: (patch: UpdateStatus) => void = () => undefined
  const { feedUrl } = options

  const check = (): void => {
    const updater = getAutoUpdater()
    Promise.resolve(updater.checkForUpdates())
      .then((result) => {
        // 설치되지 않은 개발 실행에서는 업데이터가 아무 일도 하지 않는다.
        if (result === null) report({ phase: 'off' })
      })
      .catch((error: unknown) => {
        log.error('update check failed', error)
        report({ phase: 'error' })
      })
  }

  return {
    registerListeners: (onStatus): void => {
      report = onStatus
      const updater = getAutoUpdater()
      if (feedUrl) {
        updater.setFeedURL({ provider: 'generic', url: feedUrl })
        updater.forceDevUpdateConfig = true
        updater.autoInstallOnAppQuit = false
      }

      updater.on('checking-for-update', () => {
        log.info('Checking-for-update')
        onStatus({ phase: 'checking' })
      })

      updater.on('update-available', (info) => {
        log.info('Update-available', info?.version)
        onStatus({ phase: 'available', version: info?.version })
      })

      updater.on('update-not-available', () => {
        log.info('Update-not-available')
        onStatus({ phase: 'latest' })
      })

      updater.on('download-progress', (progress) => {
        onStatus({ phase: 'downloading', percent: Math.round(progress?.percent ?? 0) })
      })

      updater.on('error', (error) => {
        log.error('error', error)
        onStatus({ phase: 'error' })
      })

      // 사용 중 강제 재시작을 막기 위해 바로 설치하지 않는다. 사용자가 적용을 누르거나 앱을 종료할 때 설치된다.
      updater.on('update-downloaded', (info) => {
        log.info('Ready-for-update')
        onStatus({ phase: 'ready', version: info?.version })
      })
    },
    onReadyToShow: check,
    checkNow: check,
    install: (): void => {
      if (feedUrl) {
        log.info('Test feed: skipping the installer on purpose')
        return
      }
      getAutoUpdater().quitAndInstall()
    }
  }
}
