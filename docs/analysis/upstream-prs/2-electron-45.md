오래된 Electron을 최신 버전으로 올립니다. 화면과 사용법은 그대로입니다.

## ⬆️ 업그레이드

| 항목 | 이전 | 이후 |
|---|---|---|
| Electron | 31 | 45.8.2 |
| electron-builder | 24 | 26.18.1 |
| electron-updater | 6.1.7 이상 | 6.8.11 |
| electron-vite / Vite | 2 / 5 | 6 / 7 |
| 릴리스 빌드의 Node.js | 18 | 24 |

새 빌드 도구가 Node 18을 지원하지 않아 `release.yml`의 Node 버전도 24로 바꿨습니다. 배포 방식은 그대로입니다.

## 🐛 수정

- Proton에서 설치가 도중에 멈추지 않도록 설치 파일의 PowerShell 검사 방식을 바꿨습니다.

## 🔀 합치는 순서

앞의 1번 PR 위에 쌓은 변경이라 Draft로 올립니다. 앞 PR이 합쳐지기 전에는 "Files changed"에 앞 단계 내용도 함께 보입니다.
**[이 PR에서 바뀐 것만 보기](https://github.com/hangjoo99/poe2-kakao-launcher/compare/pr/1-tests-ci...pr/2-electron-45)**

🤖 Generated with [Claude Code](https://claude.com/claude-code)
