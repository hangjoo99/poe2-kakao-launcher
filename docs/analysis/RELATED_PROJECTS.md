# 관련 프로젝트 조사 (2026-12-21)

방법: GitHub 저장소 검색(약 20개 검색어, Steam Deck, Linux, Proton, Decky, 카카오 등). 디시인사이드 갤러리, 블로그, Discord 등 GitHub 밖 자료는 확인하지 못했다. 코드는 가져오지 않았고 README와 파일 목록만 읽었다.

## 1. 라이선스 원칙

- MIT 프로젝트는 저작권 표기를 지키면 참고, 인용이 가능하다. 그래도 이 저장소에는 직접 구현한다.
- **AGPL-3.0 코드는 복사하지 않는다.** 이 저장소는 MIT이며, AGPL 코드가 섞이면 라이선스가 바뀐다. 읽고 아이디어만 참고하는 것은 가능하지만, 구현은 독립적으로 한다.
- 라이선스가 없는 저장소(기본 저작권 유보)는 코드를 가져오지 않는다.

## 2. 카카오 POE2 + Steam Deck 직접 관련

| 저장소 | 라이선스 | 요약 | 활용 |
|---|---|---|---|
| `drsasimi/poe2-kakao-launcher` | MIT | 원작자 본가. 이 프로젝트의 기준 | — |
| `NERDHEAD-lab/POE2-unofficial-launcher` | **AGPL-3.0** | Windows용 비공식 런처(PoE1·2, 카카오·GGG). 카카오 자동 로그인, UAC 팝업 제거, 폰트·테마, 패치 오류 자동 복구, 패치 예약, 런처 안 패치노트 표시. 활발히 갱신 중(2026-12-21) | 아이디어만. Steam Deck 지원 없음(Windows 전용) |
| `psp3322/POE2-unofficial-launcher-for-steamdeck` | **AGPL-3.0** | 위 런처의 Steam Deck 포크 | 아이디어만 |
| `sunim87/decky-poe-launcher` | 플러그인 MIT, 포함된 런처 소스는 AGPL-3.0 | Decky 플러그인. Proton·Steam Linux Runtime 설치 확인, 런처 설치와 Steam 라이브러리 등록, 게임패드 연결, 제거, 런처 자동 업데이트. 플러그인 코드와 런처 소스(AGPL)가 같은 저장소에 섞여 있음 | 설치 자동화 아이디어만. 런처 소스는 가져오지 않는다 |
| `pepsizerosugar/Poe2Deck` | MIT | 데스크톱 모드 파이썬 스크립트. 토큰과 계정 ID를 Steam 실행 옵션에 설정 (2024-12 이후 갱신 없음) | 방식이 달라 활용 낮음 |
| `NERDHEAD-lab/POE2-quick-launch-for-kakao` | MIT | PC용 브라우저 확장. `SECURITY.md`, 자동 릴리스, 의존성 갱신 등 운영 문서 완비 | `SECURITY.md` 구성 참고 |
| `onion-timothy/kakao_poe_token_service`, `incheon-kim/pathofkakaodeck` | 없음 | 2024-12 초기 도구(Node 서버, 파이썬 처리기) | **코드 사용 불가** |
| `psp3322/poe1-kakao-launcher`, `imsukim-official/...` | MIT | 원작자 코드 기반 PoE1 포크, 변경 없는 포크 | 무관 |

## 3. 그 밖의 Steam Deck 관련 (런처 아님)

- Decky 플러그인: 가격 확인, 아틀라스 순서, 필터, 동반 도우미 (`olliolliolli/poe2-companion`, `s1pota/AtlasSteps`, `benjy3gg/decky-poe-price`, `JCQuintas/poe2filter-decky`, `Morewen7/ExileMind-Decky`)
- `pujie147/POE2Smoother`: SteamOS용 PoE2 효과 끄기 도구. `anneck73/poe2-linux-crash-logger`: Linux 로그와 일부 DLL 비활성화 스크립트
- 가격 확인, 오버레이, 필터 도구 다수. 이 프로젝트와 겹치지 않음

## 4. 이 프로젝트에 반영할 것

| 아이디어 | 출처 | 판단 |
|---|---|---|
| `SECURITY.md` | NERDHEAD 확장 | PR_PLAN 0번으로 추가. 비공개 제보 채널 확보에 직접 도움 |
| Proton, Steam Linux Runtime 설치 여부 사전 점검과 안내 | Decky 플러그인 | 이미 만든 SteamOS 읽기 전용 도우미를 확장하는 방향. 파일 수정 없이 안내만 한다 |
| 패치 오류 자동 복구(`Transferred a partial file` 등) | NERDHEAD 런처 | 우리는 패처 창을 직접 제어하지 않는다. 패치 오류 증상을 README FAQ에 안내하는 정도만 검토. 자동화는 게임 보안 체계와 부딪힐 수 있어 하지 않는다 |
| 런처 안에서 패치노트 보여 주기 | NERDHEAD 런처 | 게임 패처 창의 흰 화면 문제를 우회하는 방법일 수 있음. 공식 사이트 페이지를 보여 주는 정도라면 가능하지만 카카오 사이트 구조에 의존. 보류 |
| 홈페이지 주소·스킴 변경 대응(대소문자, 인자 개수) | 원작자 Issue #5~#7, Decky 플러그인의 "홈페이지 변경 대응" | 실행 URL 파서를 느슨하게 만드는 개선. 로그인 실측 후 진행 |
| Steam 라이브러리에 이름·이미지 자동 등록 | Decky 플러그인 | Steam 설정 파일 수정이 필요해 보류. 형식과 복구 방법이 검증된 뒤에만 |

## 5. 알아둘 점

- 이미 AGPL 계열 런처 + Decky 플러그인 조합이 활발히 쓰이고 있다. 우리 작업은 원작자 본가를 개선하는 방향이라 서로 대체 관계는 아니지만, 사용자는 이쪽으로 옮길 수 있다.
- 이 프로젝트의 장점은 MIT 유지, 원본 구조와 카카오 인증 방식 보존, 작은 PR 단위의 검증, 공개된 테스트와 CI다.

## 6. 추가 확인: `psp3322/POE2-unofficial-launcher-for-steamdeck` (2026-12-21)

- NERDHEAD 런처의 Steam Deck 포크(AGPL-3.0, CLA.md 있음). 릴리스는 v1.4.2-sd.19(2026-08-18)까지이고, 저장소 마지막 갱신은 2026-12-16(upstream 병합).
- README가 밝힌 기능: 카카오 로그인 자동화(지정 PC 확인, 로그인 팝업, 인트로 자동 처리), 실행 토큰을 직접 받아 게임 실행, 설치 파일 재실행 시 설치된 런처 자동 실행, 다른 Steam 항목과 SD카드의 설치 탐지, 1280x800 전체화면과 게임패드, X 버튼 완전 종료, 프레임 생성(lsfg-vk) 토글, 자동 업데이트.
- README 크레딧에 "직접 실행 방식의 원조는 Dr.Sashimi님의 poe2-kakao-launcher"라고 적혀 있다. 우리 작업 대상이 그 방식의 원조다.
- 우리 `main`/브랜치와 겹치는 기능: 설치 파일 재실행 시 런처 열기(`fix/deck-install-lifecycle`), 다른 prefix 설치 탐지(`feat/deck-game-discovery`), 게임패드와 종료 버튼.
- **하지 않을 것:** 로그인 팝업과 지정 PC 확인을 대신 처리하는 자동화, 창 제목 기반 패치 완료 감지. 인증 과정 자동화·게임 자동화 금지 원칙과 AGPL 라이선스 때문이다.
- 아이디어로만 참고: 강제 재설치 안내, 알려진 제한 목록 문서화, 프레임 생성은 실행 옵션이 아니라 게임에만 적용(런처까지 후킹되면 게임이 바로 꺼진다는 경고).

### 6-1. 정정: 소스 확인 결과 (2026-12-21, zip 스냅샷 기준, 일부 파일만 읽음)

- README는 "런처가 실행 토큰을 직접 가로채 게임을 직접 실행"한다고 하지만, 받은 소스(`src/` 전체 검색)에서는 토큰과 유저 코드를 받아 게임 실행 파일을 인자와 함께 띄우는 코드를 찾지 못했다.
- 확인한 동작: 숨겨진 카카오 창에서 게임 시작 페이지를 열고 "게임 시작" 동작을 페이지 안 스크립트로 실행한 뒤, `kakaogamesstarter://` 이동이 취소(ERR_ABORTED)되면 성공으로 보고 OS에 처리를 넘긴다. 즉 Windows용 원조 런처의 구조(공식 KakaoGamesStarter에 넘김)가 남아 있다.
- 이 포크 자신의 Steam Deck 안내 문서도 "카카오 로그인 자동화, 지정 PC 자동 처리는 실기기 검증이 필요"하다고 적고 있다. 덱에서 완전히 동작하는지는 확인되지 않았다.
- 결론: 우리 런처(주소 가로채기 후 직접 실행)와 실행 방식이 다르다. README와 코드가 어긋나는 점은 파일 몇 개를 검색한 결과이므로 단정하지 않는다.
