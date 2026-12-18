import electronUpdater, { type AppUpdater } from 'electron-updater'
import type { LogFunctions } from 'electron-log'

export interface UpdaterHandlers {
  registerListeners: (onUpdateReady: () => void) => void
  onReadyToShow: () => void
  install: () => void
}

export function getAutoUpdater(): AppUpdater {
  // Using destructuring to access autoUpdater due to the CommonJS module of 'electron-updater'.
  // It is a workaround for ESM compatibility issues, see https://github.com/electron-userland/electron-builder/issues/7976.
  const { autoUpdater } = electronUpdater
  return autoUpdater
}

export function createUpdaterHandlers(log: Pick<LogFunctions, 'info' | 'error'>): UpdaterHandlers {
  return {
    registerListeners: (onUpdateReady): void => {
      getAutoUpdater().on('checking-for-update', () => {
        log.info('Checking-for-update')
      })

      getAutoUpdater().on('error', (error) => {
        log.error('error', error)
      })

      // 사용 중 강제 재시작을 막기 위해 바로 설치하지 않는다. 사용자가 적용을 누르거나 앱을 종료할 때 설치된다.
      getAutoUpdater().on('update-downloaded', () => {
        log.info('Ready-for-update')
        onUpdateReady()
      })
    },
    onReadyToShow: (): void => {
      getAutoUpdater().checkForUpdates()
    },
    install: (): void => {
      getAutoUpdater().quitAndInstall()
    }
  }
}
