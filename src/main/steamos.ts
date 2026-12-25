import * as fs from 'fs'
import * as path from 'path'

// 리눅스판: 런처는 SteamOS에서 바로 돌고, 게임만 Steam에 설치된 Proton으로 켠다.
// Steam 폴더와 다른 Steam 항목의 파일은 읽기만 한다. Proton 환경(prefix)은 런처 전용 폴더에 따로 만든다.
const { posix } = path

const GAME_FOLDER = 'path of exile2'
const PUBLISHER_FOLDERS = ['kakaogames', 'kakao games', 'daum games']
const DEFAULT_PROTON = 'Proton - Experimental'

export function isNativeLinux(): boolean {
  return process.platform === 'linux'
}

// 화면에 그대로 보여 줄 수 있는 문구만 담는다.
export class SteamSetupError extends Error {}

export interface SteamPaths {
  root: string
  // steamapps 폴더가 들어 있는 라이브러리들(내장 저장소, SD카드)
  libraries: string[]
}

export interface GameInstall {
  installPath: string
  steamItem: string
  displayPath: string
}

export interface ProtonTool {
  name: string
  dir: string
  // Proton을 감싸는 Steam Linux Runtime의 실행 파일
  runtime: string
}

export interface GameCommand {
  command: string
  args: string[]
  options: { cwd: string; env: NodeJS.ProcessEnv }
}

type Vdf = { [key: string]: string | Vdf }

// Steam 설정 파일(VDF)에서 필요한 "키" "값"과 { } 묶음만 읽는다. 키는 소문자로 맞춘다.
export function parseVdf(text: string): Vdf {
  const root: Vdf = {}
  const stack: Vdf[] = [root]
  let key: string | undefined
  for (const [, comment, quoted, brace] of text.matchAll(
    /(\/\/[^\n]*)|"((?:\\.|[^"\\])*)"|([{}])/g
  )) {
    if (comment !== undefined) continue
    const top = stack[stack.length - 1]
    if (brace === '{') {
      if (key === undefined) throw new Error('invalid VDF')
      const child: Vdf = {}
      top[key] = child
      stack.push(child)
      key = undefined
    } else if (brace === '}') {
      if (stack.length === 1) throw new Error('invalid VDF')
      stack.pop()
      key = undefined
    } else {
      const value = quoted.replace(/\\(["\\])/g, '$1')
      if (key === undefined) key = value.toLowerCase()
      else {
        top[key] = value
        key = undefined
      }
    }
  }
  return root
}

function section(vdf: Vdf, key: string): Vdf {
  const value = vdf[key]
  return value !== undefined && typeof value !== 'string' ? value : {}
}

async function readVdf(file: string): Promise<Vdf> {
  try {
    return parseVdf(await fs.promises.readFile(file, 'utf-8'))
  } catch {
    return {}
  }
}

async function isFile(file: string): Promise<boolean> {
  try {
    return (await fs.promises.stat(file)).isFile()
  } catch {
    return false
  }
}

async function list(dir: string): Promise<string[]> {
  try {
    return await fs.promises.readdir(dir)
  } catch {
    return []
  }
}

async function realPath(dir: string): Promise<string | null> {
  try {
    return await fs.promises.realpath(dir)
  } catch {
    return null
  }
}

export async function findSteam(home: string): Promise<SteamPaths> {
  for (const candidate of ['.local/share/Steam', '.steam/steam', '.steam/root']) {
    const root = await realPath(posix.join(home, candidate))
    if (!root) continue
    const file = posix.join(root, 'steamapps/libraryfolders.vdf')
    if (!(await isFile(file))) continue
    const folders = section(await readVdf(file), 'libraryfolders')
    const paths = Object.values(folders).flatMap((entry) =>
      typeof entry !== 'string' && typeof entry.path === 'string' ? [entry.path] : []
    )
    // 빠져 있는 SD카드의 라이브러리는 건너뛴다.
    const libraries = await Promise.all([root, ...paths].map(realPath))
    return {
      root,
      libraries: [...new Set(libraries.filter((library): library is string => library !== null))]
    }
  }
  throw new SteamSetupError(
    'Steam 폴더를 찾지 못했습니다. Steam을 한 번 실행한 뒤 다시 시도해 주세요.'
  )
}

// 리눅스는 폴더 이름의 대소문자를 구분하므로, 설치 프로그램이 만든 이름을 대소문자 구분 없이 찾는다.
async function gameFoldersIn(driveC: string, execute: string): Promise<string[]> {
  const found: string[] = []
  for (const publisher of await list(driveC)) {
    if (!PUBLISHER_FOLDERS.includes(publisher.toLowerCase())) continue
    for (const folder of await list(posix.join(driveC, publisher))) {
      if (folder.toLowerCase() !== GAME_FOLDER) continue
      const installPath = posix.join(driveC, publisher, folder)
      if (await isFile(posix.join(installPath, execute))) found.push(installPath)
    }
  }
  return found
}

// 기존 윈도우용 런처로 설치한 게임을 Steam 항목 폴더(compatdata)에서 찾는다.
export async function findGameInstalls(steam: SteamPaths, execute: string): Promise<GameInstall[]> {
  const installs = new Map<string, GameInstall>()
  for (const library of steam.libraries) {
    const compatdata = posix.join(library, 'steamapps/compatdata')
    for (const steamItem of await list(compatdata)) {
      if (!/^\d+$/.test(steamItem)) continue
      const driveC = posix.join(compatdata, steamItem, 'pfx/drive_c')
      for (const installPath of await gameFoldersIn(driveC, execute)) {
        // 바로가기(symlink)로 이어진 같은 폴더는 한 번만 보여 준다.
        const real = (await realPath(installPath)) ?? installPath
        if (installs.has(real)) continue
        const displayPath = `C:\\${posix.relative(driveC, installPath).replaceAll('/', '\\')}`
        installs.set(real, { installPath, steamItem, displayPath })
      }
    }
  }
  return [...installs.values()]
}

async function findRuntime(steam: SteamPaths, appId: string): Promise<string | null> {
  if (!/^\d+$/.test(appId)) return null
  for (const library of steam.libraries) {
    const steamapps = posix.join(library, 'steamapps')
    const manifest = await readVdf(posix.join(steamapps, `appmanifest_${appId}.acf`))
    const folder = section(manifest, 'appstate').installdir
    if (typeof folder !== 'string' || folder === '') continue
    const entry = posix.join(steamapps, 'common', folder, '_v2-entry-point')
    if (await isFile(entry)) return entry
  }
  return null
}

function protonRank(name: string): number {
  if (name === DEFAULT_PROTON) return Infinity
  const version = /^Proton (\d+)\.(\d+)/.exec(name)
  return version ? Number(version[1]) * 100 + Number(version[2]) : -1
}

// 게임을 설치한 Steam 항목이 마지막으로 쓴 Proton을 먼저 고른다. 형식이 바뀌어 못 읽으면 기본 순서를 따른다.
async function lastUsedProton(installPath: string): Promise<string> {
  const compat = /^(.*\/compatdata\/\d+)\/pfx\//.exec(installPath)?.[1]
  if (!compat) return ''
  try {
    return await fs.promises.readFile(posix.join(compat, 'config_info'), 'utf-8')
  } catch {
    return ''
  }
}

export async function findProton(steam: SteamPaths, installPath: string): Promise<ProtonTool> {
  const dirs = [
    ...steam.libraries.map((library) => posix.join(library, 'steamapps/common')),
    posix.join(steam.root, 'compatibilitytools.d')
  ]
  const tools: ProtonTool[] = []
  let missingRuntime = false
  for (const parent of dirs) {
    for (const name of await list(parent)) {
      const dir = posix.join(parent, name)
      if (!(await isFile(posix.join(dir, 'proton')))) continue
      const manifest = section(await readVdf(posix.join(dir, 'toolmanifest.vdf')), 'manifest')
      const appId = manifest.require_tool_appid
      const runtime = typeof appId === 'string' ? await findRuntime(steam, appId) : null
      if (runtime) tools.push({ name, dir, runtime })
      else missingRuntime = true
    }
  }
  if (tools.length === 0) {
    throw new SteamSetupError(
      missingRuntime
        ? 'Proton은 있지만 함께 쓰는 Steam Linux Runtime이 없습니다. Steam에서 Proton을 쓰는 게임을 한 번 실행하면 설치됩니다.'
        : 'Proton을 찾지 못했습니다. Steam 라이브러리의 도구에서 Proton Experimental을 설치해 주세요.'
    )
  }
  const lastUsed = await lastUsedProton(installPath)
  tools.sort((a, b) => {
    const [rankA, rankB] = [protonRank(a.name), protonRank(b.name)]
    if (rankA !== rankB) return rankB > rankA ? 1 : -1
    return b.name.localeCompare(a.name, 'en', { numeric: true })
  })
  return tools.find(({ name }) => lastUsed.includes(`/${name}/`)) ?? tools[0]
}

// AppImage가 자기 라이브러리를 쓰려고 바꿔 둔 경로가 게임에 넘어가면 Proton이 잘못된 파일을 읽을 수 있다.
// 기록을 켜는 변수는 실행 인자(토큰)를 파일에 남길 수 있어 넘기지 않는다.
export function gameEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = { ...env }
  const appDir = env.APPDIR
  if (appDir) {
    for (const [name, value] of Object.entries(result)) {
      if (!value?.includes(appDir)) continue
      const kept = value.split(':').filter((part) => !part.startsWith(appDir))
      if (kept.length > 0) result[name] = kept.join(':')
      else delete result[name]
    }
  }
  for (const name of ['APPDIR', 'APPIMAGE', 'ARGV0', 'OWD', 'CHROME_DESKTOP']) delete result[name]
  for (const name of Object.keys(result)) {
    if (
      name.startsWith('PROTON_LOG') ||
      name === 'PROTON_DUMP_DEBUG_COMMANDS' ||
      name === 'WINEDEBUG' ||
      name === 'PRESSURE_VESSEL_VERBOSE' ||
      name.startsWith('STEAM_LINUX_RUNTIME_') ||
      name === 'G_MESSAGES_DEBUG'
    )
      delete result[name]
  }
  return result
}

export interface GameCommandInput {
  steam: SteamPaths
  proton: ProtonTool
  // 런처 전용 Proton 환경 폴더
  dataPath: string
  installPath: string
  // 리눅스 경로 또는 Windows 경로
  program: string
  args: string[]
  env: NodeJS.ProcessEnv
  // 게임 폴더가 다른 곳(SD카드)으로 이어진 바로가기일 때의 실제 위치
  realInstallPath?: string
}

export function buildGameCommand(input: GameCommandInput): GameCommand {
  const { steam, proton, dataPath, installPath, program, args, env } = input
  const verb = 'waitforexitandrun'
  return {
    command: proton.runtime,
    args: [`--verb=${verb}`, '--', posix.join(proton.dir, 'proton'), verb, program, ...args],
    options: {
      cwd: installPath,
      env: {
        ...gameEnvironment(env),
        STEAM_COMPAT_CLIENT_INSTALL_PATH: steam.root,
        STEAM_COMPAT_DATA_PATH: dataPath,
        STEAM_COMPAT_INSTALL_PATH: installPath,
        STEAM_COMPAT_TOOL_PATHS: [proton.dir, posix.dirname(proton.runtime)].join(':'),
        // SD카드처럼 홈 폴더 밖에 있는 게임도 Proton 안에서 보이게 한다.
        STEAM_COMPAT_MOUNTS: [...new Set([installPath, input.realInstallPath ?? installPath])].join(
          ':'
        )
      }
    }
  }
}
