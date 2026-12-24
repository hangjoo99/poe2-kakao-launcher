import { initializeApp } from './app'
import { createUpdaterHandlers, parseTestFeed } from './updater'
import { isLaunchActive } from './poe2launch'

const log = require('electron-log')

// `--mode testfeed` 빌드에서만, 이 PC 안의 가짜 업데이트 서버로 업데이트 표시를 확인할 수 있다.
// 상수 조건이라 일반 test 빌드에서는 업데이트 코드가 번들에서 빠진다.
const testFeed = __TEST_UPDATE_FEED__
  ? parseTestFeed(process.env.POE2L_TEST_UPDATE_FEED)
  : undefined

initializeApp(
  __BUILD_CHANNEL__,
  __BUILD_CHANNEL__ === 'prod'
    ? createUpdaterHandlers(log)
    : __TEST_UPDATE_FEED__ && testFeed
      ? createUpdaterHandlers(log, { feedUrl: testFeed })
      : undefined,
  isLaunchActive,
  testFeed !== undefined
)
