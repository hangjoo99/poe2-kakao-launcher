import { resolve } from 'path'
import { defineConfig } from 'electron-vite'

export default defineConfig(({ mode }) => ({
  main: {
    build: { target: 'node24' },
    define: {
      // `electron-vite build --mode test` 로 만든 빌드만 test 채널이 된다.
      __BUILD_CHANNEL__: JSON.stringify(mode === 'test' ? 'test' : 'prod')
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
