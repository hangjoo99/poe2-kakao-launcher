import { initializeApp } from './app'
import { createUpdaterHandlers } from './updater'

const log = require('electron-log')

initializeApp(
  __BUILD_CHANNEL__,
  __BUILD_CHANNEL__ === 'prod' ? createUpdaterHandlers(log) : undefined
)
