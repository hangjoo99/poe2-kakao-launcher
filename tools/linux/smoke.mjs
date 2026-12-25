/* eslint-disable @typescript-eslint/explicit-function-return-type */
// 사용법: node smoke.mjs <AppImage> <결과 폴더>
// 가짜 Steam 폴더와 가짜 Proton으로 리눅스판을 실행해, 점검, 게시판 버튼, 게임 시작 요청을 확인한다.
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const app = path.resolve(process.argv[2])
const out = path.resolve(process.argv[3])
const port = 9333
const token = 'fake-token-1234'
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-'))
const steam = path.join(home, '.local/share/Steam')
const common = path.join(steam, 'steamapps/common')
const compat = path.join(steam, 'steamapps/compatdata/123')
const game = path.join(compat, 'pfx/drive_c/Kakaogames/Path of Exile2')
const calls = path.join(home, 'calls.txt')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function write(file, text, mode = 0o644) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text, { mode })
}

fs.mkdirSync(out, { recursive: true })
write(
  path.join(steam, 'steamapps/libraryfolders.vdf'),
  `"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"${steam}"\n\t}\n}\n`
)
write(
  path.join(steam, 'steamapps/appmanifest_4183110.acf'),
  '"AppState"\n{\n\t"installdir"\t\t"SteamLinuxRuntime_4"\n}\n'
)
write(
  path.join(common, 'SteamLinuxRuntime_4/_v2-entry-point'),
  '#!/bin/bash\n[ "$1" = --verb=waitforexitandrun ] && [ "$2" = -- ] || exit 9\nshift 2\nexec "$@"\n',
  0o755
)
const proton = path.join(common, 'Proton - Experimental')
write(
  path.join(proton, 'toolmanifest.vdf'),
  '"manifest"\n{\n  "commandline" "/proton %verb%"\n  "require_tool_appid" "4183110"\n}\n'
)
write(
  path.join(proton, 'proton'),
  `#!/bin/bash
{ printf '%s|' "$PWD" "$STEAM_COMPAT_DATA_PATH" "\${APPDIR-none}" "$LD_LIBRARY_PATH" "$@"; echo; } >> '${calls}'
case "$2" in *PathOfExile*) sleep 6;; esac
exit 0
`,
  0o755
)
write(path.join(compat, 'config_info'), `11.0\n${proton}/files/share/fonts/\n`)
write(path.join(game, 'PathOfExile_x64_KG.exe'), '')

const env = { ...process.env, HOME: home, XDG_CURRENT_DESKTOP: 'gamescope' }
delete env.XDG_CONFIG_HOME
const child = spawn(app, [`--remote-debugging-port=${port}`], {
  env,
  stdio: [
    'ignore',
    fs.openSync(path.join(out, 'app.log'), 'w'),
    fs.openSync(path.join(out, 'app-err.log'), 'w')
  ]
})

async function until(what, check, seconds = 30) {
  const end = Date.now() + seconds * 1000
  while (Date.now() < end) {
    const value = await check().catch(() => undefined)
    if (value) return value
    await wait(300)
  }
  throw new Error(`시간 초과: ${what}`)
}

const targets = async () => (await fetch(`http://127.0.0.1:${port}/json/list`)).json()

async function evaluate(match, expression) {
  const target = (await targets()).find(({ url }) => url.includes(match))
  if (!target) throw new Error(`no page: ${match}`)
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  })
  try {
    return await new Promise((resolve, reject) => {
      socket.onmessage = ({ data }) => {
        const { result } = JSON.parse(data)
        if (result?.exceptionDetails) reject(new Error(result.exceptionDetails.text))
        else resolve(result?.result?.value)
      }
      const params = { expression, awaitPromise: true, returnByValue: true, userGesture: true }
      socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params }))
    })
  } finally {
    socket.close()
  }
}

const toolbar = 'renderer/index.html'
const state = () => evaluate(toolbar, 'window.launcher.getState()')
const click = (selector) => evaluate(toolbar, `document.querySelector('${selector}').click()`)
const shot = (name) => execFileSync('scrot', ['-o', path.join(out, `${name}.png`)])
const callLines = () =>
  fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').trim().split('\n') : []
const passed = []
function check(name, ok, detail = '') {
  if (!ok) throw new Error(`실패: ${name} ${detail}`)
  passed.push(name)
  console.log(`통과: ${name}`)
}
function filesUnder(dir) {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
}

try {
  await until('런처 화면', state, 40)
  await until('공식 홈페이지', async () =>
    (await targets()).some(({ url }) => url.startsWith('https://pathofexile2.kakaogames.com/main'))
  )
  // 창이 뜨는 시각과 그 뒤의 화면을 나눠 남긴다. 창이 떴는데도 검으면 그리기 문제다.
  const started = Date.now()
  await until('창 표시', async () =>
    execFileSync('xdotool', ['search', '--onlyvisible', '--name', 'POE2']).toString().trim()
  )
  console.log(`창 표시: ${Date.now() - started}ms`)
  for (const second of [1, 3, 6]) {
    await wait(second === 1 ? 1000 : second === 3 ? 2000 : 3000)
    shot(`home-${second}s`)
  }

  await click('#settings')
  await click('#setup-check-run')
  const report = await until('점검', async () => {
    const { setupCheck } = await state()
    return setupCheck && !setupCheck.running && setupCheck.report
  })
  check('점검', report.includes('게임: 찾음') && report.includes('Proton 실행: 성공'), report)
  await wait(500)
  shot('settings')

  for (const [action, board] of [
    ['news', 'community/announcement'],
    ['patchNotes', 'community/patch-notes']
  ]) {
    await click(`[data-action=${action}]`)
    await until(action, async () => (await targets()).some(({ url }) => url.endsWith(board)))
    await wait(5000)
    shot(action)
    check(`게시판 ${action}`, true)
  }

  await click('[data-action=home]')
  await until('홈', async () => (await targets()).some(({ url }) => url.endsWith('.com/main')))
  await wait(3000)
  await evaluate(
    'kakaogames.com/main',
    `void (location.href = 'kakaogamesstarter://poe2%7Clive%7Cexe%7C${token}%7Cfake-user')`
  )
  await until('게임 실행 중 상태', async () => (await state()).gameRunning)
  shot('running')
  const last = callLines().at(-1).split('|')
  const [cwd, data, appDir, libraries, verb, exe, ...args] = last
  check('게임 폴더에서 실행', cwd === game, cwd)
  check(
    '전용 Proton 폴더',
    data.startsWith(path.join(home, '.config')) && !data.includes('compatdata'),
    data
  )
  check('AppImage 경로 제거', appDir === 'none' && !libraries.includes('.mount_'), libraries)
  check(
    '실행 인자',
    verb === 'waitforexitandrun' && exe === path.join(game, 'PathOfExile_x64_KG.exe')
  )
  check('토큰 전달', args.slice(0, 3).join('|') === `--kakao|${token}|fake-user`)
  await until('게임이 끝난 뒤 홈 복귀', async () => {
    const { gameRunning, resting } = await state()
    return !gameRunning && !resting
  })
  check('게임이 끝난 뒤 홈 복귀', true)

  const config = filesUnder(path.join(home, '.config'))
  const leaked = config.filter((file) => fs.readFileSync(file).includes(token))
  const logs = ['app.log', 'app-err.log'].filter((file) =>
    fs.readFileSync(path.join(out, file)).includes(token)
  )
  check(
    '토큰이 파일과 기록에 남지 않음',
    leaked.length + logs.length === 0,
    [...leaked, ...logs].join()
  )
  const old = filesUnder(compat).map((file) => path.relative(compat, file))
  check('기존 Steam 항목 폴더 그대로', old.length === 2, old.join())
  fs.copyFileSync(
    config.find((file) => file.endsWith('launch-log.txt')),
    path.join(out, 'launch-log.txt')
  )
  console.log(`모두 통과 (${passed.length})`)
} catch (error) {
  try {
    shot('failure')
    console.error(
      JSON.stringify(await state()),
      callLines(),
      (await targets()).map(({ url }) => url)
    )
  } catch {
    // 런처가 켜지지 않았으면 남길 화면이 없다.
  }
  console.error(error)
  process.exitCode = 1
} finally {
  child.kill()
  await wait(1000)
  process.exit()
}
