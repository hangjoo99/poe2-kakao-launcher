Steam에 등록한 설치 파일을 실행할 때마다 다시 설치되던 불편을 없앱니다.

## ✨ 개선

- **이미 설치되어 있으면 설치 과정 없이 런처가 바로 열립니다.**
- Steam 속성에서 `compatdata` 숫자 폴더를 찾아 대상과 시작 위치를 바꾸던 단계가 필요 없어졌습니다. README 설치 안내도 그만큼 줄였습니다.
- 다시 설치하고 싶을 때는 Steam 실행 옵션에 `--reinstall`을 넣으면 됩니다.

## ⚠️ 알아두실 점

- 더 새로운 버전의 설치 파일이면 예전처럼 설치합니다. 자동 업데이트도 그대로 동작합니다.
- 예전 안내대로 대상을 바꿔 쓰시던 분들도 그대로 쓸 수 있습니다.
- 버전 번호가 같은 시험용 설치 파일은 설치된 런처를 엽니다. 시험하실 때는 `--reinstall`을 넣어 주세요.

## ✅ 확인한 것

- 자동 테스트 10개, 타입 검사, lint, 빌드 통과
- 스팀덱에서 설치 후 다시 실행

## 🔀 합치는 순서

앞의 2번 PR 위에 쌓은 변경이라 Draft로 올립니다. 앞 PR이 합쳐지기 전에는 "Files changed"에 앞 단계 내용도 함께 보입니다.
**[이 PR에서 바뀐 것만 보기](https://github.com/hangjoo99/poe2-kakao-launcher/compare/pr/2-electron-45...pr/3-install-once)**

🤖 Generated with [Claude Code](https://claude.com/claude-code)
