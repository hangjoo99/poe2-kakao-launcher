# Phase 0 분석 및 개발 계획 (승인 대기)

- 작성: 2026-12-18, Claude(구현 담당) 초안 → Codex(설계·조율) 검토 → Antigravity(독립 검수) 검토
- 기준: fork `hangjoo99/poe2-kakao-launcher` HEAD `f28a3de` = upstream `ec7f39c`(v0.1.14) + 문서 커밋 2개
- 상태: **분석·계획 문서만. 코드 변경 없음.** 형주 승인 후 Phase 0 구현 시작.
- 보안 검토의 세부 내용(위치·재현·영향)은 이 공개 문서에 적지 않는다. 원작자와 비공개로 협의한다.

## 1. 저장소 현황

| 항목 | 내용 |
|---|---|
| upstream 변경 | 문서 기준 `ec7f39c` 이후 upstream 신규 커밋 없음(2026-12-18 fetch). 계획 갱신 불필요 |
| 라이선스 | MIT, Copyright (c) 2024 Lee Sang Hyeon. 모든 변경에서 LICENSE·저작권 표기 유지 |
| 기여 정책 | CONTRIBUTING 없음. README: "PR 환영, 리뷰가 늦을 수 있음" → 작고 독립적인 PR 단위 필요 |
| 스택 | Electron 31, electron-vite 2, TypeScript 5, electron-builder 24, electron-updater 6, electron-dl 4, electron-log 5 |
| 빌드/릴리스 | `release.yml`: `v*.*.*` 태그 push 시 windows-latest에서 `build:win` → GitHub Release(publish: drsasimi) |
| 테스트 | 테스트 프레임워크·테스트 코드 없음. CI는 릴리스 빌드뿐(typecheck/lint/test 게이트 없음) |
| 규모 | 실제 로직은 `src/main/index.ts`(약 120줄)와 `src/main/poe2launch.ts`(약 380줄, 절반은 주석 처리된 폰트 기능) |

## 2. 아키텍처

```
Steam(Proton) ─ poe2-kakao-launcher.exe (Windows Electron 앱)
  └ main process (src/main/index.ts)
      ├ BrowserWindow 1280x800, zoomFactor 0.9
      │   └ loadURL https://pathofexile2.kakaogames.com/main   ← 실제 UI는 원격 공식 사이트
      ├ setWindowOpenHandler: kakaogames 도메인 팝업만 허용(로그인 등)
      ├ will-navigate: kakaogamesstarter:// 가로채기 → poe2Launch()
      └ autoUpdater: 시작 시 확인, 다운로드 완료 즉시 재시작 설치
  └ src/main/poe2launch.ts
      ├ URL 파싱: gameCode|gameStatus|execute|token|userCode
      ├ 설치 경로 탐색: 캐시(userData/poe2-install-path.json) → 알려진 경로 → 드라이브 1단계 스캔(동기 I/O)
      ├ 미발견: 실행 파일 선택 / 설치 프로그램 다운로드·실행 / 취소
      └ 클라이언트 선택 다이얼로그 → spawn(PathOfExile_x64_KG.exe, ['--kakao', token, userCode]) 또는 인자 없이(글로벌)
  └ src/preload/index.ts (renderer 템플릿은 미사용)
```

보존 대상(변경 금지): 카카오 인증 흐름(공식 사이트 로그인 → `kakaogamesstarter://` → `--kakao token userCode` 인자 전달), 글로벌 실행 경로(인자 없음), `/main` 시작 주소, 기존 사용자의 설치 경로 캐시 파일 형식.

## 3. PRD·SPEC 타당성 검증

| ID | 판단 | 근거 / 보정 |
|---|---|---|
| SEC-01 | 타당, P0 유지 | 인증 정보 보호 관련 개선 사항 확인(세부 비공개). 수정 범위 작음 |
| SEC-02 | 타당, P0 유지 | 원격 콘텐츠와 Electron 권한 경계 개선 필요(세부 비공개). **로그인 팝업 회귀 위험이 가장 큰 항목** → 실기기 로그인 확인 전 병합 금지 |
| SEC-03 | 타당, P0 유지. 분할 권장 | (a) 테스트 빌드 격리·업데이트 차단은 즉시 가능 (b) Electron 메이저 업그레이드는 31→지원 버전까지 단계가 커서 별도 PR로 분리. Node 26 로컬 vs CI Node 18 차이도 정리 |
| SET-01 | 타당하나 **가장 불확실** | 앱 자체가 Proton 안 Windows 프로그램이라 호스트(SteamOS) 작업 불가 → 별도 Linux 스크립트 필요. `shortcuts.vdf`(바이너리 VDF)·compatdata 매핑은 Steam 비공식 형식. 먼저 읽기 전용 dry-run 조사(SPEC과 일치) |
| UX-01 | 타당, 작음 | 현재 매 실행마다 선택창. 기본 카카오 실행 + 고급 설정에서 글로벌 선택. 실행 인자는 그대로 |
| UX-02 | 타당, 설계 필요 | 원격 사이트를 직접 로드해 로컬 탐색 UI가 없음. SPEC의 WebContentsView 분리는 Electron 30+ 지원이므로 가능하나 레이아웃·zoom·팝업 상호작용 검증 필요. 단계적으로: 1차 단축키/메뉴(Back/Home/Reload), 2차 로컬 탐색바 |
| UX-03 | 타당 | zoomFactor 0.9 고정. 설정 저장·초기화 추가. 1280px 이하 모바일 레이아웃 전환 조건 확인 필요 |
| UX-04 | 부분 타당 | 원격 페이지 전체 게임패드 지원은 범위 큼. 1차는 Steam Input 매핑 가이드 + 로컬 탐색 UI 포커스만 |
| ST-01 | 타당 | `did-fail-load` 처리 없음. 재시도·홈 제공. 패치노트 흰 화면 원인은 별도 재현(SPEC과 일치) |
| ST-02 | 타당 | spawn error/exit 미처리, 중복 실행 잠금 없음, 다운로드 취소 시 오류 다이얼로그로 표시됨 |
| ST-03 | 대부분 구현됨 | 캐시 저장(수동 선택 시만)·무효 시 재탐색은 이미 존재. 남은 것: 자동 탐색 성공 시 캐시 저장, 비동기화, Z:(리눅스 루트) 정책 |
| ST-04 | 타당 | 다운로드 즉시 강제 재시작. P0의 테스트 빌드 격리와 연결 |

## 4. 요구사항 대비 코드 차이 (gap)

| 요구사항 | 현재 코드 | 필요한 변경 | 대상 파일 |
|---|---|---|---|
| SEC-01 | 비공개 | 비공개 협의 범위에 따른 수정 + 테스트 | `src/main/poe2launch.ts`, 신규 `src/main/redact.ts` |
| SEC-02 | 비공개 | 외부 콘텐츠 격리 개선(세부 비공개) | `src/main/index.ts`, `src/preload/*` |
| SEC-03a | 테스트 빌드도 upstream 릴리스를 자동 설치 | 빌드 채널 플래그로 updater 비활성, 테스트용 appId/productName/userData | `src/main/index.ts`, 신규 `electron-builder.test.yml` 또는 env |
| SEC-03b | Electron 31, CI 게이트 없음 | 단계 업그레이드, CI(typecheck/lint --no-fix/test/build) | `package.json`, `yarn.lock`, `.github/workflows/ci.yml`(신규) |
| UX-01 | 매번 선택 다이얼로그 | settings(schemaVersion 1, preferredClient) + 고급 메뉴 | `poe2launch.ts`, 신규 `src/main/settings.ts` |
| UX-02/03 | 없음 / 0.9 고정 | 탐색 단축키·메뉴, zoom 설정 | `index.ts`, `settings.ts` |
| ST-01 | 없음 | did-fail-load(메인 프레임, ERR_ABORTED 제외) → 오류 화면/재시도 | `index.ts`, 신규 로컬 오류 페이지 |
| ST-02 | 없음 | 실행 상태 머신, 잠금, error 이벤트 | `poe2launch.ts` |
| ST-04 | 즉시 quitAndInstall | 사용자 승인 후 적용, 게임 실행 중 금지 | `index.ts` |

## 5. 단계별 구현 계획

| 단계 | 내용 | PR 단위(SPEC §7) | 선행 조건 |
|---|---|---|---|
| **Phase 0** | 테스트 기반 + 테스트 빌드 격리 + 보안 P0(비공개 브랜치) | PR-C, PR-A/B | 형주 승인 |
| Phase 1a | SteamOS 설치 도우미 **조사·dry-run 스크립트**(읽기 전용) | PR-D 준비 | Phase 0 CI |
| Phase 1b | UX-01 기본 실행, UX-03 배율, ST-01 오류 복구 | PR-E, PR-F 일부, PR-G 일부 | Phase 0 |
| Phase 1c | UX-02 탐색 UI, UX-04 게임패드 1차 | PR-E/F | 1b 실기기 확인 |
| Phase 2 | ST-02/03/04 안정성 | PR-G | 1b |
| Phase 3 | 실기기 QA(QA.md) → 기능별 upstream PR 제안 | - | 형주 실기기 PASS |

## 6. Phase 0 작업 목록 (승인 요청 대상)

| # | 작업 | 산출물 | 완료 기준 | 담당 |
|---|---|---|---|---|
| P0-1 | baseline 기록: 설치/typecheck/build/lint 현재 결과 | 이 문서 §8 | 결과 기록(실패도 기록) | Claude |
| P0-2 | 테스트 프레임워크 도입(vitest), Electron 모듈 mock | `vitest.config.ts`, `src/main/__tests__/` | `yarn test` 통과, 기존 빌드 영향 없음 | Claude |
| P0-3 | 실행 URL 파서 분리 + 단위 테스트(동작 동일) | `src/main/launchUrl.ts` | 기존 파싱 결과와 동일, 인자 순서 불변, **디코딩 후 분리 순서 유지(`%7C` 포함 케이스)** 테스트 | Claude |
| P0-4 | 테스트 빌드 격리: 채널을 **빌드 시점 상수**로 주입(`electron.vite.config.ts` define, 런타임 환경변수 단독 의존 금지)해 test 채널은 updater 끔. 별도 appId/productName/userData. `build/installer.nsh`의 고정 설치 경로(`C:\POE2Launcher`)와 겹치지 않도록 테스트용 NSIS include(다른 경로) 또는 unpacked/portable 타깃 사용, Steam에서는 별도 비-Steam 게임(별도 compatdata)으로만 설치 | fork 전용 테스트 설정 + `index.ts` 분기 | 패키지된 테스트 exe가 업데이트 요청을 하지 않음, 설치·제거 시 기존 `C:\POE2Launcher`와 설정 보존, 기본(prod) 빌드는 appId·AppUserModelId 포함 동작 동일 | Claude |
| P0-5 | CI 워크플로(PR/브랜치 push): frozen-lockfile, typecheck, lint(자동수정 없이), test, 배포 없는 Windows x64 build. `.eslintrc.js`→`.eslintrc.cjs` 전환 후 드러나는 기존 lint 오류는 동작 변경 없는 최소 수정만, 그 외는 근거를 적은 규칙 예외로 처리. `index.ts` 최상위 부작용(updater 등록 등)은 초기화 함수로 분리해 테스트 | `.github/workflows/ci.yml` | fork에서 green, 배포 자격 증명 없이 실행. 릴리스 워크플로는 건드리지 않음 | Claude |
| P0-6 | 보안 P0 수정 — **비공개 브랜치(로컬)**, 원작자 협의 전 push 금지. 범위: 비공개 메모 S1–S5(+S7은 P0-4로). S6·S8–S11은 후속 단계 이관. 로그인 리다이렉트 경유 도메인을 실제 흐름으로 확정한 뒤 허용 목록 적용(외부 브라우저 위임으로 세션이 끊기지 않게), 실행 파라미터 검증은 필수 필드·제어문자 배제 수준으로 최소화 | 로컬 브랜치만 | 단위 테스트 + 실기기 로그인·카카오·글로벌 실행 회귀 PASS | Claude 구현 / Antigravity 검수 |
| P0-7 | 원작자 비공개 연락 경로 확인 및 초안 작성(발송은 형주 승인 후) | 비공개 초안 | 형주 검토 | Codex |
| P0-8 | Electron 업그레이드 경로 조사(지원 버전, 브레이킹 체인지) | 조사 메모 | 업그레이드 단계표 | Codex |

Codex 검토 반영(상세: `REVIEW_CODEX.md`): P0-4 테스트 빌드 격리를 실기기 테스트보다 먼저 한다. P0-8의 목표는 Electron 45.x(2026-12 기준 지원 라인 43/44/45, 31은 EOL)이며, 실제 전환은 승인 후 별도 PR로 하고 결합 빌드에서 로그인을 다시 검증한다. SET-01의 첫 결과물은 읽기 전용 dry-run과 Steam UI를 쓰는 반자동 설치 안내다.

Antigravity 검수 반영(상세: `REVIEW_ANTIGRAVITY.md`, 판정 PASS-WITH-CHANGES): 위 P0-3/4/5/6 행에 필수 수정 4건을 반영했다.

**upstream 경계 규칙**: fork 전용 파일(테스트 채널 빌드 설정, 테스트용 NSIS include)은 upstream PR에 넣지 않는다. upstream PR에는 범용 개선(파서·테스트·CI 게이트·보안 수정)만 넣고, `electron-builder.yml`의 appId·publish, `release.yml`, `setAppUserModelId`는 바꾸지 않는다.

**공개 노출 가드**: push 전 `git diff --stat origin/main`으로 대상 파일을 확인하고, 보안 브랜치(`sec/*`)는 push하지 않는다. 비공개 메모는 저장소 밖(`../_private`)에만 둔다.

P0에서 하지 않는 것: UI 변경, 설치 도우미 구현, Electron 메이저 업그레이드 실행, upstream PR/Issue/Release.

## 7. 위험 분석

| 위험 | 영향 | 완화 |
|---|---|---|
| 보안 변경이 카카오 로그인 팝업을 깨뜨림 | 치명(앱 사용 불가) | 팝업 허용 도메인 목록을 실제 로그인 흐름 기록으로 확정, 실기기 로그인 PASS 전 병합 금지, 변경을 기능 플래그처럼 작게 |
| 실행 인자 변경으로 게임 인증 실패 | 치명 | 인자 순서·값 불변 단위 테스트(P0-3) |
| 테스트 빌드가 upstream 업데이트로 덮어써짐 / 기존 설치 손상 | 높음 | P0-4 격리, 별도 appId → 별도 설치 폴더·userData |
| 보안 세부가 공개 fork에 노출 | 높음 | 세부는 저장소 밖 비공개 메모에만. 공개 커밋 메시지도 일반 표현. 보안 브랜치 push 금지 |
| Electron 업그레이드 회귀(Proton 호환) | 중간 | 별도 PR, 한 단계씩, 실기기 확인 |
| SteamOS 설정 파일 손상 | 높음 | dry-run 우선, Steam 실행 중 수정 금지, 백업·원자적 기록, compatdata 삭제 금지 |
| 원작자 리뷰 지연 | 중간 | 작은 PR, 각 PR 독립 가치, fork에서 먼저 실사용 검증 |
| AGPL 코드 혼입 | 중간 | 참고 프로젝트 코드 복사 금지, 독자 구현. 리뷰어가 확인 |

## 8. 테스트 전략

### 8.0 Baseline (P0-1, 2026-12-18 로컬 Windows 11, Node 26.14, yarn 1.22.22, 코드 무변경)

| 단계 | 결과 | 비고 |
|---|---|---|
| `yarn install --frozen-lockfile` | PASS (99s) | peer 경고 1건(squirrel-windows, 무해) |
| `yarn typecheck` (node+web) | PASS | |
| `electron-vite build` | PASS | main/preload/renderer 산출 |
| `eslint` (자동수정 없이) | **FAIL — 실행 불가** | `package.json`이 `"type":"module"`인데 `.eslintrc.js`가 CommonJS 문법 → 설정 파일 로드 실패. 기존 `lint` 스크립트는 `--fix`까지 포함. P0-5에서 `.eslintrc.cjs`로 이름 변경 + `lint:check` 스크립트 추가 필요 |
| `yarn audit` (dependencies) | 취약 경고 7건 (Moderate 3, High 4) | 세부 분류는 P0-8 업그레이드 조사에서 처리 |
| Windows NSIS 패키징 | 미실행 | CI(P0-5)에서 확인 예정 |
| 실기기 Steam Deck | 미실행 | 형주 QA 필요 |

- 단위(vitest): 실행 URL 파싱, 로그 마스킹, 설정 기본값/마이그레이션, 경로 캐시, 실행 상태 전이. Electron/fs/child_process는 mock. 실제 계정 정보 fixture 금지(가짜 값만).
- 정적: typecheck, lint(--fix 없이), CI에서 강제.
- 빌드: Windows NSIS 빌드 산출 확인(CI).
- 실기기(형주): QA.md 체크리스트. 최소 게이트 = 테스트 빌드 설치(기존 설치 보존) → 로그인 → 카카오 실행 → 글로벌 실행 → 업데이트 미발생 확인.
- 완료 주장 규칙: 실기기 QA 전에는 "구현 완료(미검증)"로만 보고.

## 9. 롤백 계획

- 모든 변경은 기능별 브랜치·작은 커밋. fork `main`에는 형주 승인 후에만 병합.
- 코드 롤백: `git revert <commit>`(force push 금지).
- 사용자 롤백: 테스트 빌드는 별도 appId·별도 설치 경로(고정 경로 `C:\POE2Launcher` 미사용)·별도 Steam 비-Steam 게임(별도 compatdata)이므로 제거 후 기존 v0.1.14 그대로 사용. 기존 설치·userData를 건드리지 않음(P0-4에서 실제 패키지로 검증).
- 설정 스키마: 새 설정 파일이 없거나 손상되면 새 기본값(카카오 실행, 배율 90%)으로 동작. 이는 v0.1.14의 매회 선택창과 다르다. v0.1.14 동작으로 돌아가려면 격리 테스트 빌드를 제거하고 기존 빌드를 사용한다. (Codex 검토 반영)
- 설치 도우미: 수정 전 백업 파일 생성, `--restore`로 복원.

## 10. 역할 분담

| 역할 | 에이전트 | 책임 |
|---|---|---|
| 설계·조율 | Codex | 계획 검토, PR 분할, 업그레이드·SteamOS 조사, 원작자 연락 초안 |
| 구현 | Claude | Phase 0 코드·테스트, 변경 요약·롤백 방법 보고 |
| 독립 검수 | Antigravity | 인증 흐름 보존, MIT/저작권, AGPL 미혼입, upstream 호환, 보안 변경 검증. 구현자와 분리 |
| 승인·실기기 QA | 형주 | 승인 게이트, Steam Deck 테스트 |

## 11. 승인 요청 (2026-12-18 형주: 1·2·3 승인, 연락 발송은 대기. 진행 현황은 HANDOFF.md)

1. §6 Phase 0 범위(P0-1~P0-8) 승인 여부
2. 테스트 프레임워크로 vitest 사용 동의 여부
3. 보안 비공개 협의 방식(Security Advisory 우선, 불가 시 세부 없는 연락 요청) 동의 여부
4. fork에 분석 문서 브랜치 push 허용 범위(이 문서 브랜치만)
