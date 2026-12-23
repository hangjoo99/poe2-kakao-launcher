# 인계: POE2 Kakao Launcher 기여 — 현재 상태

- 최종 갱신: 2026-12-23 (Claude, NVIDIA 교육장 PC). 형주의 b3 실기기 확인 결과를 반영했다.
- 저장소: `hangjoo99/poe2-kakao-launcher` (공개 fork). upstream: `drsasimi/poe2-kakao-launcher` (v0.1.14 이후 변경 없음, 2026-12-23 확인)
- **작업 브랜치: `p2/electron-45-deck`.** `main`에 있는 이 문서는 이전판이다.

## 0. 스팀덱 Orca에서 이어서 시작

다음 작업은 **§1의 b3 피드백 수정**이다. 아래 준비 과정은 덱에서 아직 해 보지 않았다(NOT RUN).

```bash
git clone https://github.com/hangjoo99/poe2-kakao-launcher.git
cd poe2-kakao-launcher
git switch p2/electron-45-deck
git switch -c fix/deck-b3-feedback
npx yarn@1.22.22 install --frozen-lockfile
npx yarn@1.22.22 typecheck && npx yarn@1.22.22 lint:check && npx yarn@1.22.22 test
```

- Node는 CI와 같은 24를 쓴다. SteamOS는 시스템 영역이 읽기 전용이므로 Node는 홈 폴더에 설치한다.
- **설치 파일은 덱에서 만들지 않아도 된다.** 브랜치를 push하면 CI가 테스트 설치 파일을 만든다. 14일 동안 받을 수 있다.
  `gh run download <run-id> -R hangjoo99/poe2-kakao-launcher -n test-installer`
- `yarn dev`로 띄우는 리눅스판은 여백 같은 모양 확인용이다. 검은 화면과 키보드 문제는 Proton과 게임 모드에서만 나올 수 있으니, 설치 파일을 Steam에 등록해서 확인한다.
- 키보드 자동 열기는 데스크탑 모드(KDE)에서는 일부러 꺼져 있다(`src/main/keyboard.ts:20`). 게임 모드에서 확인한다.
- 경로와 Proton 상태는 읽기 전용 도구로 본다: `python3 tools/steamos/inspect_launcher.py`

**덱에서 지킬 것**

- 게임 설치 폴더(약 150GB)와 `compatdata`는 읽기만 한다. 게임 재설치를 요구하지 않는다.
- 카카오 로그인과 게임 시작은 형주가 직접 한다. 자동으로 조작하지 않는다.
- Proton 로그에는 계정 정보가 섞일 수 있다. 원문을 커밋, Issue, 채팅에 붙이지 않는다.
- 새 테스트 빌드는 Steam에 **새 항목**으로 추가한다. 버전 번호가 같아 덮어 설치하면 예전 것이 열린다.

## 1. b3 실기기 피드백 (2026-12-23, 형주)

빌드: `poe2-kakao-launcher-test-0.1.14-b3-e45-setup.exe` (`606ebf2`). SteamOS와 Proton 버전은 아직 기록되지 않았다.
"추정"은 코드만 읽고 세운 가설이며 덱에서 확인하지 않았다. 줄 번호는 `606ebf2` 기준이다.

| # | 증상 | 상태 | 단서 |
|---|---|---|---|
| F1 | 우측 상단 **설정**을 누르면 검은 화면이 나오고, 한 번 더 터치해야 내용이 보임 | 수정 필요 | 아래 A |
| F2 | 설정창에서 바로 종료할 수 없음 | 수정 필요 | 아래 B |
| F3 | **종료** 버튼도 F1과 똑같이 검은 화면이 먼저 나옴 | 수정 필요 | 아래 A |
| F4 | 로그인창·인증창에서 입력칸을 누르면 키보드가 바로 열림 | **PASS** | 회귀 금지 |
| F5 | 키보드가 올라와 있으면 다른 버튼이 안 눌림 | 수정 필요 | 아래 C |
| F6 | 패치 창이 아직 흰색 | 남음, 런처 밖 | 아래 D |
| F7 | 종료창에서 박스와 글자 간격이 좁아 겹쳐 보임 | 수정 필요, 원인 확인 | 아래 E |

권장 순서: **E → A → B → C → D.** E는 원인이 확실하고, A를 고치면 B가 함께 풀릴 수 있다.

### A. 설정·종료를 누르면 검은 화면 (F1, F3)

- 설정과 종료는 같은 길을 탄다. `publish()`(`src/main/app.ts:183`)가 사이트 화면을 `content.setVisible(false)`로 숨기고, 그 뒤에 있던 툴바 창이 설정이나 종료 화면을 그린다. 창 배경색이 `#0d0d10`이라 다시 그려지지 않으면 검은 화면으로 보인다.
- 추정: 사이트 화면을 숨긴 뒤 Proton에서 아래 창이 바로 다시 그려지지 않고, 터치 입력이 들어와야 그려진다. 코드에 다시 그리기를 요청하는 처리는 없다.
- 시도할 것(한 번에 하나씩, 효과를 따로 기록):
  1. 숨긴 직후 `mainWindow.webContents.invalidate()` 호출
  2. 숨기는 대신 사이트 화면 크기를 0으로 줄이기
  3. Chromium의 창 가림 계산 끄기(`CalculateNativeWinOcclusion`)
- 같은 길을 쓰는 화면이 더 있다: 게임 경로 선택, 오류, 게임 실행 중 안내. 함께 확인한다.
- 완료 기준: 설정과 종료를 **한 번** 누르면 내용이 바로 보인다. 닫으면 사이트가 바로 돌아온다. 각각 10회 반복해서 확인한다.

### B. 설정창에서 바로 종료 (F2)

- 코드로는 설정창이 열린 채 종료를 누르면 설정이 닫히고 종료 확인이 떠야 한다(`src/main/app.ts:297`). 자동 테스트도 이 동작을 확인한다(`src/main/__tests__/app.test.ts:585`).
- 추정: 상태는 바뀌었는데 A 때문에 화면이 그대로 보였을 수 있다. A를 고친 뒤 다시 확인한다.
- 그래도 불편하면 설정창 아래 "닫기" 옆에 "런처 종료" 버튼을 넣는다.
- 완료 기준: 설정창에서 종료를 한 번 누르면 종료 확인 화면이 나온다.

### C. 키보드가 올라와 있으면 다른 버튼이 안 눌림 (F5)

- 2026-12-21에도 같은 보고가 있었다. 아이디를 친 뒤 비밀번호 칸을 터치해도 넘어가지 않았다. 원인은 아직 모른다.
- 런처는 `steam://open/keyboard`를 인자 없이 연다(`src/main/keyboard.ts:3`). 닫는 처리는 없다.
- 먼저 가를 것: 키보드가 떠 있을 때 터치가 **페이지까지 오는지**. 안 오면 Steam 키보드가 입력을 잡고 있는 것이고, 오면 런처 쪽 문제다. 테스트 빌드에서 터치 발생 여부만 기록하고, 입력한 글자는 기록하지 않는다.
- 참고: SDL2는 덱에서 `steam://open/keyboard?XPosition=0&YPosition=0&Width=0&Height=0&Mode=1`로 열고 `steam://close/keyboard`로 닫는다(SDL2 `src/video/x11/SDL_x11keyboard.c`). `Mode=0`은 한 줄 입력, `Mode=1`은 여러 줄 입력이다. 이 런처에서는 시험하지 않았다.
- 시도할 것: 인자를 붙인 주소로 열기, `Mode=0`과 `Mode=1` 비교, 입력이 끝나면 `steam://close/keyboard`로 닫기.
- 주의: 다른 입력칸으로 포커스가 옮겨 가면 키보드 요청이 다시 나간다(1.5초 간격 제한). 닫기를 넣을 때 열고 닫기가 반복되지 않는지 본다.
- 완료 기준: 키보드가 뜬 채로 아이디 → 비밀번호 칸 이동과 로그인 버튼 누르기가 된다. 안 된다면 키보드를 내리는 확실한 방법이 화면에 보인다.

### D. 패치 창이 흰색 (F6)

- 이 런처가 아니라 게임 자체 패처 창이다. 창 전체가 아니라 패치노트 칸만 흰색이고, 원작자 원본에서도 똑같다(2026-12-21 사진과 보고).
- 추정: Proton(Wine)의 내장 웹 화면 문제. 런처 코드로 고칠 수 있는지는 확인되지 않았다.
- 할 일: Proton 버전(정식판, Experimental, GE-Proton)을 바꿔 가며 비교하고 `QA_LOG.md`에 기록한다. 나아지는 버전이 있으면 README에 안내한다.

### E. 종료창 간격 (F7)

- 원인: `.choices`에 위쪽 여백이 없어(`src/renderer/assets/main.css:131`) 설명 글 바로 아래에 버튼이 붙는다. 게다가 종료창이 열리면 "취소" 버튼에 포커스가 가는데, 포커스 테두리(두께 3px + 간격 2px, `main.css:82`)가 표시되면 글자 쪽으로 5px 더 튀어나온다.
- 수정: 설명 글과 버튼 사이에 16~20px 여백을 준다. 같은 구조인 `#error`, `#resting`, `#quit-blocked`에도 적용한다.
- 함께 고칠 것: 설정창 표의 "툴바의 ✕ 종료" 문구(`src/renderer/index.html:185`)는 지금 전원 모양 아이콘과 맞지 않는다.
- 완료 기준: 덱 화면(1280×800)에서 포커스 테두리가 글자와 겹치지 않는다. 전후 스크린샷을 남긴다.

## 1-1. 이전에 불편하다고 한 것과 현재 상태

| 불편 사항 | 상태 (b3 기준) |
|---|---|
| 로그인·인증번호 입력칸을 눌러도 키보드가 안 뜸 | **해결 확인** (F4) |
| 설정을 눌러도 화면이 안 나옴 | 일부 개선. 한 번 더 터치해야 보임 (F1) |
| 키보드가 떠 있을 때 다른 칸 터치가 안 됨 | 남음 (F5) |
| 패치노트가 흰 화면으로 나오고 눌러도 반응 없음 | 남음, 게임 패처 문제로 추정 (F6) |
| "게임 시작"으로 들어간 로그인 창이 검은 배경이고 상단 메뉴가 사라짐 | 배경은 수정이 들어감(`090361b`). 배경과 상단 메뉴 모두 **b3 결과를 아직 못 들음** |
| 로그인 창에서 저장된 계정 이름과 아이디가 안 보임 | 수정이 들어감(밝은 테마 고정). **b3 결과를 아직 못 들음** |
| 켤 때마다 Proton 설치 창이 나옴 | **b3 결과를 아직 못 들음** |
| 게임 경로 선택 화면의 설명이 보기 어려움 | 박스로 묶음. 덱 미확인(게임이 이미 설치돼 있으면 이 화면이 안 나올 수 있음) |
| 새 버전 알림, 런처 안에서 업데이트, 상단 메뉴 아이콘화 | 구현함. 테스트 빌드에서 "꺼짐"으로 나오는 것은 정상. 덱에서 실제 업데이트는 NOT RUN |
| SD카드 설치와 새 설치를 시험하기 어려움 (게임 약 150GB) | 제약 사항. 새 설치는 CI의 가상 Proton으로만 확인 |

형주에게 다시 물어볼 것: 위의 "b3 결과를 아직 못 들음" 3건, b3에서 게임이 실제로 시작되는지, SteamOS와 Proton 버전.

## 1-2. 다음 설치 파일 이름

형주 요청: 짧고 깔끔하게. 형식은 `POE2-Launcher.v<원작자 버전>.<테스트 빌드 번호>.exe`이고, b3 다음 빌드는 **`POE2-Launcher.v0.1.14.4.exe`** 이다. 이름을 바꿀 때 아래를 함께 고친다.

- `electron-builder.test.yml:13`의 `artifactName` (원작자용 `electron-builder.yml`은 바꾸지 않는다)
- `.github/workflows/ci.yml`의 파일 찾기 패턴 57, 123, 132행
- `tools/steamos/inspect_launcher.py:22`의 설치 파일 이름 패턴과 그 테스트. 안 고치면 새 이름의 설치 파일을 찾지 못한다.

## 2. 전체 상태

| 항목 | 상태 |
|---|---|
| Electron 45 (`p2/electron-45-deck`, `606ebf2`) | 테스트 113개, 타입 검사, 빌드, CI 통과. 덱에서 b3 확인 중 |
| fork `main` | Electron 31. 아래 병합된 기능 포함 |
| 첫 원작자 PR | 아직 없음. 순서는 `PR_PLAN.md`, 형주 승인 후에만 |
| 보안 수정 | 원작자와 비공개로 따로 진행한다. **이 저장소와 덱 세션에서는 다루지 않는다** |

fork `main`에 병합함(자동 테스트 71개, 타입 검사, 빌드, 파이썬 테스트 통과. **덱 실기기·설치 파일 생성은 미검증**):

| 브랜치 | 내용 |
|---|---|
| `feat/deck-game-discovery` (종료 버튼 포함) | 도구모음 종료 버튼, Esc, 게임 후보 목록에서 고르기, 심볼릭 링크 prefix 탐색 |
| `test/sd-paths` | SD카드(외부 라이브러리) 경로 가상 테스트와 타입 오류 수정 |
| `fix/deck-install-lifecycle` | 설치 파일 재실행 시 설치된 런처 실행, `--reinstall` (README는 이 브랜치 문구를 채택) |
| `fix/launch-url-tolerance` | 실행 주소 스킴 대소문자 무시, 뒤에 붙는 필드 무시 |
| `feat/steamos-prereq-check` | SteamOS 도우미에 Steam Linux Runtime 확인과 사전 점검 안내 |
| `docs/security-policy`, `docs/handoff-refresh` | `SECURITY.md`, 분석·QA 기록 문서 |

**아직 `main`에 없음:** `p2/electron-45`, `p2/electron-45-deck`, `feat/update-status`, `fix/picker-hint-box`, `fix/force-light-theme`, `fix/popup-deck`. 모두 `p2/electron-45-deck`에 들어 있다. 덱에서 로그인과 게임 시작을 확인하기 전에는 `main`에 병합하지 않는다.

롤백: 병합 직전 `main`은 커밋 `e2ceec1`이다. 문제가 생기면 그 커밋으로 되돌리는 새 커밋(`git revert -m 1` 병합 커밋 단위)을 만든다. 강제 push는 하지 않는다.

## 3. 남은 작업

1. **b3 피드백 수정(§1)** → 테스트 빌드 `POE2-Launcher.v0.1.14.4.exe` → 형주 덱 확인 → `QA_LOG.md` 기록
2. **Electron 45를 `main`에 병합**: 덱에서 로그인, 게임 시작, 패처를 확인한 뒤
3. **남은 덱 QA**: `docs/QA.md` 2차 목록. 절전 복귀, 설치 중 취소, 실행 중 업데이트 방지 등
4. **원작자 PR**: `PR_PLAN.md` 순서대로 작게 나눠서. 첫 PR은 CI·테스트 기반

## 3-1. 방향 결정 (2026-12-21, 형주)

- 관련 프로젝트(`RELATED_PROJECTS.md`)를 조사했고, **기존 방식 유지**로 결정했다: 주소를 가로채 토큰을 받고 게임을 직접 실행하며, 사용자가 로그인한다. 로그인·지정 PC 자동화와 AGPL 코드 사용은 하지 않는다.
- `SECURITY.md` 초안은 fork `main`에 있다. 원작자에게는 PR 0번 후보로, 형주 승인 후 제안한다.

## 4. 원작자 연락 상태

- 2026-12-21 원작자가 [Issue #8](https://github.com/drsasimi/poe2-kakao-launcher/issues/8)에서 기여를 환영한다고 답했다. 형주는 개발과 덱 검증을 마친 뒤 기능별로 PR을 나눠 올리겠다고 답했다.
- 이 공개 저장소에는 보안 세부(위치, 조건, 재현)를 기록하지 않는다.

## 5. 다른 PC에서 시작하는 법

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
