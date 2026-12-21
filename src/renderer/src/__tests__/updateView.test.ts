import { describe, expect, it } from 'vitest'
import { describeUpdate } from '../updateView'

describe('describeUpdate', () => {
  it('shows the current version and a check action when up to date', () => {
    expect(describeUpdate({ phase: 'latest' }, '0.1.14')).toMatchObject({
      label: 'v0.1.14 · 최신 버전이에요',
      tone: 'quiet',
      action: 'checkUpdate',
      actionDisabled: false,
      progress: null
    })
  })

  it('does not double the v prefix on either version', () => {
    expect(describeUpdate({ phase: 'idle' }, 'v0.1.14').label).toBe('v0.1.14 · 업데이트 확인 전')
    expect(describeUpdate({ phase: 'ready', version: 'v0.2.0' }, '0.1.14').label).toBe(
      '새 버전 v0.2.0 준비됐어요'
    )
  })

  it('disables the check while checking or downloading and shows progress', () => {
    expect(describeUpdate({ phase: 'checking' }, '0.1.14').actionDisabled).toBe(true)
    expect(describeUpdate({ phase: 'available', version: '0.2.0' }, '0.1.14')).toMatchObject({
      tone: 'active',
      actionDisabled: true,
      progress: null
    })
    expect(
      describeUpdate({ phase: 'downloading', version: '0.2.0', percent: 42 }, '0.1.14')
    ).toMatchObject({ label: '새 버전 v0.2.0 · 42% 내려받는 중', progress: 42, actionDisabled: true })
  })

  it('clamps a stray progress value into 0-100', () => {
    expect(describeUpdate({ phase: 'downloading', percent: 180 }, '0.1.14').progress).toBe(100)
    expect(describeUpdate({ phase: 'downloading', percent: -5 }, '0.1.14').progress).toBe(0)
    expect(describeUpdate({ phase: 'downloading' }, '0.1.14').progress).toBe(0)
  })

  it('turns the action into a labelled apply button once the update is ready', () => {
    expect(describeUpdate({ phase: 'ready', version: '0.2.0' }, '0.1.14')).toMatchObject({
      tone: 'ready',
      action: 'installUpdate',
      actionLabel: '업데이트 적용',
      actionText: '적용',
      actionDisabled: false
    })
  })

  it('offers a retry after a failed check', () => {
    expect(describeUpdate({ phase: 'error' }, '0.1.14')).toMatchObject({
      label: '업데이트 확인에 실패했어요',
      tone: 'warn',
      action: 'checkUpdate',
      actionLabel: '다시 확인',
      actionDisabled: false
    })
  })

  it('keeps the check disabled when updates are off', () => {
    expect(describeUpdate({ phase: 'off' }, '0.1.14')).toMatchObject({
      label: 'v0.1.14 · 업데이트 꺼짐',
      actionDisabled: true
    })
  })
})
