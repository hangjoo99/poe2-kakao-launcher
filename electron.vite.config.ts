import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'

export default defineConfig(({ mode }) => ({
  main: {
    plugins: [externalizeDepsPlugin()],
    define: {
      // `electron-vite build --mode test` 로 만든 빌드만 test 채널이 된다.
      __BUILD_CHANNEL__: JSON.stringify(mode === 'test' ? 'test' : 'prod')
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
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
  renderer: {}
}))
