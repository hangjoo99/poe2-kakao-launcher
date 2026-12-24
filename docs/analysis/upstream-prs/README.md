# 원작자에게 보낼 PR 8개

- 상태(2026-12-24): **브랜치와 설명 초안까지 준비했다. 원작자 레포에는 아직 아무것도 올리지 않았다.**
- 형주가 초안을 보고 "올려줘"라고 하면 올린다. 문구를 고칠 때는 이 폴더의 파일을 고친다.

## 1. 올리기 전에 형주가 답할 것

1. 덱에서 로그인하고 **게임 실행까지** 잘 됐는지. 8번 설명에 "스팀덱에서 직접 사용"이라고 적었다.
2. Steam에서 런처를 껐다 켜면 **설치 과정 없이 바로** 열리는지. 3번 설명에 "스팀덱에서 설치 후 다시 실행"이라고 적었다.
3. 고칠 문구가 있는지.

1·2번이 아니라면 그 PR의 "확인한 것"에서 해당 줄을 빼거나 고친 뒤에 올린다.

## 2. 브랜치

각 브랜치는 앞 번호 위에 커밋 하나씩 쌓여 있다. 1번은 원작자 `main`(`ec7f39c`, v0.1.14) 위에 있다.

| 순서 | 브랜치 | 커밋 | 설명 초안 | 자동 테스트 | CI와 설치 파일 |
|---|---|---|---|---|---|
| 1 | [`pr/1-tests-ci`](https://github.com/hangjoo99/poe2-kakao-launcher/tree/pr/1-tests-ci) | `b3a1abf` | [1-tests-ci.md](1-tests-ci.md) | 10 | [통과](https://github.com/hangjoo99/poe2-kakao-launcher/actions/runs/51473255718) |
| 2 | [`pr/2-electron-45`](https://github.com/hangjoo99/poe2-kakao-launcher/tree/pr/2-electron-45) | `b21a361` | [2-electron-45.md](2-electron-45.md) | 10 | [통과](https://github.com/hangjoo99/poe2-kakao-launcher/actions/runs/51473262221) |
| 3 | [`pr/3-install-once`](https://github.com/hangjoo99/poe2-kakao-launcher/tree/pr/3-install-once) | `be3cc46` | [3-install-once.md](3-install-once.md) | 10 | [통과](https://github.com/hangjoo99/poe2-kakao-launcher/actions/runs/51473269094) |
| 4 | [`pr/4-launch-stability`](https://github.com/hangjoo99/poe2-kakao-launcher/tree/pr/4-launch-stability) | `e760b7f` | [4-launch-stability.md](4-launch-stability.md) | 22 | [통과](https://github.com/hangjoo99/poe2-kakao-launcher/actions/runs/51473275882) |
| 5 | [`pr/5-toolbar`](https://github.com/hangjoo99/poe2-kakao-launcher/tree/pr/5-toolbar) | `0f05b1f` | [5-toolbar.md](5-toolbar.md) | 91 | [통과](https://github.com/hangjoo99/poe2-kakao-launcher/actions/runs/51473282419) |
| 6 | [`pr/6-gamepad`](https://github.com/hangjoo99/poe2-kakao-launcher/tree/pr/6-gamepad) | `4ceca0b` | [6-gamepad.md](6-gamepad.md) | 110 | [통과](https://github.com/hangjoo99/poe2-kakao-launcher/actions/runs/51473289505) |
| 7 | [`pr/7-update-status`](https://github.com/hangjoo99/poe2-kakao-launcher/tree/pr/7-update-status) | `a974bc8` | [7-update-status.md](7-update-status.md) | 132 | [통과](https://github.com/hangjoo99/poe2-kakao-launcher/actions/runs/51473295595) |
| 8 | [`pr/8-keyboard`](https://github.com/hangjoo99/poe2-kakao-launcher/tree/pr/8-keyboard) | `96503e6` | [8-keyboard.md](8-keyboard.md) | 210 | [통과](https://github.com/hangjoo99/poe2-kakao-launcher/actions/runs/51473302232) |

## 3. 올리는 명령

8개를 한꺼번에 올리되 1번만 바로 검토를 요청하고, 2~8번은 Draft로 둔다. 원작자가 README에 바쁘다고 적어 두어서, 전체를 보면서 하나씩 합칠 수 있게 하려는 것이다.

먼저 원작자 `main`이 `ec7f39c` 그대로인지 확인한다. 바뀌었으면 §4의 방법으로 먼저 맞춘다. 저장소 맨 위 폴더에서 `main`에 있는 상태로 한 줄씩 실행한다. 올린 뒤 제목과 설명의 한글이 깨지지 않았는지 1번에서 먼저 확인하고 나머지를 올린다.

```bash
gh auth status
git ls-remote https://github.com/drsasimi/poe2-kakao-launcher.git refs/heads/main
gh pr list -R drsasimi/poe2-kakao-launcher --state all

gh pr create -R drsasimi/poe2-kakao-launcher --base main --head hangjoo99:pr/1-tests-ci --title "[1/8] 테스트와 자동 검사 추가 (앱 동작 변화 없음)" --body-file docs/analysis/upstream-prs/1-tests-ci.md
gh pr create -R drsasimi/poe2-kakao-launcher --base main --head hangjoo99:pr/2-electron-45 --title "[2/8] Electron 31 → 45 업그레이드" --body-file docs/analysis/upstream-prs/2-electron-45.md --draft
gh pr create -R drsasimi/poe2-kakao-launcher --base main --head hangjoo99:pr/3-install-once --title "[3/8] 설치는 한 번만, 다음부터는 바로 실행" --body-file docs/analysis/upstream-prs/3-install-once.md --draft
gh pr create -R drsasimi/poe2-kakao-launcher --base main --head hangjoo99:pr/4-launch-stability --title "[4/8] 게임 실행 안정화" --body-file docs/analysis/upstream-prs/4-launch-stability.md --draft
gh pr create -R drsasimi/poe2-kakao-launcher --base main --head hangjoo99:pr/5-toolbar --title "[5/8] 상단 메뉴와 새 로그인 창" --body-file docs/analysis/upstream-prs/5-toolbar.md --draft
gh pr create -R drsasimi/poe2-kakao-launcher --base main --head hangjoo99:pr/6-gamepad --title "[6/8] 게임패드 조작과 게임 위치 고르기" --body-file docs/analysis/upstream-prs/6-gamepad.md --draft
gh pr create -R drsasimi/poe2-kakao-launcher --base main --head hangjoo99:pr/7-update-status --title "[7/8] 업데이트 상태 표시" --body-file docs/analysis/upstream-prs/7-update-status.md --draft
gh pr create -R drsasimi/poe2-kakao-launcher --base main --head hangjoo99:pr/8-keyboard --title "[8/8] 로그인용 런처 키보드" --body-file docs/analysis/upstream-prs/8-keyboard.md --draft
```

올린 다음 PR 번호를 이 문서와 `HANDOFF.md`에 적는다. 원작자 레포의 Actions는 처음 기여하는 사람의 PR이면 원작자가 승인해야 돈다.

## 4. 올린 뒤

- **앞 PR이 합쳐지면** 다음 브랜치를 맞추고 Draft를 푼다. 강제 push는 하지 않는다.

  ```bash
  git fetch upstream
  git switch pr/2-electron-45
  git merge upstream/main
  git push origin pr/2-electron-45
  gh pr ready <PR 번호> -R drsasimi/poe2-kakao-launcher
  ```

- **수정 요청이 오면** 해당 브랜치에서 고친 뒤 뒤 번호 브랜치에 차례로 `git merge`로 넘긴다. 같은 수정을 fork `main`에도 넣는다.
- `pr/*` 브랜치는 push해도 fork의 CI가 돌지 않는다. 직접 돌린다: `gh workflow run ci.yml -R hangjoo99/poe2-kakao-launcher --ref pr/5-toolbar`
- 원작자가 범위를 줄이자고 하면 뒤 번호부터 내린다. 답이 없으면 재촉하지 않고 기다린다.

## 5. fork `main`과 다른 점

8번까지 합친 코드는 덱에서 쓰는 `v0.1.14.5`에서 아래만 바꾼 것이다.

- 뺀 것: 테스트 빌드 채널(`electron-builder.test.yml`, `build/installer-test.nsh`, `initializeApp`의 채널 구분), 가짜 업데이트 서버, Proton 스모크 CI, `docs/`, `tools/steamos`, `SECURITY.md`
- 옮긴 것: `isKeyboardOrigin` → `navigation.ts`의 `isKakaoPage`, `isSteamProton` → `repaint.ts`. 내용은 같다.
- CI(`ci.yml`)는 원작자용으로 짧게 다시 썼다. 검사가 끝나면 시험용 설치 파일(`installer`)이 14일 동안 남는다.
- 앱 버전 번호는 올리지 않았다(0.1.14). 이미 0.1.14가 깔린 곳에서 3번 이후 설치 파일을 시험하려면 실행 옵션에 `--reinstall`을 넣는다.

`SECURITY.md`와 SteamOS 점검 도구는 이번에 보내지 않는다. 필요하면 나중에 따로 제안한다.

## 6. 확인한 것과 못 한 것

- 8개 모두 타입 검사, lint, 자동 테스트, Windows 설치 파일 만들기를 통과했다.
- 덱 안의 Proton 실험실에서 원작자의 v0.1.14 위에 2번과 8번 설치 파일을 각각 설치했다. 둘 다 정상으로 실행됐고, 넣어 둔 시험용 쿠키와 localStorage가 남았다. 실제 카카오 계정으로 한 것은 아니다.
- **못 한 것:** 중간 단계(1~7번)를 하나씩 덱에 설치해 쓰는 것, 실제 릴리스를 받는 자동 업데이트 전체 과정, SD카드에 설치한 게임 찾기
- 이 8개로 나눈 코드는 다른 에이전트의 검수를 아직 받지 않았다. 원래 코드(fork `main`)는 검수를 마쳤다.
