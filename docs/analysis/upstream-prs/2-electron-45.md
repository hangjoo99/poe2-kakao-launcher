오래된 Electron을 최신 버전으로 올립니다. 화면과 사용법은 그대로입니다.

## ⬆️ 업그레이드

| 항목 | 이전 | 이후 |
|---|---|---|
| Electron | 31 | 45.8.2 |
| electron-builder | 24 | 26.18.1 |
| electron-vite / Vite | 2 / 5 | 6 / 7 |
| 릴리스 빌드의 Node.js | 18 | 24 |

## 🐛 수정

- 새 Electron에서도 로그인 창이 연 본인 확인 창이 결과를 돌려줄 수 있게 창 설정을 맞췄습니다.
- 새 electron-builder로 만든 설치 파일이 Proton에서 설치 도중 멈추던 문제를 막았습니다.

## ⚠️ 알아두실 점

- 새 빌드 도구가 Node 18을 지원하지 않아 **`release.yml`의 Node 버전도 24로 바꿨습니다.** 배포 방식은 그대로입니다.

## ✅ 확인한 것

- 자동 테스트 10개, 타입 검사, lint, 빌드 통과
- 시험용 Proton 환경에서 v0.1.14 위에 설치: 정상 실행, 저장된 쿠키와 사이트 데이터 유지

## 🔀 합치는 순서

앞의 1번 PR 위에 쌓은 변경이라 Draft로 올립니다. 앞 PR이 합쳐지기 전에는 "Files changed"에 앞 단계 내용도 함께 보입니다.
**[이 PR에서 바뀐 것만 보기](https://github.com/hangjoo99/poe2-kakao-launcher/compare/pr/1-tests-ci...pr/2-electron-45)**

🤖 Generated with [Claude Code](https://claude.com/claude-code)
