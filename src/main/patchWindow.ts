import { execFile } from 'child_process'
import * as path from 'path'
import { isSteamProton } from './repaint'

// 게임 패치 창의 글상자는 배경이 투명해야 하는데, Wine은 이를 지원하지 않아 창 기본 배경색(흰색)으로 칠한다.
// 밝은 글자가 흰 배경에 묻히므로, 게임이 읽을 창 기본 배경색을 어둡게, 글자색을 밝게 바꿔 둔다.
// 이 위치는 Wine이 임시 설정을 두는 곳이라 디스크에 남지 않고, 런처와 게임이 모두 꺼지면 사라진다.
const TEMPORARY_COLORS = 'HKCU\\Software\\Wine\\Temporary System Parameters\\Control Panel\\Colors'
const COLORS = { Window: '0 0 0', WindowText: '220 214 200' }
const TIMEOUT_MS = 3000

function setColor(name: string, value: string): Promise<void> {
  const reg = path.win32.join(process.env.SystemRoot || 'C:\\windows', 'system32', 'reg.exe')
  const args = ['add', TEMPORARY_COLORS, '/v', name, '/t', 'REG_SZ', '/d', value, '/f']
  return new Promise((resolve, reject) => {
    execFile(reg, args, { timeout: TIMEOUT_MS, windowsHide: true }, (error) =>
      error ? reject(error) : resolve()
    )
  })
}

// 색을 못 바꿔도 게임은 그대로 실행한다.
export async function darkenPatchWindow(): Promise<void> {
  if (!isSteamProton(process.env)) return
  try {
    await Promise.all(Object.entries(COLORS).map(([name, value]) => setColor(name, value)))
    console.log('Patch window colors set')
  } catch {
    console.warn('Unable to set patch window colors')
  }
}
