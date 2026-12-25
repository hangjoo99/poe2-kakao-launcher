import { initializeApp } from './app'
import { createUpdaterHandlers } from './updater'
import { isLaunchActive } from './poe2launch'
import { isNativeLinux } from './steamos'

const log = require('electron-log')

// 리눅스 시험판은 자동 업데이트를 하지 않는다. 원작자 릴리스에는 리눅스 파일이 없다.
initializeApp(isNativeLinux() ? undefined : createUpdaterHandlers(log), isLaunchActive)
