import { initializeApp } from './app'
import { createUpdaterHandlers } from './updater'
import { isLaunchActive } from './poe2launch'

const log = require('electron-log')

initializeApp(
  __BUILD_CHANNEL__,
  __BUILD_CHANNEL__ === 'prod' ? createUpdaterHandlers(log) : undefined,
  isLaunchActive
)
