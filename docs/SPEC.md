# Technical Specification v1.0

기준 커밋 ec7f39c, 실제 빌드 및 실기기 검증 전 설계. 파일명 중 신규 모듈은 제안이며 기존 파일 구조를 먼저 확인한다.

## 1. 기존 구조
- src/main/index.ts: BrowserWindow, 원격 홈페이지, 팝업/프로토콜 처리, updater.
- src/main/poe2launch.ts: 실행 요청 파싱, Windows 경로 탐색, 설치 다운로드, spawn.
- src/preload/index.ts: Electron API 노출. renderer는 템플릿이며 실제 화면은 원격 사이트.
- electron-builder.yml: upstream publish 설정. release.yml: Windows 빌드.

## 2. 보안 및 기반
SEC-01 / SEC-02: 민감 정보 보호와 외부 콘텐츠 격리를 검증한다. 구체적 보안 검토 결과 및 재현 정보는 공개 문서나 공개 커밋에 남기지 않고 유지보수자와 비공개로 협의한다. 정상 인증을 훼손하는 변경은 병합하지 않는다.
SEC-03: 테스트 빌드는 별도 appId/productName/userData 및 업데이트 비활성화 또는 독립 채널 사용. upstream 배포 설정은 upstream PR에 불필요하게 변경하지 않는다. Electron/Node 지원 버전은 공식 문서로 확인 후 작은 단계로 업그레이드. 잠금 파일 기반 설치 및 CI typecheck/build/test.

## 3. 설치 도우미 (SteamOS 호스트 측)
기존 Windows Electron 앱은 Proton에서 실행되므로 호스트 설치 자동화는 별도 도우미로 구현한다. 먼저 읽기 전용 환경 탐색 및 dry-run: Steam 경로, 사용자, Proton 설치 여부, 기존 shortcut/prefix 확인. 설치 파일은 신뢰된 공식 릴리스에서 내려받고 가능한 경우 해시/서명 검증. Steam 등록 자동화는 지원 방식과 파일 형식 검증 후 적용; Steam 실행 중 설정 파일 직접 수정 금지. 변경 전 백업, 사용자 승인, 원자적 기록, 실패 시 복원. 기존 게임 데이터/compatdata 삭제 금지. Proton 미설치·저장공간 부족·권한 실패는 안내. 자동 등록이 불안정하면 반자동 가이드로 안전하게 대체. 반복 실행 시 중복 등록 금지.

## 4. UX
로컬 신뢰 UI와 원격 웹 콘텐츠를 분리(예: 별도 WebContentsView, 지원 여부 검증). 로컬 탐색바에 Back/Home/Reload/Settings 제공. 원격 사이트에 임의 JS 삽입이나 로그인 DOM 조작 금지. Back은 현재 팝업/뷰 이력 기준, 이력이 없으면 홈 또는 팝업 닫기. 홈은 공식 /main. 로그인 팝업 정상 동작 유지.
설정 스키마: schemaVersion=1, preferredClient=kakao, zoomFactor=0.9. 기존 사용자 설정이 없으면 기본값 사용. 글로벌 실행은 고급 메뉴에 유지하고 기존 실행 인자를 변경하지 않는다. 배율 후보 0.75~1.0, 게임 시작 버튼이 숨겨지는 조건을 테스트하고 안전 기본값 복구 제공.
게임패드: Steam Input 키 매핑 및 로컬 UI 포커스 이동 우선 검증. A 선택/B 뒤로/X 새로고침은 제안 매핑이며 기존 Steam 입력과 충돌 확인. 로그인은 정상 키보드 입력 경로 유지. 원격 페이지 전체 게임패드 지원은 별도 타당성 검증.

## 5. 안정성
상태: idle → resolving → launching → spawned 또는 failed/cancelled. spawn 성공은 게임 로그인 성공과 구분. error/exit 이벤트 처리, 중복 실행 요청 잠금과 해제, 취소는 오류와 구분. 파일 탐색 비동기화 및 범위 제한, 자동 탐색 성공 시 캐시 저장, 캐시 무효 시 재탐색. 파일 존재뿐 아니라 실행 대상 검증. 다운로드 취소/실패/설치 실행 실패 분리.
페이지 실패: did-fail-load 등 메인 프레임 실패를 처리하고 의도적 navigation abort는 제외. 흰 화면은 별도 재현 후 원인 분류; 로딩 실패만으로 모든 흰 화면 해결을 주장하지 않는다. 재시도 횟수 제한 및 홈 복귀.
업데이트: 다운로드 완료 시 즉시 quitAndInstall 대신 상태 안내 및 명시적 승인. 게임 실행 중 재시작 금지. 업데이트 실패 시 기존 실행 유지.

## 6. 테스트
단위: 일반 입력 검증, 개인정보 보호, 설정 기본값/마이그레이션, 경로 캐시, 실행 상태 전이. 통합: mocked Electron/spawn/download, 팝업 및 페이지 오류, updater. CI: lockfile 설치, typecheck, lint(자동 수정 없이), test, Windows build. 실기기: QA.md 참조. 실제 계정 정보는 테스트 fixture에 넣지 않는다.

## 7. PR 분리
PR-A/PR-B 보안 개선(비공개 협의 후 범위 확정) / PR-C 테스트 기반 및 의존성 / PR-D 설치 도우미 / PR-E 탐색·기본 실행 / PR-F 배율·게임패드 / PR-G 오류·캐시·업데이트. 각 PR은 변경 이유, 재현, 테스트, 롤백을 포함. 유지보수자 협의에 따라 분할 조정.
