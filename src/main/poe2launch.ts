import { app, BrowserWindow, dialog } from 'electron'
import * as fs from 'fs'
import { spawn, type ChildProcess } from 'child_process'
import * as path from 'path'
import { download, CancelError } from 'electron-dl'
import { parseLaunchUrl } from './launchUrl'
import { loadSettings } from './settings'

const POE2_INSTALL_PATH_CONFIG = 'poe2-install-path.json'
const POE2_DRIVE_LETTERS = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
const POE2_FAST_SCAN_DRIVE_LETTERS = POE2_DRIVE_LETTERS.filter((drive) => drive !== 'Z')
const POE2_INSTALL_PATH_SUFFIXES = [
  'Kakaogames\\Path of Exile2',
  'kakaogames\\Path of Exile2',
  'Daum Games\\Path of Exile2',
  'Kakao Games\\Path of Exile2'
]
const POE2_FAST_SCAN_CHILD_PATHS = [
  '',
  'Path of Exile2',
  'Kakaogames\\Path of Exile2',
  'kakaogames\\Path of Exile2',
  'Daum Games\\Path of Exile2',
  'Kakao Games\\Path of Exile2'
]

type LaunchState = 'idle' | 'resolving' | 'launching' | 'spawned' | 'failed' | 'cancelled'
let launchState: LaunchState = 'idle'

export function isLaunchActive(): boolean {
  return launchState === 'resolving' || launchState === 'launching' || launchState === 'spawned'
}

type GameRunningListener = (running: boolean) => void
const gameRunningListeners = new Set<GameRunningListener>()

export function onGameRunningChange(listener: GameRunningListener): () => void {
  gameRunningListeners.add(listener)
  return () => gameRunningListeners.delete(listener)
}

function notifyGameRunning(running: boolean): void {
  gameRunningListeners.forEach((listener) => listener(running))
}

class LaunchFailure extends Error {}

const GAME_LAUNCH_FAILURE = '게임 실행에 실패했습니다. 설치 경로를 확인하고 다시 시도해주세요.'

export interface InstallCandidate {
  installPath: string
  steamItem: string
  displayPath: string
}

export type InstallChoice =
  | { kind: 'candidate'; installPath: string }
  | { kind: 'setup' | 'manual' | 'cancel' }

export type ChooseInstall = (candidates: InstallCandidate[]) => Promise<InstallChoice>

export async function poe2Launch(
  win: BrowserWindow,
  url: string,
  chooseInstall: ChooseInstall
): Promise<void> {
  if (isLaunchActive()) return
  launchState = 'resolving'

  try {
    const { token, userCode } = parseLaunchUrl(url)

    const executeKakao64 = 'PathOfExile_x64_KG.exe'
    let client = loadSettings().preferredClient
    const gamePath = await resolvePoe2InstallPath(win, executeKakao64, chooseInstall)
    if (!gamePath) {
      launchState = 'cancelled'
      return
    }

    if (client === 'ask') {
      const response = await dialog.showMessageBox(win, {
        type: 'question',
        buttons: [executeKakao64, `${executeKakao64} (글로벌 버전)`],
        defaultId: 0,
        title: 'Path of Exile 2',
        message: '어떤 클라이언트로 실행할까요?'
      })
      if (response.response === 0) client = 'kakao'
      else if (response.response === 1) client = 'global'
      else {
        launchState = 'cancelled'
        return
      }
    }

    launchState = 'launching'
    const exe = path.win32.join(gamePath, executeKakao64)
    // 게임 출력은 읽지 않으므로 파이프를 만들지 않는다. 읽지 않는 파이프가 차면 게임이 멈출 수 있다.
    const child =
      client === 'kakao'
        ? spawn(exe, ['--kakao', token, userCode], { cwd: gamePath, stdio: 'ignore' })
        : spawn(exe, { cwd: gamePath, stdio: 'ignore' })
    await observeGameProcess(win, child)
  } catch (error) {
    if (error instanceof CancelError) {
      launchState = 'cancelled'
    } else {
      await reportLaunchFailure(
        win,
        error instanceof LaunchFailure ? error.message : GAME_LAUNCH_FAILURE
      )
    }
  }
}

function observeGameProcess(win: BrowserWindow, child: ChildProcess): Promise<void> {
  return new Promise((resolve, reject) => {
    let spawned = false
    let finished = false
    child.once('spawn', () => {
      if (finished) return
      spawned = true
      launchState = 'spawned'
      notifyGameRunning(true)
      resolve()
    })
    child.on('error', () => {
      if (finished) return
      finished = true
      if (spawned) {
        notifyGameRunning(false)
        void reportLaunchFailure(win, GAME_LAUNCH_FAILURE)
      } else {
        reject(new LaunchFailure(GAME_LAUNCH_FAILURE))
      }
    })
    child.once('exit', () => {
      if (finished) return
      finished = true
      launchState = 'idle'
      if (spawned) notifyGameRunning(false)
      resolve()
    })
  })
}

async function reportLaunchFailure(win: BrowserWindow, message: string): Promise<void> {
  try {
    await dialog.showMessageBox(win, { type: 'error', title: 'Path of Exile 2', message })
  } catch {
    console.warn('Unable to show launch failure dialog')
  } finally {
    launchState = 'failed'
  }
}

async function resolvePoe2InstallPath(
  win: BrowserWindow,
  execute: string,
  chooseInstall: ChooseInstall
): Promise<string | null> {
  const gamePath = await findPoe2InstallPath(execute)

  if (gamePath) {
    return gamePath
  }

  const choice = await chooseInstall(await findOtherPrefixInstalls(execute))
  if (choice.kind === 'candidate') {
    if (!(await isPoe2InstallPath(choice.installPath, execute))) {
      throw new LaunchFailure('선택한 실행 파일을 확인할 수 없습니다.')
    }
    await saveCachedPoe2InstallPath(choice.installPath)
    return choice.installPath
  }
  if (choice.kind === 'manual') {
    return selectPoe2InstallPath(win, execute)
  }
  if (choice.kind === 'setup') {
    await poe2Setup(win)
  }

  return null
}

async function findOtherPrefixInstalls(execute: string): Promise<InstallCandidate[]> {
  const compatPath = process.env.STEAM_COMPAT_DATA_PATH
  if (!compatPath || !path.posix.isAbsolute(compatPath)) return []
  const ownPrefix = path.posix.normalize(compatPath)
  const parent = path.posix.dirname(ownPrefix)
  if (path.posix.basename(parent) !== 'compatdata') return []
  const root = path.win32.join('Z:\\', parent)
  const ownItem = path.posix.basename(ownPrefix)
  let entries: fs.Dirent[]
  try {
    entries = await fs.promises.readdir(root, { withFileTypes: true })
  } catch {
    return []
  }

  const candidates: InstallCandidate[] = []
  const seen = new Set<string>()
  for (const entry of entries) {
    // 저장소를 옮기며 바로가기(symlink)로 바꾼 prefix도 있으므로 실제 파일 확인은 isPoe2InstallPath에 맡긴다.
    const folder = entry.isDirectory() || entry.isSymbolicLink()
    if (!folder || !/^\d+$/.test(entry.name) || entry.name === ownItem) continue
    for (const suffix of POE2_INSTALL_PATH_SUFFIXES) {
      const installPath = path.win32.join(root, entry.name, 'pfx', 'drive_c', suffix)
      const key = installPath.toLowerCase()
      if (seen.has(key) || !(await isPoe2InstallPath(installPath, execute))) continue
      seen.add(key)
      candidates.push({
        installPath,
        steamItem: entry.name,
        displayPath: path.win32.join('C:\\', suffix)
      })
    }
  }
  return candidates
}

async function findPoe2InstallPath(execute: string): Promise<string | null> {
  const cachedInstallPath = await readCachedPoe2InstallPath(execute)
  if (cachedInstallPath) {
    console.log('Found Path of Exile 2 at cached install path:', cachedInstallPath)
    return cachedInstallPath
  }

  for (const installPath of getKnownPoe2InstallPaths()) {
    if (await isPoe2InstallPath(installPath, execute)) {
      console.log('Found Path of Exile 2 at known install path:', installPath)
      await saveCachedPoe2InstallPath(installPath)
      return installPath
    }
  }

  for (const drive of POE2_FAST_SCAN_DRIVE_LETTERS) {
    const driveRoot = getDriveRoot(drive)
    try {
      const entries = await fs.promises.readdir(driveRoot, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory()) {
          continue
        }

        const foundPath = await findPoe2InstallPathInFirstLevelDirectory(
          driveRoot,
          entry.name,
          execute
        )
        if (foundPath) {
          console.log(`Found Path of Exile 2 in ${drive}:`, foundPath)
          await saveCachedPoe2InstallPath(foundPath)
          return foundPath
        }
      }
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        continue
      }
      console.warn(`Unable to scan ${driveRoot}:`, error)
    }
  }

  console.log('Path of Exile 2 is not installed')
  return null
}

function getKnownPoe2InstallPaths(): string[] {
  return POE2_DRIVE_LETTERS.flatMap((drive) =>
    POE2_INSTALL_PATH_SUFFIXES.map((suffix) => path.win32.join(getDriveRoot(drive), suffix))
  )
}

function getDriveRoot(drive: string): string {
  return `${drive}:\\`
}

async function findPoe2InstallPathInFirstLevelDirectory(
  driveRoot: string,
  directoryName: string,
  execute: string
): Promise<string | null> {
  for (const childPath of POE2_FAST_SCAN_CHILD_PATHS) {
    const installPath = path.win32.join(driveRoot, directoryName, childPath)
    if (await isPoe2InstallPath(installPath, execute)) {
      return installPath
    }
  }

  return null
}

async function isPoe2InstallPath(installPath: string, execute: string): Promise<boolean> {
  try {
    return (await fs.promises.stat(path.win32.join(installPath, execute))).isFile()
  } catch {
    return false
  }
}

async function readCachedPoe2InstallPath(execute: string): Promise<string | null> {
  try {
    const config = JSON.parse(await fs.promises.readFile(getPoe2InstallPathConfigPath(), 'utf-8'))
    if (typeof config.installPath !== 'string') {
      return null
    }

    if (await isPoe2InstallPath(config.installPath, execute)) {
      return config.installPath
    }

    console.warn('Cached Path of Exile 2 install path is invalid:', config.installPath)
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return null
    }

    console.warn('Unable to read Path of Exile 2 install path config:', error)
  }

  return null
}

async function saveCachedPoe2InstallPath(installPath: string): Promise<void> {
  try {
    const configPath = getPoe2InstallPathConfigPath()
    await fs.promises.mkdir(path.dirname(configPath), { recursive: true })
    await fs.promises.writeFile(configPath, JSON.stringify({ installPath }, null, 2))
    console.log('Saved Path of Exile 2 install path:', installPath)
  } catch (error) {
    console.warn('Unable to save Path of Exile 2 install path config:', error)
  }
}

function getPoe2InstallPathConfigPath(): string {
  return path.join(app.getPath('userData'), POE2_INSTALL_PATH_CONFIG)
}

async function selectPoe2InstallPath(win: BrowserWindow, execute: string): Promise<string | null> {
  const result = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'Path of Exile 2 실행 파일', extensions: ['exe'] }],
    title: 'Path of Exile 2 실행 파일 선택',
    buttonLabel: '선택',
    defaultPath: path.win32.join('C:\\Kakaogames\\Path of Exile2', execute)
  })

  const selectedPath = (result.filePaths && result.filePaths[0]) || ''
  if (result.canceled || selectedPath === '') {
    return null
  }

  const selectedFileName = path.win32.basename(selectedPath).toLowerCase()
  if (selectedFileName !== execute.toLowerCase()) {
    throw new LaunchFailure(`${execute} 파일을 선택해주세요.`)
  }

  const installPath = path.win32.dirname(selectedPath)
  if (!(await isPoe2InstallPath(installPath, execute))) {
    throw new LaunchFailure('선택한 실행 파일을 확인할 수 없습니다.')
  }

  await saveCachedPoe2InstallPath(installPath)

  return installPath
}

async function poe2Setup(win: BrowserWindow): Promise<void> {
  // 다음 주소에서 클라이언트 설치파일 다운로드
  // https://patch.poe2.kakaogames.com/kg_live/Game/poe2/Install/PathOfExile2_Setup.exe
  const url = 'https://patch.poe2.kakaogames.com/kg_live/Game/poe2/Install/PathOfExile2_Setup.exe'

  const targetDir = app.getPath('temp')
  console.log('Target Directory:', targetDir)

  try {
    await fs.promises.mkdir(targetDir, { recursive: true })
    await download(win, url, {
      directory: targetDir,
      filename: 'PathOfExile2_Setup.exe'
    })
  } catch (error) {
    if (error instanceof CancelError) {
      console.log('Download is canceled')
      throw error
    }
    throw new LaunchFailure('설치 프로그램 다운로드에 실패했습니다. 다시 시도해주세요.')
  }

  const setupPath = path.join(targetDir, 'PathOfExile2_Setup.exe')
  console.log('Setup Path:', setupPath)
  try {
    const installer = spawn(setupPath)
    let info: Promise<unknown> = Promise.resolve()
    await new Promise<void>((resolve, reject) => {
      installer.once('spawn', () => {
        info = dialog
          .showMessageBox(win, {
            type: 'info',
            title: 'Path of Exile 2',
            message: '설치 프로그램이 표시될것입니다. 설치 완료 후 게임 시작 버튼을 다시 클릭하세요'
          })
          .catch(() => {})
      })
      installer.on('error', reject)
      installer.once('exit', () => resolve())
    })
    await info
  } catch {
    throw new LaunchFailure('설치 프로그램을 실행하지 못했습니다. 다시 시도해주세요.')
  }
}

// function poe2ChangeFont(win: BrowserWindow, fontPath: string): void {
//   // 먼저 선택된 경로의 폰트를 C:\\Windows\\Fonts 폴더로 'poe2.ttf' 이름으로 복사
//   fs.copyFile(fontPath, 'C:\\Windows\\Fonts\\poe2.ttf', (error) => {
//     if (error) {
//       console.error('poe2ChangeFont::Copy:: ', error)
//       throw error
//     }

//     // 레지스트리 변경
//     // HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts
//     // "POE2 Launcher Font"="poe2.ttf"

//     const targetDir = app.getPath('temp')
//     console.log('Target Directory:', targetDir)

//     // targetDir 경로가 존재하지 않는 경우 폴더 생성
//     if (!fs.existsSync(targetDir)) {
//       fs.mkdirSync(targetDir, { recursive: true })
//     }

//     // 레지스트리 변경 스크립트 생성
//     const regScript = path.join(targetDir, 'poe2_font.reg')
//     fs.writeFileSync(
//       regScript,
//       'Windows Registry Editor Version 5.00\n\n' +
//         '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts]\n' +
//         '"POE2 Launcher Font"="poe2.ttf"\n\n' +
//         '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\FontSubstitutes]\n' +
//         '"Noto Sans CJK TC"="POE2 Launcher Font"\n' +
//         '"Spoqa Han Sans Neo"="POE2 Launcher Font"\n'
//     )

//     // 레지스트리 변경 스크립트 실행
//     spawn('regedit', ['/s', regScript])

//     // 완료 메시지 출력
//     dialog.showMessageBox(win, {
//       type: 'info',
//       title: 'Path of Exile 2',
//       message: '폰트 변경이 완료되었습니다. 런쳐를 재시작해주세요'
//     })
//   })
// }

// function poe2RestoreFont(win: BrowserWindow) {
//   // 레지스트리 항목 삭제
//   // HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts
//   // "POE2 Launcher Font" 삭제
//   // HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows NT\CurrentVersion\FontSubstitutes
//   // "Noto Sans CJK TC" 및 "Spoqa Han Sans Neo" 삭제

//   const targetDir = app.getPath('temp')
//   console.log('Target Directory:', targetDir)

//   // targetDir 경로가 존재하지 않는 경우 폴더 생성
//   if (!fs.existsSync(targetDir)) {
//     fs.mkdirSync(targetDir, { recursive: true })
//   }

//   // 레지스트리 변경 스크립트 생성
//   const regScript = path.join(targetDir, 'poe2_font_restore.reg')
//   fs.writeFileSync(
//     regScript,
//     'Windows Registry Editor Version 5.00\n\n' +
//       '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts]\n' +
//       '"POE2 Launcher Font"=-\n\n' +
//       '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\FontSubstitutes]\n' +
//       '"Noto Sans CJK TC"=-\n' +
//       '"Spoqa Han Sans Neo"=-\n'
//   )

//   // 레지스트리 변경 스크립트 실행
//   spawn('regedit', ['/s', regScript])

//   // 완료 메시지 출력
//   dialog.showMessageBox(win, {
//     type: 'info',
//     title: 'Path of Exile 2',
//     message: '폰트 변경이 원복되었습니다. 런쳐를 재시작해주세요'
//   })
// }
