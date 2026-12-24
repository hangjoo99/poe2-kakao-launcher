import { resolve } from 'path'
import { defineConfig } from 'electron-vite'

export default defineConfig(({ mode }) => ({
  main: {
    build: { target: 'node24' },
    define: {
      // `electron-vite build --mode test` 로 만든 빌드만 test 채널이 된다.
      // `--mode testfeed` 는 test 채널이면서, 이 PC 안의 가짜 업데이트 서버를 쓸 수 있는 빌드다.
      // 일반 test 빌드에는 업데이트 코드가 들어가지 않는다(CI가 확인한다).
      __BUILD_CHANNEL__: JSON.stringify(mode === 'test' || mode === 'testfeed' ? 'test' : 'prod'),
      __TEST_UPDATE_FEED__: JSON.stringify(mode === 'testfeed')
    }
  },
  preload: {
    build: {
      target: 'node24',
      // Electron 45 may run popups in a sandboxed process, which cannot require npm packages.
      externalizeDeps: { exclude: ['@electron-toolkit/preload'] },
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/preload/index.ts'),
          toolbar: resolve(__dirname, 'src/preload/toolbar.ts')
        },
        // sandbox가 켜진 툴바 preload는 ESM을 쓸 수 없어 CommonJS로 만든다.
        output: { format: 'cjs' }
      }
    }
  },
  renderer: { build: { target: 'chrome156' } }
}))
