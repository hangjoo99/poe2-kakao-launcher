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
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {}
}))
