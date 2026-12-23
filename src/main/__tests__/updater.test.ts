import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CHECK_TIMEOUT_MS,
  classifyUpdateError,
  createUpdaterHandlers,
  parseTestFeed
} from '../updater'

const updater = vi.hoisted(() => ({
  on: vi.fn<(event: string, handler: (value?: unknown) => void) => void>(),
  checkForUpdates: vi.fn<() => Promise<unknown>>(),
  checkForUpdatesPromise: null as Promise<unknown> | null,
  netSession: { closeAllConnections: vi.fn(() => Promise.resolve()) }
}))

vi.mock('electron-updater', () => ({ default: { autoUpdater: updater } }))

describe('parseTestFeed', () => {
  it('accepts only loopback addresses with an explicit port', () => {
    expect(parseTestFeed('http://127.0.0.1:8765')).toBe('http://127.0.0.1:8765')
    expect(parseTestFeed('http://localhost:8765/')).toBe('http://localhost:8765')
    expect(parseTestFeed('http://[::1]:9000/feed')).toBe('http://[::1]:9000/feed')
  })

  it('rejects remote hosts, missing ports, other schemes and junk', () => {
    expect(parseTestFeed(undefined)).toBeUndefined()
    expect(parseTestFeed('')).toBeUndefined()
    expect(parseTestFeed('http://example.com:8765')).toBeUndefined()
    expect(parseTestFeed('http://127.0.0.1')).toBeUndefined()
    expect(parseTestFeed('http://127.0.0.1.evil.example:80')).toBeUndefined()
    expect(parseTestFeed('ftp://127.0.0.1:21')).toBeUndefined()
    expect(parseTestFeed('not a url')).toBeUndefined()
  })
})

describe('classifyUpdateError', () => {
  it('treats connection problems as network errors', () => {
    expect(classifyUpdateError(new Error('net::ERR_INTERNET_DISCONNECTED'))).toBe('network')
    expect(classifyUpdateError(Object.assign(new Error('x'), { code: 'ENOTFOUND' }))).toBe(
      'network'
    )
    expect(classifyUpdateError(new Error('getaddrinfo EAI_AGAIN github.com'))).toBe('network')
  })

  it('treats HTTP and timeout problems as server errors', () => {
    expect(classifyUpdateError(Object.assign(new Error('x'), { statusCode: 404 }))).toBe('server')
    expect(classifyUpdateError(new Error('HttpError: 403 rate limit exceeded'))).toBe('server')
    expect(classifyUpdateError(new Error('net::ERR_TIMED_OUT'))).toBe('server')
  })

  it('falls back to other and never throws on odd input', () => {
    expect(classifyUpdateError(new Error('something odd'))).toBe('other')
    expect(classifyUpdateError(undefined)).toBe('other')
    expect(classifyUpdateError('text')).toBe('other')
  })
})

describe('update check timeout', () => {
  const log = { info: vi.fn(), error: vi.fn() }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('cuts a check that never answers and reports one server failure reason', async () => {
    let fail: (error: Error) => void = () => undefined
    updater.checkForUpdates.mockReturnValue(new Promise((_, reject) => (fail = reject)))
    const onStatus = vi.fn()
    const handlers = createUpdaterHandlers(log)
    handlers.registerListeners(onStatus)
    handlers.checkNow()

    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS - 1)
    expect(onStatus).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(updater.netSession.closeAllConnections).toHaveBeenCalledOnce()
    expect(onStatus).toHaveBeenLastCalledWith({ phase: 'error', reason: 'server', manual: true })

    // 연결을 끊으면 electron-updater도 오류를 알린다. '인터넷 연결' 안내로 바뀌면 안 된다.
    const closed = new Error('net::ERR_CONNECTION_CLOSED')
    updater.on.mock.calls.find(([event]) => event === 'error')![1](closed)
    fail(closed)
    await vi.advanceTimersByTimeAsync(0)
    expect(onStatus.mock.calls.map(([status]) => status.reason)).toEqual([
      'server',
      'server',
      'server'
    ])
  })

  it('forgets the stuck check so that checking again sends a new request', async () => {
    // electron-updater처럼, 끝나지 않은 확인이 있으면 새로 요청하지 않는다.
    const request = vi.fn(() => new Promise<unknown>(() => undefined))
    updater.checkForUpdates.mockImplementation(() => (updater.checkForUpdatesPromise ??= request()))
    const handlers = createUpdaterHandlers(log)
    handlers.registerListeners(vi.fn())
    handlers.checkNow()
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS)
    handlers.checkNow()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('gives a new check the full time even when another call came just before it', async () => {
    updater.checkForUpdates.mockReturnValue(new Promise(() => undefined))
    const handlers = createUpdaterHandlers(log)
    const onStatus = vi.fn()
    handlers.registerListeners(onStatus)
    handlers.onReadyToShow()
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS - 1000)
    handlers.checkNow()
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS - 1)
    expect(onStatus).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(onStatus).toHaveBeenCalledOnce()
  })

  it('leaves a finished check and the download that follows alone', async () => {
    updater.checkForUpdates.mockResolvedValue({})
    const handlers = createUpdaterHandlers(log)
    const onStatus = vi.fn()
    handlers.registerListeners(onStatus)
    handlers.onReadyToShow()
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS * 2)
    expect(updater.netSession.closeAllConnections).not.toHaveBeenCalled()
    expect(onStatus).not.toHaveBeenCalled()
  })
})
