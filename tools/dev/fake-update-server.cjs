/* eslint-disable @typescript-eslint/explicit-function-return-type */
// 시험용 가짜 업데이트 서버. 업데이트 표시(확인 → 내려받는 중 → 적용 준비)를 실제 업데이트 서버 없이 확인한다.
// 이 PC 안(127.0.0.1)에서만 열리고, 가짜 파일은 설치되지 않는다.
//
// 사용법
//   다운로드 진행률은 Windows에서만 확인할 수 있습니다.
//   1) node tools/dev/fake-update-server.cjs 8765
//   2) 가짜 서버용 시험 빌드(yarn electron-vite build --mode testfeed)를 아래 환경변수와 함께 실행
//        POE2L_TEST_UPDATE_FEED=http://127.0.0.1:8765/ok electron .
//   주소 끝: /ok 새 버전(9.9.9) 있음 · /same 같은 버전 · /broken 서버 오류
//   이 환경변수는 testfeed 빌드에서만 읽히고, 127.0.0.1 / localhost / [::1] 주소만 받는다.
//   설치 파일로 만들 때는 electron-builder에 -c.extraMetadata.version=0.1.14 를 붙인다. 네 자리 버전은 업데이터가 거부한다.
//   일반 시험 빌드(--mode test)와 배포 설치 파일에는 이 기능이 들어가지 않는다.
const http = require('http')
const crypto = require('crypto')

const port = Number(process.argv[2] || 8765)
const CURRENT = require('../../package.json').version
const payload = crypto.randomBytes(3 * 1024 * 1024)
const sha512 = crypto.createHash('sha512').update(payload).digest('base64')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const latestYml = (version) =>
  [
    `version: ${version}`,
    'files:',
    `  - url: fake-Setup-${version}.exe`,
    `    sha512: ${sha512}`,
    `    size: ${payload.length}`,
    `path: fake-Setup-${version}.exe`,
    `sha512: ${sha512}`,
    `releaseDate: '2026-01-01T00:00:00.000Z'`,
    ''
  ].join('\n')

http
  .createServer(async (req, res) => {
    const [, scenario, file] = req.url.split('?')[0].split('/')
    if (scenario === 'broken') {
      res.writeHead(404)
      return res.end()
    }
    const version = scenario === 'same' ? CURRENT : '9.9.9'
    if (file === 'latest.yml' || file === 'latest-linux.yml') {
      res.writeHead(200, { 'content-type': 'text/yaml' })
      return res.end(latestYml(version))
    }
    if (file && file.endsWith('.exe')) {
      res.writeHead(200, { 'content-length': payload.length })
      // 진행률이 보이도록 천천히 보낸다.
      for (let i = 0; i < payload.length; i += 128 * 1024) {
        res.write(payload.subarray(i, i + 128 * 1024))
        await sleep(150)
      }
      return res.end()
    }
    res.writeHead(404)
    res.end()
  })
  .listen(port, '127.0.0.1', () => console.log(`fake update server on http://127.0.0.1:${port}`))
