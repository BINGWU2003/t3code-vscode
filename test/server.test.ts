import { describe, expect, it } from 'vitest'
import { credential, originOf } from '../src/server'

describe('t3 server', () => {
  it('allows loopback and TLS, rejects cleartext remote, credentials and URL suffixes', () => {
    expect(originOf('http://127.0.0.1:3773/')).toBe('http://127.0.0.1:3773')
    expect(originOf('https://t3.example')).toBe('https://t3.example')
    for (const value of [
      'http://t3.example',
      'https://user:pass@t3.example',
      'https://t3.example/a',
      'file:///etc',
      'https://t3.example/#token=secret',
    ])
      expect(() => originOf(value)).toThrow()
  })
  it('reads plain codes, fragment, query and app links', () => {
    for (const value of [
      'code',
      'http://localhost/pair#token=code',
      'https://test/pair?token=code',
      `t3code://pair?pairingUrl=${encodeURIComponent('http://localhost/pair#token=code')}`,
    ])
      expect(credential(value)).toBe('code')
    expect(() => credential('http://localhost/pair')).toThrow()
  })
})
