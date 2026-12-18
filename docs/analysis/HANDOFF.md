# 인계: POE2 Kakao Launcher 기여 — Phase 0 시작 지점

- 작성: 2026-12-18, Claude (NVIDIA 교육장 PC)
- 다음 작업 환경: 믹스독
- 브랜치: `hangjoo99/poe2-kakao-launcher` → `docs/phase0-analysis`

## 1. 현재 상태

| 항목 | 상태 |
|---|---|
| 분석·계획 | 완료: `docs/analysis/PHASE0_ANALYSIS.md` |
| Codex 설계 검토 | 완료: `docs/analysis/REVIEW_CODEX.md` |
| Antigravity 독립 검수 | 완료, PASS-WITH-CHANGES: `docs/analysis/REVIEW_ANTIGRAVITY.md`. 필수 수정 4건은 계획서에 반영함 |
| 코드 변경 | **없음** |
| upstream 변경 | 없음. 2026-12-18 기준 `ec7f39c` 그대로 |

## 2. 형주 승인 (2026-12-18)

PHASE0_ANALYSIS.md §11 기준:

1. Phase 0 범위 P0-1~P0-8: **승인**
2. 테스트 도구 vitest: **승인**
3. 비공개 협의 방식(GitHub 비공개 제보 우선, 불가 시 세부 없는 연락 요청): **승인**
4. 원작자 연락: 2026-12-18 형주가 1단계 메일(세부 없음, 비공개 채널 요청)을 **직접 발송함**.
   - 회신을 기다린다.
   - 3~5일 안에 답이 없으면 세부 없는 Issue를 올릴지 형주가 결정한다.
   - 세부 보고서는 비공개 채널이 생긴 뒤, 형주 승인을 받고 보낸다.

## 2-1. 보안 협의 진행 상황 (세부 내용은 비공개 자료에만 있음)

- 외부 보안 분석(GP)을 교차 검증했다. 항목마다 확인됨·가능성·오탐으로 분류했다.
- Antigravity가 2차 독립 검수를 마쳤다. 검수에서 사실 오류 1건을 찾아 철회했다.
- 원작자에게 보낼 비공개 보고서 초안이 준비되어 있다.
  - 원작자가 비공개 채널을 알려 준 뒤, 형주 승인을 받고 전달한다.
- 이 공개 저장소에는 보안 세부(위치, 조건, 재현)를 기록하지 않는다.

## 3. 믹스독에서 시작하는 법

```bash
git clone https://github.com/hangjoo99/poe2-kakao-launcher.git
cd poe2-kakao-launcher
git switch docs/phase0-analysis
git remote add upstream https://github.com/drsasimi/poe2-kakao-launcher.git
git fetch upstream    # ec7f39c 이후 upstream 변경이 있으면 먼저 보고
npx yarn@1.22.22 install --frozen-lockfile
npx yarn@1.22.22 typecheck
npx yarn@1.22.22 electron-vite build
```

- 구현 브랜치는 `docs/phase0-analysis`에서 기능별로 새로 만든다. 예: `p0/test-isolation`, `p0/test-infra`, `p0/ci`
- 보안 수정은 `sec/*` 로컬 브랜치에서만 한다. **push 금지.**
- 로컬 기준선: Node 26 + yarn 1.22.22로 install, typecheck, build는 PASS. eslint는 설정 파일 문제로 실행되지 않음(P0-5에서 수정)

## 4. 다음 작업 순서 (Codex·Antigravity 반영)

1. **P0-4 테스트 빌드 격리** (가장 먼저)
   - 채널은 빌드 시점 상수로 주입한다(`electron.vite.config.ts`의 define). 런타임 환경변수만으로 판단하지 않는다.
   - test 채널에서는 updater를 끈다.
   - 테스트용 appId, productName, userData를 따로 둔다.
   - `build/installer.nsh`의 고정 경로 `C:\POE2Launcher`와 겹치지 않게 테스트용 NSIS include 또는 unpacked 타깃을 쓴다.
   - 기본(prod) 빌드는 바이트 수준까지는 아니어도 동작이 같아야 한다. appId, AppUserModelId, publish 설정을 바꾸지 않는다.
2. **P0-2 vitest 도입, P0-3 실행 URL 파서 분리**
   - 인자 순서 `['--kakao', token, userCode]`와 글로벌 실행(인자 없음)이 그대로인지 테스트한다.
   - 디코딩한 뒤에 분리하는 순서를 지키고, `%7C`가 들어간 케이스도 테스트한다.
   - 테스트에는 가짜 값만 쓴다.
3. **P0-5 CI**
   - `.eslintrc.js`를 `.eslintrc.cjs`로 바꾸고, 자동 수정 없이 검사만 하는 lint 스크립트를 추가한다.
   - frozen-lockfile, typecheck, test, 배포 없는 Windows x64 build를 실행한다.
   - `release.yml`은 건드리지 않는다.
4. **P0-6 보안 수정** (비공개 로컬 브랜치, 범위는 비공개 메모 기준)
   - 실기기 로그인 리다이렉트 경로를 먼저 확인한다.
   - 검수는 Antigravity가 한다.
5. **P0-8 Electron 45.x 업그레이드 단계표**
   - 조사 결과는 REVIEW_CODEX.md에 있다. 실제 업그레이드는 별도 PR로 한다.
6. **P0-7 원작자 연락**: 형주 승인 후에만 진행한다.

각 단계를 마칠 때마다 다음을 보고한다: 변경 요약, 테스트 결과, 미검증 사항, 실기기 테스트 방법, 롤백 방법. **형주의 Steam Deck QA 전에는 완료라고 말하지 않는다.**

## 5. 비공개 자료 위치 (GitHub 공개 저장소에 없음)

- fork가 PUBLIC이라 보안 세부 내용은 이 저장소에 없다.
- 비공개 보안 메모(S1–S11), Antigravity 추가 검수(M1–M5), 원작자 연락 초안은 **private vault(Obsidian-brainchain)의 프로젝트 노트 "POE2 Kakao Launcher 기여 — 비공개 보안 메모"**에 있다.
- 이 내용을 공개 커밋, Issue, PR, 커밋 메시지에 옮기지 않는다.

## 6. 역할

| 역할 | 담당 |
|---|---|
| 설계·조율 | Codex |
| 구현 | Claude |
| 독립 검수 | Antigravity (구현자와 분리) |
| 승인·실기기 QA | 형주 |

Orca를 쓰면 `orchestration worker-start --agent codex|antigravity`로 워커를 띄운다.

## 7. 금지 사항

- 원본 저장소 직접 수정
- 승인 없는 push(이 fork의 작업 브랜치는 예외), PR, Issue, Release
- 인증 우회, 게임 자동화
- 기존 Steam 데이터나 compatdata 삭제
- 대규모 재작성
- AGPL 코드 복사
- 실제 계정 정보를 테스트나 로그에 쓰는 것
