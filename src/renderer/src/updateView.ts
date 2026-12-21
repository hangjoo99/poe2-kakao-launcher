import type { LauncherState } from '../../preload/index.d'

export type UpdateTone = 'quiet' | 'active' | 'ready' | 'warn'

export interface UpdateView {
  label: string
  tone: UpdateTone
  // 내려받는 중일 때만 0~100, 아니면 null
  progress: number | null
  action: 'checkUpdate' | 'installUpdate'
  actionLabel: string
  // 적용 버튼만 글자를 함께 보여 준다. 나머지는 아이콘만 쓴다.
  actionText: string | null
  actionDisabled: boolean
}

const plain = (version: string | undefined): string => (version ?? '').replace(/^v/i, '')

export function describeUpdate(update: LauncherState['update'], appVersion: string): UpdateView {
  const current = `v${plain(appVersion)}`
  const next = update.version ? `v${plain(update.version)}` : '새 버전'
  const base = {
    progress: null,
    action: 'checkUpdate' as const,
    actionLabel: '업데이트 확인',
    actionText: null,
    actionDisabled: false
  }

  switch (update.phase) {
    case 'off':
      return { ...base, label: `${current} · 업데이트 꺼짐`, tone: 'quiet', actionDisabled: true }
    case 'idle':
      return { ...base, label: `${current} · 업데이트 확인 전`, tone: 'quiet' }
    case 'checking':
      return { ...base, label: `${current} · 확인하는 중…`, tone: 'quiet', actionDisabled: true }
    case 'latest':
      return { ...base, label: `${current} · 최신 버전이에요`, tone: 'quiet' }
    case 'available':
      return {
        ...base,
        label: `새 버전 ${next} · 내려받는 중…`,
        tone: 'active',
        actionDisabled: true
      }
    case 'downloading': {
      const percent = Math.min(100, Math.max(0, update.percent ?? 0))
      return {
        ...base,
        label: `새 버전 ${next} · ${percent}% 내려받는 중`,
        tone: 'active',
        progress: percent,
        actionDisabled: true
      }
    }
    case 'ready':
      return {
        ...base,
        label: `새 버전 ${next} 준비됐어요`,
        tone: 'ready',
        action: 'installUpdate',
        actionLabel: '업데이트 적용',
        actionText: '적용'
      }
    case 'error':
      return {
        ...base,
        label: '업데이트 확인에 실패했어요',
        tone: 'warn',
        actionLabel: '다시 확인'
      }
  }
}
