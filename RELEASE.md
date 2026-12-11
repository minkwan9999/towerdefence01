# 릴리스 자동화 (앱인토스 · 구글 플레이 · itch.io)

루트 `index.html` 하나로 세 곳을 같은 커밋에서 빌드하고 올립니다. 워크플로: `.github/workflows/release.yml`

## 실행 방법
- **태그로**: `git tag v1.2.0 && git push origin v1.2.0` → 자동 실행
- **손으로**: GitHub → Actions → "릴리스 (3곳 배포)" → Run workflow (곳마다 켜고 끌 수 있고, 플레이 트랙을 고를 수 있음)

## 곳마다 하는 일
| 곳 | 빌드 | 올리기 | 버전 표시(통계의 게임 버전) |
|---|---|---|---|
| 앱인토스 | `apps-in-toss`의 `npm run build` (`.ait`) | `ait deploy --api-key` | `2026.12.10-2114` |
| 구글 플레이 | AAB (versionCode = 실행번호 + 100) | 서비스 계정으로 **초안** 업로드 → 출시는 콘솔에서 직접 | `play-2026.12.10-2114` |
| itch.io | `index.html` (버전 도장) | `butler push` (채널 `html5`) | `itch-2026.12.10-2114` |

시크릿이 없는 곳은 빌드만 하고 업로드를 건너뜁니다(경고 표시). 빌드 결과는 Actions 실행 화면의 Artifacts 에 30일간 남습니다.

## GitHub에 등록할 것 (Settings → Secrets and variables → Actions)
| 종류 | 이름 | 값 |
|---|---|---|
| Secret | `AIT_API_KEY` | 앱인토스 콘솔에서 발급한 API 키 |
| Secret | `CH_KEYSTORE_B64`, `CH_KEYSTORE_PASSWORD` | 이미 등록됨 (플레이 업로드 키) |
| Secret | `PLAY_SERVICE_ACCOUNT_JSON` | 플레이 콘솔 서비스 계정 JSON 키 **전체 내용** |
| Secret | `BUTLER_API_KEY` | itch.io 계정 설정 → API keys 에서 발급한 키 |
| Variable | `ITCH_TARGET` | `사용자명/게임이름` (itch 게임 페이지 주소 `사용자명.itch.io/게임이름` 에서) |

### 플레이 서비스 계정 만들기 (한 번만)
1. Play 콘솔 → 설정 → API 액세스 → Google Cloud 프로젝트 연결 → **서비스 계정 만들기**(링크를 따라 Google Cloud 콘솔에서 생성, JSON 키 발급)
2. 다시 Play 콘솔 → API 액세스에서 그 서비스 계정에 **권한 부여**: 앱 → "릴리스 관리(출시 관리)" 권한
3. JSON 파일 내용을 `PLAY_SERVICE_ACCOUNT_JSON` 시크릿에 붙여 넣기

## 주의
- 플레이는 항상 **초안(draft)** 으로 올라갑니다. 콘솔에서 확인하고 출시 버튼을 직접 누르세요. 앱이 아직 한 번도 출시되지 않았다면 첫 업로드는 콘솔에서 손으로 해야 할 수 있습니다.
- 앱인토스는 올라간 뒤 토스 콘솔에서 테스트 → 심사 제출·출시 단계가 남아 있을 수 있습니다.
- 키는 저장소에 넣지 말고 시크릿으로만 쓰세요. 키가 새면 즉시 폐기하고 다시 발급하세요.
