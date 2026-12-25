import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SteamSetupError,
  buildGameCommand,
  findGameInstalls,
  findProton,
  findSteam,
  gameEnvironment,
  parseVdf
} from '../steamos'

// 리눅스 경로를 어느 PC에서나 시험할 수 있게 가짜 파일 목록을 쓴다.
const disk = vi.hoisted(() => ({
  files: new Map<string, string>(),
  links: new Map<string, string>()
}))

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
vi.mock('fs', () => {
  const missing = (): Error => Object.assign(new Error('missing'), { code: 'ENOENT' })
  const resolve = (file: string): string => {
    for (const [from, to] of disk.links) {
      if (file === from || file.startsWith(`${from}/`)) return to + file.slice(from.length)
    }
    return file
  }
  const under = (dir: string): string[] =>
    [...disk.files.keys()].filter((file) => file.startsWith(`${dir}/`))
  return {
    promises: {
      readFile: async (file: string): Promise<string> => {
        const text = disk.files.get(resolve(file))
        if (text === undefined) throw missing()
        return text
      },
      stat: async (file: string): Promise<{ isFile: () => boolean }> => {
        const isFile = disk.files.has(resolve(file))
        if (!isFile && under(resolve(file)).length === 0) throw missing()
        return { isFile: (): boolean => isFile }
      },
      readdir: async (dir: string): Promise<string[]> => {
        const real = resolve(dir)
        const names = under(real).map((file) => file.slice(real.length + 1).split('/')[0])
        if (names.length === 0) throw missing()
        return [...new Set(names)]
      },
      realpath: async (file: string): Promise<string> => {
        const real = resolve(file)
        if (!disk.files.has(real) && under(real).length === 0) throw missing()
        return real
      }
    }
  }
})

const home = '/home/deck'
const root = `${home}/.local/share/Steam`
const card = '/run/media/deck/SD'
const exe = 'PathOfExile_x64_KG.exe'
const steam = { root, libraries: [root, card] }
const runtime = `${root}/steamapps/common/SteamLinuxRuntime_4/_v2-entry-point`
const install = `${root}/steamapps/compatdata/123/pfx/drive_c/Kakaogames/Path of Exile2`

function addProton(
  library: string,
  name: string,
  runtimeId = '4183110',
  folder = 'steamapps/common'
): string {
  const dir = `${library}/${folder}/${name}`
  disk.files.set(`${dir}/proton`, '')
  disk.files.set(
    `${dir}/toolmanifest.vdf`,
    `"manifest"\n{\n  "version" "2"\n  "require_tool_appid" "${runtimeId}"\n}`
  )
  return dir
}

function addRuntime(): void {
  disk.files.set(
    `${root}/steamapps/appmanifest_4183110.acf`,
    '"AppState"\n{\n\t"appid"\t\t"4183110"\n\t"installdir"\t\t"SteamLinuxRuntime_4"\n}'
  )
  disk.files.set(runtime, '')
}

beforeEach(() => {
  disk.files.clear()
  disk.links.clear()
})

describe('parseVdf', () => {
  it('reads nested sections, escapes and comments', () => {
    expect(
      parseVdf('// note "x"\n"LibraryFolders"\n{\n "0" { "Path" "/a \\"b\\"" }\n "1" "y"\n}')
    ).toEqual({ libraryfolders: { '0': { path: '/a "b"' }, '1': 'y' } })
  })

  it('rejects broken nesting', () => {
    expect(() => parseVdf('}')).toThrow()
    expect(() => parseVdf('{')).toThrow()
  })
})

describe('findSteam', () => {
  it('lists the internal library and mounted SD cards once', async () => {
    disk.files.set(
      `${root}/steamapps/libraryfolders.vdf`,
      `"libraryfolders"\n{\n"0"\n{\n"path" "${home}/.steam/steam"\n}\n"1"\n{\n"path" "${card}"\n}\n"2"\n{\n"path" "/run/media/deck/GONE"\n}\n}`
    )
    disk.files.set(`${card}/steamapps/x`, '')
    disk.links.set(`${home}/.steam/steam`, root)
    expect(await findSteam(home)).toEqual({ root, libraries: [root, card] })
  })

  it('explains when Steam is missing', async () => {
    await expect(findSteam(home)).rejects.toBeInstanceOf(SteamSetupError)
  })
})

describe('findGameInstalls', () => {
  it('finds games in any Steam item regardless of folder case', async () => {
    const other = `${card}/steamapps/compatdata/77/pfx/drive_c/kakaogames/path of exile2`
    disk.files.set(`${install}/${exe}`, '')
    disk.files.set(`${other}/${exe}`, '')
    expect(await findGameInstalls(steam, exe)).toEqual([
      { installPath: install, steamItem: '123', displayPath: 'C:\\Kakaogames\\Path of Exile2' },
      { installPath: other, steamItem: '77', displayPath: 'C:\\kakaogames\\path of exile2' }
    ])
  })

  it('ignores unfinished installs, other folders and linked duplicates', async () => {
    disk.files.set(`${install}/${exe}`, '')
    disk.files.set(`${root}/steamapps/compatdata/5/pfx/drive_c/Kakaogames/Path of Exile2/a.txt`, '')
    disk.files.set(
      `${root}/steamapps/compatdata/old/pfx/drive_c/Kakaogames/Path of Exile2/${exe}`,
      ''
    )
    disk.files.set(
      `${root}/steamapps/compatdata/9/pfx/drive_c/Kakaogames/Path of Exile2/${exe}`,
      ''
    )
    disk.links.set(`${root}/steamapps/compatdata/9/pfx/drive_c/Kakaogames/Path of Exile2`, install)
    expect((await findGameInstalls(steam, exe)).map(({ steamItem }) => steamItem)).toEqual(['123'])
  })
})

describe('findProton', () => {
  it('prefers the Proton the game item used last', async () => {
    addRuntime()
    addProton(root, 'Proton - Experimental')
    const used = addProton(root, 'Proton 10.0')
    disk.files.set(
      `${root}/steamapps/compatdata/123/config_info`,
      `10.0-4\n${used}/files/share/fonts/\n`
    )
    expect(await findProton(steam, install)).toEqual({ name: 'Proton 10.0', dir: used, runtime })
  })

  it('falls back to Experimental, then to the newest version', async () => {
    addRuntime()
    addProton(root, 'Proton 9.0')
    addProton(card, 'Proton 11.0')
    addProton(root, 'GE-Proton11-19', '4183110', 'compatibilitytools.d')
    expect((await findProton(steam, install)).name).toBe('Proton 11.0')
    addProton(root, 'Proton - Experimental')
    expect((await findProton(steam, install)).name).toBe('Proton - Experimental')
  })

  it('compares GE-Proton versions as numbers', async () => {
    addRuntime()
    addProton(root, 'GE-Proton9-20', '4183110', 'compatibilitytools.d')
    addProton(root, 'GE-Proton11-19', '4183110', 'compatibilitytools.d')
    expect((await findProton(steam, install)).name).toBe('GE-Proton11-19')
  })

  it('tells a missing Proton from a missing runtime', async () => {
    await expect(findProton(steam, install)).rejects.toThrow('Proton을 찾지 못했습니다')
    addProton(root, 'Proton - Experimental')
    await expect(findProton(steam, install)).rejects.toThrow('Steam Linux Runtime')
  })
})

describe('buildGameCommand', () => {
  const input = {
    steam,
    proton: { name: 'Proton 10.0', dir: `${root}/steamapps/common/Proton 10.0`, runtime },
    dataPath: `${home}/.config/launcher/proton`,
    installPath: install,
    program: `${install}/${exe}`,
    args: ['--kakao', 'fake token', 'fakeUser'],
    env: {}
  }

  it('runs the game through the runtime with its own Proton data folder', () => {
    const { command, args, options } = buildGameCommand(input)
    expect(command).toBe(runtime)
    expect(args).toEqual([
      '--verb=waitforexitandrun',
      '--',
      `${root}/steamapps/common/Proton 10.0/proton`,
      'waitforexitandrun',
      `${install}/${exe}`,
      '--kakao',
      'fake token',
      'fakeUser'
    ])
    expect(options.cwd).toBe(install)
    expect(options.env).toMatchObject({
      STEAM_COMPAT_CLIENT_INSTALL_PATH: root,
      STEAM_COMPAT_DATA_PATH: input.dataPath,
      STEAM_COMPAT_MOUNTS: install
    })
    // 토큰은 실행 인자로만 넘긴다.
    expect(JSON.stringify(options.env)).not.toContain('fake token')
  })
})

describe('buildGameCommand with a linked game folder', () => {
  it('lets Proton see both the link and the real folder', () => {
    const { options } = buildGameCommand({
      steam,
      proton: { name: 'Proton 10.0', dir: '/p', runtime },
      dataPath: '/data',
      installPath: install,
      program: 'cmd.exe',
      args: [],
      env: {},
      realInstallPath: `${card}/game`
    })
    expect(options.env.STEAM_COMPAT_MOUNTS).toBe(`${install}:${card}/game`)
  })
})

describe('gameEnvironment', () => {
  it('removes AppImage paths but keeps the Steam ones', () => {
    const env = gameEnvironment({
      APPDIR: '/tmp/.mount_x',
      APPIMAGE: '/home/deck/a.AppImage',
      LD_LIBRARY_PATH: '/tmp/.mount_x/usr/lib:/steam/lib',
      GSETTINGS_SCHEMA_DIR: '/tmp/.mount_x/usr/share/glib-2.0/schemas',
      LD_PRELOAD: '/steam/gameoverlayrenderer.so',
      SteamGameId: '123'
    })
    expect(env).toEqual({
      LD_LIBRARY_PATH: '/steam/lib',
      LD_PRELOAD: '/steam/gameoverlayrenderer.so',
      SteamGameId: '123'
    })
  })

  it('drops logging switches that could write the launch arguments to a file', () => {
    expect(
      gameEnvironment({
        PROTON_LOG: '1',
        PROTON_LOG_DIR: '/x',
        PROTON_DUMP_DEBUG_COMMANDS: '1',
        WINEDEBUG: '+process',
        PRESSURE_VESSEL_VERBOSE: '1',
        STEAM_LINUX_RUNTIME_LOG: '1',
        PROTON_USE_WINED3D: '1'
      })
    ).toEqual({ PROTON_USE_WINED3D: '1' })
  })
})
