# 인계: POE2 Kakao Launcher 기여 — 현재 상태

- 최종 갱신: 2026-12-21 (Claude, NVIDIA 교육장 PC). 이전판은 2026-12-18 Phase 0 시작 지점이었다.
- 저장소: `hangjoo99/poe2-kakao-launcher` (공개 fork). upstream: `drsasimi/poe2-kakao-launcher` (`ec7f39c` v0.1.14 이후 변경 없음, 2026-12-21 확인)

## 1. 현재 상태

| 항목 | 상태 |
|---|---|
| 분석·계획·외부 검토 | 완료 (`PHASE0_ANALYSIS.md`, `REVIEW_CODEX.md`, `REVIEW_ANTIGRAVITY.md`) |
| fork `main` | P0-2·3·4·5 반영: vitest, URL 파서 분리, 테스트 빌드 격리, CI(Proton 스모크 포함) |
| `main`의 Steam Deck 기능 | 설정 파일, 도구모음(뒤로·홈·새로고침·배율·설정), 로딩 실패 복구, 게임패드, 배율 90% 고정, 게임 실행 중 사이트 화면 비움, 업데이트 재시작 보류, SteamOS 읽기 전용 도우미 |
| CI | 최근 5회 성공 (2026-12-19) |
| 실기기 | 형주가 Steam Deck에서 직접 플레이: 패치노트 흰 화면 외에는 모두 정상 (2026-12-21 구두 보고, QA 표에는 아직 미기록) |
| 보안 수정(P0-6) | **미적용.** `main`에 그대로 있음. 원작자와 비공개 채널이 생긴 뒤에만 진행 |

## 2. `main`에 아직 안 들어간 브랜치 (모두 fork에만 있음)

| 브랜치 | 내용 | 비고 |
|---|---|---|
| `feat/deck-exit-button` | 도구모음 종료 버튼, Esc로 닫기 | `feat/deck-game-discovery`에 포함됨 |
| `feat/deck-game-discovery` | 파일 대화상자 대신 게임 후보 목록에서 고르기, 심볼릭 링크 Steam prefix 탐색 | 종료 버튼 포함 (커밋 5개) |
| `fix/deck-install-lifecycle` | 설치 파일을 다시 실행해도 재설치 대신 설치된 런처 실행, `--reinstall` | `README.md`가 discovery와 충돌 |
| `p2/electron-45` | Electron 31 → 45.8.2, electron-vite 6, builder 26 | `build/installer*.nsh`가 lifecycle과 충돌. 로그인·Proton 실기기 확인 전에는 병합 금지 |

2026-12-21 시험 병합(로컬, push 안 함): discovery → lifecycle → electron-45 순서로 합치면 충돌은 문서와 NSIS 스크립트뿐이다.
- 해결: 두 NSIS 변경은 공존한다. `installer.nsh`와 `installer-test.nsh`에 `customHeader`(PowerShell 탐지)와 `installer-launch.nsh` include를 둘 다 둔다.
- README는 두 안내를 사람이 손으로 정리해야 한다. lifecycle은 "바로가기 대상 수동 변경" 단계를 없애는 방향이다.
- 병합 후 typecheck, 62개 테스트, electron-vite build 통과. **NSIS 설치 파일 생성과 실기기는 검증하지 않았다.**

## 3. 남은 작업

1. 위 브랜치를 순서대로 PR/병합: exit+discovery → lifecycle(README 정리) → electron-45(실기기 확인 후).
2. 패치노트 흰 화면: **런처 코드 문제가 아닐 가능성이 높다.** 2026-12-21 형주의 Steam Deck 사진 기준으로, 문제의 화면은 이 런처가 아니라 게임 자체 업데이트(패처) 창이다(언어 선택, 패치 노트, 다운로드 진행률, 실행 버튼). 패치노트는 누를 수 없는 게임 안 문서이고, 원작자 원본에서도 똑같다. 흰 바탕에 글자가 흐려 보이는 증상은 Proton(Wine)의 내장 웹 렌더링 문제로 보이며 런처에서 고칠 대상이 아니다. 원인 확정은 Proton 버전 비교(GE-Proton 등)가 필요하다. 이전 판에서 이 증상을 런처 팝업과 연결해 가설을 세운 것은 틀렸다.
3. `docs/QA.md` 실기기 항목 기록. SD카드, 설치 중 취소·네트워크 실패, 절전 복귀, 실행 중 업데이트 방지, 시간·메모리 실측이 비어 있다.
4. 보안 수정(P0-6): 비공개 `sec/*` 로컬 브랜치에서만. push 금지. 실기기에서 로그인 팝업 주소를 먼저 확인한다.
5. 원작자 PR 계획: 작은 PR로 나눈다(CI와 테스트 → 도구모음 → 설치 수정 → 게임 선택 → Electron).
6. 원작자 연락: 아래 §4.

## 3-1. 방향 결정 (2026-12-21, 형주)

- 관련 프로젝트(`RELATED_PROJECTS.md`)를 조사했고, **기존 방식 유지**로 결정했다: 주소를 가로채 토큰을 받고 게임을 직접 실행하며, 사용자가 로그인한다. 로그인·지정 PC 자동화와 AGPL 코드 사용은 하지 않는다.
- `SECURITY.md` 초안: fork 브랜치 `docs/security-policy`(`main`에 합치지 않음, 원작자 PR 0번 후보).

## 4. 원작자 연락 상태 (세부는 비공개 자료에만 있음)

- 2026-12-18 형주가 첫 메일을 직접 보냄. 회신은 아직 없다. 비공개 제보 기능은 꺼져 있다.
- 형주 승인: 2026-12-21 낮 12시까지 회신이 없으면 세부 없는 기여 제안 Issue를 upstream에 올린다.
- 2026-12-21 12:07 Issue 게시: https://github.com/drsasimi/poe2-kakao-launcher/issues/8 (회신 없음, 비공개 제보 기능 꺼짐 확인 후 게시. 세부 없는 기여 제안과 연락 요청). 원작자 답을 기다린다.
- 세부 보고서는 비공개 채널이 생긴 뒤, 형주 승인을 받고 보낸다.
- 이 공개 저장소에는 보안 세부(위치, 조건, 재현)를 기록하지 않는다.

## 5. 이 PC에서 시작하는 법

```bash
git clone https://github.com/hangjoo99/poe2-kakao-launcher.git
cd poe2-kakao-launcher
git remote add upstream https://github.com/drsasimi/poe2-kakao-launcher.git
git fetch upstream    # ec7f39c 이후 변경이 있으면 먼저 보고
npx yarn@1.22.22 install --frozen-lockfile
npx yarn@1.22.22 typecheck && npx yarn@1.22.22 test && npx yarn@1.22.22 electron-vite build
```

## 6. 비공개 자료 (이 저장소에 없음)

- fork가 PUBLIC이라 보안 세부는 여기에 두지 않는다. 형주의 비공개 보관소에만 있다.
- `sec/*`는 보안 수정 전용 로컬 브랜치 이름 규칙이다. 지금 fork에는 `sec/*`가 없다.
- 보안 세부를 공개 커밋, Issue, PR, 커밋 메시지에 옮기지 않는다.

## 7. 역할

| 역할 | 담당 |
|---|---|
| 설계·조율 | Codex |
| 구현 | Claude |
| 독립 검수 | Antigravity (구현자와 분리) |
| 승인·실기기 QA | 형주 |

각 단계를 마칠 때마다 변경 요약, 테스트 결과, 미검증 사항, 실기기 테스트 방법, 롤백 방법을 보고한다. **형주의 Steam Deck QA 전에는 완료라고 말하지 않는다.**

## 8. 금지 사항

- 원본 저장소 직접 수정
- 승인 없는 push(이 fork의 작업 브랜치는 예외), PR, Issue, Release
- 인증 우회, 게임 자동화
- 기존 Steam 데이터나 compatdata 삭제
- 대규모 재작성
- AGPL 코드 복사
- 실제 계정 정보를 테스트나 로그에 쓰는 것
