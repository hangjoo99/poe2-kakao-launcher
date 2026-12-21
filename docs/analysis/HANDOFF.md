# 인계: POE2 Kakao Launcher 기여 — 현재 상태

- 최종 갱신: 2026-12-21 (Claude, NVIDIA 교육장 PC). 이전판은 2026-12-18 Phase 0 시작 지점이었다.
- 저장소: `hangjoo99/poe2-kakao-launcher` (공개 fork). upstream: `drsasimi/poe2-kakao-launcher` (`ec7f39c` v0.1.14 이후 변경 없음, 2026-12-21 확인)

## 1. 현재 상태

| 항목 | 상태 |
|---|---|
| 분석·계획·외부 검토 | 완료 (`PHASE0_ANALYSIS.md`, `REVIEW_CODEX.md`, `REVIEW_ANTIGRAVITY.md`) |
| fork `main` | P0-2·3·4·5 반영: vitest, URL 파서 분리, 테스트 빌드 격리, CI(Proton 스모크 포함) |
| `main`의 Steam Deck 기능 | 설정 파일, 도구모음(뒤로·홈·새로고침·배율·설정·종료), 로딩 실패 복구, 게임패드, 배율 90% 고정, 게임 실행 중 사이트 화면 비움, 업데이트 재시작 보류, 게임 후보 목록, 설치 파일 재실행 시 런처 열기, 실행 주소 처리 개선, SteamOS 읽기 전용 도우미(사전 점검 포함) |
| CI | 최근 5회 성공 (2026-12-19) |
| 실기기 | 형주가 Steam Deck에서 직접 플레이: 패치노트 흰 화면 외에는 모두 정상 (2026-12-21 구두 보고, QA 표에는 아직 미기록) |
| 보안 수정(P0-6) | **미적용.** `main`에 그대로 있음. 원작자와 비공개 채널이 생긴 뒤에만 진행 |

## 2. 브랜치 상태 (2026-12-21 병합 후)

fork `main`에 병합함(자동 테스트 71개, 타입 검사, 빌드, 파이썬 테스트 통과. **덱 실기기·설치 파일 생성은 미검증**):

| 브랜치 | 내용 |
|---|---|
| `feat/deck-game-discovery` (종료 버튼 포함) | 도구모음 종료 버튼, Esc, 게임 후보 목록에서 고르기, 심볼릭 링크 prefix 탐색 |
| `test/sd-paths` | SD카드(외부 라이브러리) 경로 가상 테스트와 타입 오류 수정 |
| `fix/deck-install-lifecycle` | 설치 파일 재실행 시 설치된 런처 실행, `--reinstall` (README는 이 브랜치 문구를 채택) |
| `fix/launch-url-tolerance` | 실행 주소 스킴 대소문자 무시, 뒤에 붙는 필드 무시 |
| `feat/steamos-prereq-check` | SteamOS 도우미에 Steam Linux Runtime 확인과 사전 점검 안내 |
| `docs/security-policy`, `docs/handoff-refresh` | `SECURITY.md`, 분석·QA 기록 문서 |

**아직 `main`에 없음:**

| 브랜치 | 이유 |
|---|---|
| `p2/electron-45` (Electron 31 → 45.8.2) | 로그인·Proton 실기기 확인 전에는 병합하지 않는다. `integration/deck-prep`에 위 브랜치와 합친 시험본이 있고 자동 검증은 통과했다. NSIS 스크립트 충돌은 두 변경을 모두 남기면 해결된다 |
| 그 외 `integration/deck-prep`, `p0/*`, `p1/*` | 임시·작업용. `p0/*`, `p1/*`은 이미 `main`에 포함됨 |

롤백: 병합 직전 `main`은 커밋 `e2ceec1`이다. 문제가 생기면 그 커밋으로 되돌리는 새 커밋(`git revert -m 1` 병합 커밋 단위)을 만든다. 강제 push는 하지 않는다.

## 3. 남은 작업

1. **보안 수정(P0-6):** 원작자가 비공개 채널을 준 뒤에, 비공개 `sec/*` 로컬 브랜치에서만. push 금지. 실기기에서 로그인 팝업 주소를 먼저 확인한다.
2. **Electron 45:** 덱에서 로그인·게임 시작·패처 확인 후 `main`에 병합한다.
3. **덱 실기기 QA:** `docs/QA.md`, `docs/analysis/QA_LOG.md`. SD카드, 설치 중 취소·네트워크 실패, 절전 복귀, 실행 중 업데이트 방지, 시간·메모리 실측, 병합된 새 기능(후보 목록, 종료 버튼, 재실행)을 확인한다.
4. **패치노트 흰 화면:** 런처 코드 문제가 아닐 가능성이 높다. 2026-12-21 형주의 사진 기준으로, 문제의 화면은 이 런처가 아니라 게임 자체 업데이트(패처) 창이다. 원작자 원본에서도 똑같다. Proton(Wine)의 내장 웹 렌더링 문제로 보이며, 원인 확정은 Proton 버전 비교(GE-Proton 등)가 필요하다.
5. **원작자 PR:** `docs/analysis/PR_PLAN.md` 순서대로 작게 나눠 보낸다. 형주 승인과 원작자 반응 후에만.
6. **원작자 연락:** 아래 §4.

## 3-1. 방향 결정 (2026-12-21, 형주)

- 관련 프로젝트(`RELATED_PROJECTS.md`)를 조사했고, **기존 방식 유지**로 결정했다: 주소를 가로채 토큰을 받고 게임을 직접 실행하며, 사용자가 로그인한다. 로그인·지정 PC 자동화와 AGPL 코드 사용은 하지 않는다.
- `SECURITY.md` 초안은 fork `main`에 있다. 원작자에게는 PR 0번 후보로, 형주 승인 후 제안한다.

## 4. 원작자 연락 상태 (세부는 비공개 자료에만 있음)

- 2026-12-18 형주가 첫 메일을 직접 보냄. 회신은 아직 없다. 비공개 제보 기능은 꺼져 있다.
- 형주 승인: 2026-12-21 낮 12시까지 회신이 없으면 세부 없는 기여 제안 Issue를 upstream에 올린다.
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
