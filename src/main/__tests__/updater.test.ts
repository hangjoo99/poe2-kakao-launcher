import { describe, expect, it } from 'vitest'
import { classifyUpdateError, parseTestFeed } from '../updater'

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
