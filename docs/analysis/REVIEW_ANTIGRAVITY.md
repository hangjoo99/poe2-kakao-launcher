# Phase 0 독립 검수 의견 (Antigravity)

- **검수자**: Antigravity (독립 검수 / Reviewer)
- **검수 일시**: 2026-12-18
- **검토 대상**:
  - 저장소 기준 코드 (`src/main/index.ts`, `src/main/poe2launch.ts`, `src/preload/index.ts`, `package.json`, `electron-builder.yml`, `build/installer.nsh`, `.github/workflows/release.yml`, `LICENSE`, `README.md`)
  - 기여 문서 (`docs/PRD.md`, `docs/SPEC.md`, `docs/QA.md`, `docs/ORCA_TASK.md`)
  - Claude 분석 초안 (`docs/analysis/PHASE0_ANALYSIS.md`) 및 비공개 보안 메모(`../_private/SECURITY_NOTES.md`, 세부 내용은 비공개 검토 문서 `../_private/SECURITY_REVIEW_ANTIGRAVITY.md`에 별도 기록)
- **최종 판정**: **PASS-WITH-CHANGES**

전반적인 분석 방향, Phase 0 범위 절제, 비공개 보안 협의 원칙, baseline 실측 보고는 `docs/ORCA_TASK.md` 및 `docs/SPEC.md`와 잘 부합한다. 다만 **테스트 빌드 격리(P0-4) 및 롤백 계획의 실제 동작 보장**, **보안 수정(P0-6)과 기존 카카오 로그인 흐름 간 충돌 방지**, **upstream PR과 fork 전용 설정 분리** 측면에서 구현 전 계획 보완이 필요하다.

---

## 1. 검수 항목별 판정 요약

| 검수 항목 | 판정 | 핵심 근거 |
|---|---|---|
| 1. 기존 카카오 인증 및 글로벌 실행 흐름 보존 | **조건부 적합** | 보존 원칙은 명시됐으나, 비공개 메모 S3–S5 구현 방식에 따라 로그인 팝업·토큰 파싱이 깨질 위험이 있어 방어 조건 명시 필요 |
| 2. 보안 메모 S1–S11 정합성 | **적합 (보완 권고)** | 11건 모두 실제 코드와 일치(오탐 0건). 누락된 권한·격리 항목 추가 및 일부 심각도·수정 시 주의점 보완(세부 내용은 비공개 문서 참조) |
| 3. MIT 라이선스·원저작자 표기 및 AGPL 미복사 | **적합** | `LICENSE`(`Copyright (c) 2024 Lee Sang Hyeon`) 및 `package.json` `author` 유지, AGPL 코드 미복사 원칙 반영됨 |
| 4. upstream 호환성 (`publish`, `appId` 등) | **조건부 적합** | `electron-builder.yml`·`release.yml` 무변경은 적절하나, fork 전용 테스트 설정의 upstream PR 제외 규칙 명시 필요 |
| 5. 테스트 전략·롤백 계획·Phase 0 범위 | **보완 필요** | `build/installer.nsh` 설치 경로 충돌 및 빌드타임 채널 주입 누락으로 테스트 격리·롤백 보장이 불완전함. ESLint 전환 후 기존 오류 처리 및 P0-6 대상 범위 명시 필요 |

---

## 2. 세부 검수 의견

### 2.1 기존 카카오 인증 흐름 및 글로벌 실행 보존

현재 코드 기준 핵심 흐름은 다음과 같다.
1. `src/main/index.ts`: `https://pathofexile2.kakaogames.com/main` 로드(`zoomFactor: 0.9`), 팝업 허용, `will-navigate`에서 `kakaogamesstarter://` 가로채기 후 `poe2Launch(mainWindow, url)` 호출.
2. `src/main/poe2launch.ts`: `decodeURIComponent(url)` 후 `'kakaogamesstarter://'` 제거 및 `'|'` 분리(`gameCode|gameStatus|execute|token|userCode`), `PathOfExile_x64_KG.exe` 대상 경로 탐색 후 다이얼로그 선택에 따라
   - 카카오 실행: `spawn(..., ['--kakao', token, userCode], { cwd: gamePath })`
   - 글로벌 실행: `spawn(..., { cwd: gamePath })` (인자 없음)

`docs/analysis/PHASE0_ANALYSIS.md` §2의 보존 선언과 P0-3의 인자 순서 불변 테스트 계획은 적절하다. 그러나 다음 항목은 구현 시 흐름을 깨뜨릴 수 있으므로 계획에 제약 조건을 명시해야 한다.

- **로그인 팝업 리다이렉트 경유지(비공개 메모 S3/S4 관련)**: 공식 사이트에서 로그인을 누르면 초기 팝업 이후 카카오/다음 계정 인증 도메인 등으로 리다이렉트될 수 있다. 모든 창에 좁은 도메인 allowlist를 일괄 적용하고 외부 브라우저 위임으로 넘기면 Electron 세션 쿠키가 설정되지 않아 로그인이 불가능해질 수 있다. P0-6 구현 전 실제 로그인 리다이렉트 경로 확인 및 실기기 로그인 검증이 필수다.
- **URL 디코딩 및 분리 순서(P0-3 / 비공개 메모 S5 관련)**: 현재 코드는 `decodeURIComponent(url)`를 먼저 수행한 뒤 `'|'`로 분리한다. 퍼센트 인코딩된 구분자(`%7C`)가 올 수 있으므로 P0-3 `launchUrl.ts` 분리 시 디코딩·분리 순서를 바꾸지 않도록 테스트 케이스에 포함해야 한다. 또한 비공개 메모 S5의 파라미터 검증이 실제 토큰·userCode 문자열 형태를 과도하게 제한하지 않도록 최소 안전 검증(필수 필드 존재, 제어 문자/널 바이트 배제 등)으로 설계해야 한다.
- **글로벌 실행 접근성(Phase 1 UX-01 선행 메모)**: 현재 글로벌 실행은 웹사이트 게임 시작(`kakaogamesstarter://`) 이후 선택창에서만 진입 가능하다. Phase 1에서 UX-01로 선택창을 생략할 경우, 특수 상황에서 글로벌 실행을 선택·호출하는 경로가 로그인/설정과 어긋나지 않도록 설계 단계에서 구체화할 필요가 있다(Phase 0 범위에는 영향 없음).

### 2.2 보안 메모 S1–S11 검증 결과 (공개 요약)

- `../_private/SECURITY_NOTES.md`의 S1–S11을 코드와 대조한 결과 **오탐은 없으며**, 모두 실제 코드와 일치한다.
- 추가 검토 결과 누락된 보안·안정성 점검 항목 및 일부 항목의 구현 시 주의점을 확인했다. 세부 위치·재현·영향과 추가 항목(M1–M5)은 공개 노출을 피하기 위해 `../_private/SECURITY_REVIEW_ANTIGRAVITY.md`에 별도 기록했다.
- `docs/analysis/PHASE0_ANALYSIS.md` §6 `P0-6`은 현재 대상이 포괄적으로만 적혀 있으므로, 공개 가능한 표현 범위 내에서 **비공개 메모 항목 번호 기준(`S1–S5` 등)**으로 P0-6 포함 범위와 후속 Phase 이관 항목(`S8`, `S9`, `S10` 등)을 명확히 구분할 필요가 있다.

### 2.3 MIT 라이선스·원저작자 표기 및 AGPL 미복사

- `LICENSE`(`MIT License`, `Copyright (c) 2024 Lee Sang Hyeon`)와 `package.json`의 `"author": "Sanghyeon Lee"`가 현행 유지 대상에 포함됐고, `PHASE0_ANALYSIS.md` §1·§7에 저작권 유지 및 AGPL 코드 미복사 원칙이 명시됐다.
- **보완 권고**: Phase 0에서 `vitest` 등 개발 의존성을 추가할 때 MIT 등 호환 라이선스 및 `devDependencies` 배치를 확인하고, 신규 파일 작성 시 외부 AGPL 프로젝트의 설정·스크립트·파서 코드를 참고·복사하지 않았음을 리뷰 체크리스트로 유지한다.

### 2.4 upstream 호환성

- `electron-builder.yml`(`appId: com.drsasimi.poe2launcher`, `publish: drsasimi/poe2-kakao-launcher`)과 `.github/workflows/release.yml`을 Phase 0에서 수정하지 않고, 별도 테스트 설정 및 `.github/workflows/ci.yml`로 분리한 판단은 타당하다.
- **보완 권고**:
  - `electron-builder.test.yml` 등 fork 테스트 배포용 파일은 **fork 전용(또는 opt-in 스크립트)**으로 관리하고, 향후 upstream PR에는 `launchUrl.ts`, 단위 테스트, CI 게이트 등 범용 개선만 제출하도록 브랜치·커밋 경계를 계획에 명시해야 한다.
  - `src/main/index.ts`의 `electronApp.setAppUserModelId('com.drsasimi.poe2launcher')` 역시 기본 빌드에서는 변경하지 않아야 기존 사용자의 작업표시줄/세션 동작과 호환된다.

### 2.5 테스트 전략·롤백 계획 및 Phase 0 범위

독립적으로 `npm run typecheck` 및 `eslint` 실행을 재확인한 결과, `PHASE0_ANALYSIS.md` §8.0의 baseline 보고(`typecheck` 통과, `package.json`의 `"type": "module"`과 `.eslintrc.js` CommonJS 충돌로 `eslint` 실행 실패)는 사실과 일치한다. 다만 다음 4가지 빈틈을 수정해야 한다.

1. **[필수 수정] 테스트 빌드 설치 경로 충돌(`build/installer.nsh`)**
   - `build/installer.nsh`는 `HKLM`/`HKCU` `InstallLocation`을 `"C:\POE2Launcher"`로 하드코딩한다. `electron-builder.test.yml`에서 `appId`와 `productName`만 바꿔도, 동일 Windows 환경이나 동일 Steam Proton prefix에 NSIS 설치파일을 실행하면 기존 `C:\POE2Launcher` 경로와 충돌·덮어쓰기가 발생할 수 있다.
   - 따라서 §6 `P0-4` 및 §9 롤백 계획의 "기존 설치를 건드리지 않음" 조건을 실제로 만족하려면, 테스트 빌드는 별도 NSIS include(다른 기본 설치 경로) 또는 portable/unpacked 타깃을 사용하거나, Steam에서 반드시 **신규 비-Steam 게임(별도 `compatdata` prefix)**으로만 설치하도록 강제해야 한다.
2. **[필수 수정] 테스트 채널 플래그의 빌드타임 고정(`P0-4`)**
   - 패키지된 `.exe`를 Steam에서 실행할 때 런타임 환경변수 `POE2L_CHANNEL=test`는 존재하지 않는다. 런타임 `process.env`만 검사하면 패키지된 테스트 빌드가 기본(prod) 채널로 동작해 upstream `autoUpdater`가 실행(비공개 메모 S7)될 위험이 있다.
   - `electron.vite.config.ts`의 `define` 등을 통한 **빌드타임 상수 주입** 또는 패키징된 `appId`/설정 파일 기반 판별로 고정하고, 기본(`prod`) 빌드에서는 기존과 완전히 동일하게 동작함을 검증해야 한다.
3. **[보완] `eslint` 전환(P0-5) 및 메인 모듈 테스트 구조**
   - P0-1에서 `eslint` 자체가 실행되지 못했으므로, `.eslintrc.js`를 `.eslintrc.cjs`로 전환하면 기존 코드(`src/main/index.ts`의 `require('electron-log')`, `src/preload/index.ts`의 `@ts-ignore` 등)에서 lint 오류가 드러날 가능성이 높다. P0-5에서 lint 오류를 최소 수정으로 정리할지, 예외 규칙을 둘지 기준을 미리 정해야 한다.
   - `src/main/index.ts`는 모듈 최상위에서 `require('electron-log')` 및 `getAutoUpdater().on(...)` 부작용을 실행하므로, 단위 테스트 대상 로직(채널/업데이터 분기, URL/도메인 검증 등)은 `launchUrl.ts`처럼 순수 함수 또는 초기화 함수로 분리해 테스트하는 전략이 필요하다.
4. **[보완] 보안 작업 브랜치 보호 가드**
   - P0-6은 로컬 비공개 브랜치로만 유지하고 원작자 협의 전 push 금지 원칙이 있으나, 실수로 공개 fork(`origin`)에 push되거나 `../_private` 내용이 커밋에 포함되지 않도록 커밋·push 전 확인 절차(예: 허용 브랜치 외 push 금지 체크)를 계획에 추가하는 것을 권장한다.

---

## 3. 필수 수정 목록 (Phase 0 구현 승인 전 반영 권장)

1. **P0-4 / §9 롤백 계획 보완**: `build/installer.nsh`의 `"C:\POE2Launcher"` 고정 경로로 인한 테스트 빌드 설치 충돌 해결 방안(별도 테스트 설치 경로/타깃 또는 별도 Proton prefix 필수 조건)을 명시할 것.
2. **P0-4 채널 판별 방식 보완**: 패키지된 `.exe` 실행 시에도 테스트 빌드가 확실히 격리되도록 런타임 `process.env` 단독 의존이 아닌 **빌드타임 주입(또는 앱 식별자 기반 판별)**으로 설계할 것.
3. **P0-6 범위 및 인증 보호 제약 명시**: `PHASE0_ANALYSIS.md` §6에 비공개 메모 번호 기준의 P0-6 포함/제외 경계를 적시하고, 비공개 메모 S3–S5 수정 시 카카오/다음 OAuth 리다이렉트 및 실제 토큰 형식을 깨뜨리지 않는 허용·검증 조건과 P0-3의 디코딩 후 분리(`%7C` 포함) 테스트를 명시할 것.
4. **P0-5 / §8 테스트 전략 보완**: `.eslintrc.cjs` 전환 시 기존 코드에서 노출될 lint 오류 처리 원칙과 `src/main/index.ts` 부작용 분리를 반영하고, fork 전용 테스트 설정을 upstream PR 대상에서 제외하는 규칙을 §4–§7에 명시할 것.
