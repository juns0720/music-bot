# 무료 클라우드에서 음악 봇 상시 실행

대상은 개인 디스코드 서버용 봇 1개입니다. 봇은 계속 온라인으로 대기하고, 곡이 있을 때만 오디오를 처리합니다. 무료 플랜은 무중단 운영이나 영구 무료를 보장하지 않습니다. 현재 배포 후보는 **Northflank Cloud의 Sandbox**입니다. Oracle 한국 리전의 무료 인스턴스 용량 부족에 의존하지 않는 경로입니다.

## 1. 계정과 무료 범위 확인

1. [Northflank](https://app.northflank.com/)에 가입하거나 로그인합니다.
2. 계정/팀의 플랜을 **Sandbox / Free**로 선택합니다. 카드 확인이 필요합니다.
3. **Northflank Cloud**를 사용합니다. BYOC는 연결한 AWS·GCP 등에서 별도 비용이 발생할 수 있으므로 선택하지 않습니다.
4. 생성 화면에서 컴퓨팅·빌드·외부 트래픽의 무료 제공 범위를 확인합니다. 유료 전환이나 무료 범위를 벗어난 리소스 선택이 요구되면 진행하지 않습니다.

2026-12-03 확인한 공식 요금표에는 Sandbox가 자동 절전 없이 최대 2개 서비스를 지원하고, 월 최대 $20 상당의 자원을 제공한다고 안내되어 있습니다. 실제 선택 가능한 사양과 무료 네트워크 제공 범위는 계정의 생성·요금 화면에서 확인해야 합니다. **청구 알림은 지출을 자동 차단하는 기능이 아닙니다.**

## 2. GitHub 연결 및 서비스 생성

1. GitHub 계정을 연결하고 `juns0720/music-bot` 저장소 접근을 허용합니다.
2. 무료 프로젝트를 만들고, 서비스 유형으로 **Combined**(Git에서 빌드 및 실행)를 선택합니다.
3. 다음 값을 사용합니다.

| 항목 | 값 |
| --- | --- |
| Repository | `juns0720/music-bot` |
| Branch | `master` |
| Build type | Dockerfile |
| Dockerfile | `/Dockerfile` |
| Build context | `/` |
| Start command | 기본값 유지 (`node src/start.js`) |
| Instances | `1` |
| Autoscaling / scale-to-zero | 비활성화, 최소·최대 1개 |
| Region | 무료 플랜에서 실제 선택 가능한 가까운 리전 |
| Resources | Sandbox에서 무료로 표시되는 사양. 512MB 이상을 우선 확인 |
| Public ports | 없음 |
| Private/internal health port | HTTP `8080` |
| Extra databases / disks / dedicated IP | 추가하지 않음 |

256MB 메모리나 매우 작은 CPU에서는 Node·yt-dlp·FFmpeg를 함께 실행할 때 메모리 부족 또는 재생 지연이 날 수 있습니다. 유료 사양을 자동 선택하지 말고 먼저 단일 서버 재생을 확인합니다. 한 개의 봇 토큰으로 여러 복제본을 실행하지 않습니다. 업데이트 때도 기존 인스턴스를 종료한 후 새 인스턴스를 시작하는 배포 전략을 사용합니다. 잠시 오프라인이 될 수 있습니다.

## 3. 비밀값은 Runtime variables에 입력

| 변수 | 값 |
| --- | --- |
| `DISCORD_TOKEN` | Discord Developer Portal의 봇 토큰 |
| `DISCORD_CLIENT_ID` | 앱 ID |
| `DISCORD_GUILD_ID` | 명령어를 등록할 서버 ID |
| `ALLOWED_GUILD_ID` | 위 서버 ID와 동일하게 설정 |
| `AUTO_REGISTER_COMMANDS` | `true` |
| `AUDIO_BITRATE_KBPS` | `192` (채널 비트레이트 이하로 자동 제한) |
| `HEALTH_PORT` | `8080` |
| `DISCONNECT_TIMEOUT_SECONDS` | `300` |

토큰은 **Runtime variables/Secrets**에만 넣고, Build arguments·Dockerfile·GitHub 파일·채팅에는 넣지 않습니다. Docker 이미지에는 `.env`가 복사되지 않습니다. Python·FFmpeg 경로는 이미지에 설정되어 있으므로 Windows의 로컬 경로를 입력하지 않습니다.

`AUTO_REGISTER_COMMANDS=true`는 시작 시 해당 앱의 지정 서버 명령어를 등록합니다. 이 프로젝트 전용 봇 앱을 사용하세요. 명령어 등록이 실패하면 실행을 중단합니다. 명령어 변경이 없는 상태에서 등록을 반복하고 싶지 않으면 첫 성공 후 `false`로 변경하고, 명령어를 업데이트할 때 다시 등록할 수 있습니다.

## 4. 상태 점검과 자동 복구

- **Readiness**: HTTP `8080`, `/ready`, 디스코드에 연결되어 있으면 `200`, 연결 중/끊김이면 `503`.
- **Liveness**: HTTP `8080`, `/live`, 프로세스가 응답하면 `200`.
- 초기 지연 60초, 점검 간격 30초, 제한 시간 5초, 연속 실패 3회를 시작값으로 사용합니다.
- 런타임은 디스코드 연결이 5분간 복구되지 않으면 종료합니다. 호스팅의 프로세스 재시작 정책을 활성화합니다.
- 인위적인 외부 ping으로 무료 서비스 절전 정책을 우회하지 않습니다.
- 상태 점검은 명령어/음성 재생의 성공까지 보장하지 않습니다. 실제 음성 채널에서 따로 확인합니다.

**Docker Compose의 `unhealthy` 상태만으로는 컨테이너가 자동 재시작되지 않습니다.** Compose 구성은 프로세스 종료·호스트 재시작을 복구하고, 코드의 연결 감시기가 장기 연결 장애 때 프로세스를 종료합니다. 플랫폼에서는 별도의 liveness 재시작 정책을 설정합니다.

## 5. 배포 후 확인

1. 빌드 로그에서 테스트 통과를 확인합니다.
2. 런타임 로그에서 `서버에 음악 명령어를 등록했습니다`, `음악 봇 준비 완료`를 확인합니다.
3. 디스코드 일반 음성 채널에서 링크와 검색어를 각각 `/play`로 테스트합니다.
4. `/pause`, `/resume`, `/skip`, `/stop` 및 다른 곡으로의 전환을 확인합니다.
5. 호스팅에서 프로세스를 한 번 재시작하고 봇이 다시 온라인이 되는지 확인합니다.
6. 메모리·CPU·외부 트래픽 사용량이 무료 범위 안인지 확인합니다.

유튜브가 클라우드의 공유 IP를 차단하면 로컬에서는 재생되던 영상도 실패할 수 있습니다. 이때 다른 영상과 `node scripts/smoke-youtube.js`로 진단합니다. 외부 UDP 통신이 제한된 환경에서는 디스코드 음성 연결이 실패할 수 있습니다. 이러한 문제는 HTTP 상태 점검만으로 확인되지 않습니다.

온라인 대기와 24시간 연속 음악 재생은 다릅니다. 예를 들어 192 kbps 오디오를 30일 내내 보낼 경우 오디오 데이터만 약 62GB이며, 프로토콜 오버헤드는 별도입니다. 재생 시간과 동시에 연결한 서버 수에 따라 트래픽이 늘어납니다. 현재 버전의 대기열은 메모리에만 있으므로 재시작하면 초기화됩니다.

## 다른 클라우드 또는 직접 관리하는 Linux 서버

Docker와 Docker Compose가 설치된 서버에서:

```bash
git clone https://github.com/juns0720/music-bot.git
cd music-bot
cp .env.example .env
chmod 600 .env
# 편집기로 .env에 토큰/ID 입력. AUTO_REGISTER_COMMANDS=true 설정.
docker compose build
docker compose run --rm music-bot node src/doctor.js
docker compose up -d
docker compose logs --tail=100 music-bot
```

업데이트는 `git pull --ff-only` 후 `docker compose up -d --build`를 실행합니다. 수동 종료는 `docker compose down`입니다. 서버에서 Docker 서비스가 부팅 시 시작되도록 설정해야 호스트 재부팅 후 복구됩니다. 이는 소프트웨어 실행 구성일 뿐, 해당 서버가 무료라는 의미는 아닙니다.

## 참고 자료

- [Northflank 요금 및 Sandbox](https://northflank.com/pricing)
- [과금과 무료 플랜 조건](https://northflank.com/docs/v1/application/billing/pricing-on-northflank)
- [Git 저장소에서 상시 서비스 실행](https://northflank.com/docs/v1/application/run/run-an-image-continuously)
- [Oracle 무료 자원과 회수 조건](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

클라우드 계정 연결과 봇 토큰 설정 전에는 실제 서비스가 배포된 상태가 아닙니다.
