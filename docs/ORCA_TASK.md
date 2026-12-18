# Orca 작업지시서

대상: https://github.com/hangjoo99/poe2-kakao-launcher
원본: https://github.com/drsasimi/poe2-kakao-launcher

PRD.md, SPEC.md, QA.md를 읽고 현재 fork HEAD 및 upstream 변경을 확인하라. 문서 기준 ec7f39c와 달라졌다면 차이를 보고하고 계획을 갱신하라.

1. Coordinator: 기존 코드·라이선스·기여 정책·브랜치·빌드/테스트 환경 확인. 보안 이슈는 공개하지 않는다.
2. Architect: 요구사항별 변경 파일/의존성/회귀 위험/테스트/롤백 계획 작성. SteamOS 설치 도우미는 타당성 조사부터 진행.
3. Reviewer: 계획을 독립 검토하고 기존 인증 흐름, MIT 저작권, upstream 호환성, AGPL 코드 미복사 여부 검증.
4. 첫 승인 게이트: 프로젝트 담당자에게 계획 및 P0 변경 범위 보고. 승인 전 코드 변경 금지.
5. 승인 후 P0부터 작은 브랜치 단위로 구현 및 검증. 개발자와 리뷰어 역할 분리. 테스트 빌드의 upstream 자동 업데이트를 먼저 격리. 실제 계정의 민감 정보 사용 금지.
6. 각 단계에서 변경 요약, 테스트 결과, 미검증 사항, 실기기 테스트 지시, 롤백 방법을 제공. 담당자 실기기 QA 전 완료 주장 금지.

금지: 원본 직접 수정, 승인 없는 push/PR/Issue/Release, 인증 우회, 게임 자동화, 기존 Steam 데이터 삭제, 대규모 재작성. 보안 관련 PR은 원작자와 비공개 협의 후 진행.

첫 결과물은 코드가 아니라 현황 분석 + 단계별 구현 계획 + P0 작업 목록이다.
