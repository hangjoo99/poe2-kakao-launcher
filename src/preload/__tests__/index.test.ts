import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (event: Record<string, unknown>) => void

const mocks = vi.hoisted(() => {
  // preload는 브라우저에서 돌지만 테스트는 Node에서 돌아서, 쓰는 만큼만 흉내 낸다.
  class HTMLElement {
    isContentEditable = false
  }
  class HTMLInputElement extends HTMLElement {
    readOnly = false
    constructor(public type = 'text') {
      super()
    }
  }
  class HTMLTextAreaElement extends HTMLElement {
    readOnly = false
  }
  const listeners = new Map<string, Listener>()
  const page: { close?: () => void } = {}
  const document = { activeElement: null as unknown }
  Object.assign(globalThis, {
    HTMLElement,
    HTMLInputElement,
    HTMLTextAreaElement,
    document,
    window: Object.assign(page, {
      addEventListener: (name: string, listener: Listener) => listeners.set(name, listener)
    })
  })
  Object.assign(process, { contextIsolated: true })
  return {
    HTMLElement,
    HTMLInputElement,
    HTMLTextAreaElement,
    document,
    listeners,
    page,
    send: vi.fn(),
    contextBridge: {
      exposeInMainWorld: vi.fn(),
      executeInMainWorld: vi.fn(
        ({ func, args }: { func: (...values: unknown[]) => void; args: unknown[] }) => func(...args)
      )
    }
  }
})

vi.mock('electron', () => ({
  contextBridge: mocks.contextBridge,
  ipcRenderer: { send: mocks.send }
}))
vi.mock('@electron-toolkit/preload', () => ({ electronAPI: {} }))

const fire = (name: string, target: unknown, more: Record<string, unknown> = {}): void =>
  mocks.listeners.get(name)!({ isTrusted: true, isComposing: false, target, ...more })
const sent = (): unknown[] => mocks.send.mock.calls.flat()

describe('page script', () => {
  beforeAll(async () => {
    await import('../index')
  })

  beforeEach(() => {
    mocks.send.mockClear()
    mocks.document.activeElement = null
  })

  it('reports focus on text fields only, and ignores events made by the page', () => {
    for (const type of ['text', 'password', 'email', 'tel']) {
      fire('focusin', new mocks.HTMLInputElement(type))
    }
    fire('focusin', new mocks.HTMLTextAreaElement())
    expect(sent()).toEqual(Array(5).fill('launcher:text-focus'))

    mocks.send.mockClear()
    fire('focusin', new mocks.HTMLInputElement('checkbox'))
    fire('focusin', new mocks.HTMLElement())
    fire('focusin', Object.assign(new mocks.HTMLInputElement(), { readOnly: true }))
    fire('focusin', new mocks.HTMLInputElement(), { isTrusted: false })
    expect(sent()).toEqual([])
  })

  it('reports a second press on the field that already has focus, once per press', () => {
    const field = new mocks.HTMLInputElement()
    // 처음 누를 때는 focusin이 알리므로 여기서는 보내지 않는다.
    fire('pointerdown', field)
    mocks.document.activeElement = field
    fire('click', field)
    expect(sent()).toEqual([])
    fire('pointerdown', field)
    fire('click', field)
    fire('click', field)
    expect(sent()).toEqual(['launcher:text-focus'])
  })

  it('reports Enter in one-line fields, but not while composing Hangul or in long text', () => {
    const enter = { key: 'Enter' }
    fire('keydown', new mocks.HTMLInputElement('password'), enter)
    expect(sent()).toEqual(['launcher:text-done'])

    mocks.send.mockClear()
    fire('keydown', new mocks.HTMLInputElement(), { ...enter, isComposing: true })
    fire('keydown', new mocks.HTMLInputElement(), { key: 'a' })
    fire('keydown', new mocks.HTMLInputElement('submit'), enter)
    fire('keydown', new mocks.HTMLTextAreaElement(), enter)
    expect(sent()).toEqual([])
  })

  it('turns window.close() into a request to the launcher', () => {
    mocks.page.close!()
    expect(sent()).toEqual(['launcher:close-request'])
  })
})
