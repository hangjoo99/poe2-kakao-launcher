import { describe, expect, it } from 'vitest'
import { parseTestFeed } from '../updater'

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
