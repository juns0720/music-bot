# 디스코드 고음질 음악 봇

유튜브 영상 링크 또는 검색어로 음악을 재생하는 개인 서버용 Node.js 봇입니다. `/play query:검색어`는 검색 결과 첫 곡을 선택합니다. 재생목록과 실시간 방송은 지원하지 않습니다.

**PC를 꺼도 사용하려면 [무료 클라우드 배포 안내](docs/cloud-deploy.md)를 따라 Docker 기반 상시 서비스로 실행할 수 있습니다.** Northflank Sandbox를 후보로 준비했으며, 계정별 무료 범위와 실제 유튜브·디스코드 음성 연결은 배포 시 확인해야 합니다.

## 음질

- 유튜브에서 사용 가능한 최상위 오디오 스트림을 요청합니다.
- FFmpeg에서 48 kHz / 스테레오 / Opus VBR로 한 번 변환합니다. MP3 중간 변환이나 볼륨 증폭은 사용하지 않습니다.
- 기본 목표는 192 kbps이며 실제 인코더 목표는 음성 채널에 설정된 비트레이트 이하로 제한합니다. `.env`에서 최대 384 kbps까지 지정할 수 있습니다.
- 원본보다 음질이 좋아지거나 무손실로 전달되지는 않습니다. 채널 설정, 서버 부스트, 청취자 설정과 네트워크도 영향을 줍니다.
- `@discordjs/voice`의 DAVE 지원을 사용합니다. Opus 인코딩은 FFmpeg가 수행하므로 별도 Node Opus 인코더가 필요하지 않습니다.

## 설치 (Windows PowerShell)

Node.js 22.12 이상과 Python 3.10 이상이 필요합니다. 이 프로젝트에서는 Node.js 24.11.1을 사용했습니다.

```powershell
npm install
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

이미 설치되어 있다면 가상 환경을 다시 만들 필요가 없습니다. FFmpeg는 npm 의존성으로 설치됩니다. yt-dlp의 JavaScript 실행에는 현재 Node.js 실행 파일을 사용하며, `[default]` 설치는 유튜브 JS 챌린지 지원 패키지도 포함합니다.

Linux에서는 `python3 -m venv .venv` 및 `.venv/bin/python -m pip install -r requirements.txt`를 사용하세요. Docker 이미지는 시스템 FFmpeg를 사용하며 Python과 DAVE 의존성도 함께 설치합니다.

## 디스코드 연결

1. [Discord Developer Portal](https://discord.com/developers/applications)에서 앱을 생성합니다.
2. **Bot** 화면에서 토큰을 생성하고 `.env`의 `DISCORD_TOKEN`에 입력합니다. 토큰은 채팅이나 Git에 올리지 마세요.
3. **General Information**의 Application ID를 `DISCORD_CLIENT_ID`에 입력합니다.
4. 디스코드 설정 → 고급 → 개발자 모드를 켜고 서버를 우클릭하여 서버 ID를 복사해 `DISCORD_GUILD_ID`에 입력합니다. 한 서버에서만 쓰려면 `ALLOWED_GUILD_ID`도 같은 값으로 설정합니다.
5. 앱의 OAuth2 URL 생성기에서 `bot`, `applications.commands` 범위를 선택하고 **View Channels, Send Messages, Connect, Speak** 권한으로 서버에 초대합니다. Message Content와 Server Members 특권 인텐트는 필요 없습니다.
6. 다음 명령으로 환경을 점검하고 서버에 명령어를 등록한 뒤 실행합니다.

```powershell
npm run doctor
npm run register
npm start
```

`register`는 해당 앱의 지정 서버 슬래시 명령어를 이 프로젝트의 목록으로 교체합니다. 음악 봇 전용 앱을 사용하세요. 토큰이 없으면 등록과 실제 음성 연결은 실행할 수 없습니다. PC에서 실행하는 동안만 봇이 온라인이며, 24시간 운영하려면 항상 켜져 있는 서버가 필요합니다.

## 사용

일반 음성 채널에 입장한 뒤 텍스트 채널에서 명령어를 사용합니다.

| 명령어 | 기능 |
| --- | --- |
| `/play query:검색어 또는 영상 URL` | 검색 첫 결과/지정 영상 추가 및 재생 |
| `/queue` | 현재 곡 및 대기열 앞 15곡 확인 |
| `/pause`, `/resume` | 일시정지 / 재개 |
| `/skip` | 현재 곡 건너뛰기 |
| `/stop` | 재생·대기 요청 취소, 대기열 삭제 및 퇴장 |
| `/quality` | 현재 출력 설정 확인 |

서버마다 독립적인 대기열을 사용합니다. 재생 조작은 봇과 같은 음성 채널에 있는 사용자가 할 수 있습니다. 곡이 없으면 기본 120초 후 퇴장하고, 마지막 청취자가 나가도 퇴장합니다. 재시작하면 대기열은 초기화됩니다. 채널 비트레이트를 변경했다면 `/stop` 후 다시 재생하세요.

## 확인 및 문제 해결

```powershell
npm test
npm run check
npm run doctor
```

실제 유튜브 연결과 오디오 변환은 `npm run smoke:youtube`로 점검합니다. 또는 `npm run smoke:youtube -- "검색어 또는 영상 URL"`로 입력을 지정할 수 있습니다. 최대 100개의 Opus 패킷을 읽은 뒤 종료하며 디스코드 토큰을 사용하지 않습니다.

- 유튜브 검색·재생 실패: 공개된 일반 영상으로 확인하고 `.\.venv\Scripts\python.exe -m pip install -U "yt-dlp[default]"`로 업데이트하세요. 지역 제한, 로그인 요구 또는 유튜브의 요청 차단이 있으면 재생되지 않을 수 있습니다.
- 소리가 없음: 봇의 연결·말하기 권한, 서버 음소거, 개인별 봇 볼륨, 방화벽의 UDP 연결을 확인하세요.
- 명령어 없음: 앱 ID/서버 ID와 초대 범위를 확인하고 `npm run register`를 다시 실행하세요.
- `doctor`에 Node Opus 라이브러리가 없다고 나오는 것은 정상입니다. 이 봇은 FFmpeg의 libopus로 인코딩하고 Ogg Opus를 전달합니다.
- 토큰 없이 실행하는 자동 검사는 대기열, 취소, 입력 제한 및 로컬 오디오 파이프라인을 확인합니다. 유튜브 서비스와 실제 디스코드 음성 채널의 연결 여부는 별도로 확인해야 합니다.
- GitHub Actions와 Docker 빌드에서 자동 테스트·문법·런타임 의존성을 검사합니다. `.env` 없이 클라우드 런타임 환경변수로도 실행할 수 있습니다.
- `HEALTH_PORT`를 설정하면 내부 `/live` 및 `/ready` 점검 주소를 제공합니다. 디스코드 연결이 기본 5분간 복구되지 않으면 프로세스를 종료해 호스팅의 재시작 정책이 작동하도록 합니다.

참고: [Discord 음성 라이브러리](https://discordjs.guide/voice), [음성 비트레이트](https://support.discord.com/hc/en-us/articles/11635925354775-Audio-Bitrate-FAQ), [yt-dlp](https://github.com/yt-dlp/yt-dlp), [유튜브 JavaScript 지원](https://github.com/yt-dlp/yt-dlp/wiki/EJS).

## 이 환경의 검증 결과

- 자동 검사 11개 통과: 입력 제한, 채널 비트레이트 제한, 대기열 전환·중단, 실제 FFmpeg 48 kHz 스테레오 Opus 출력, HTTP 상태 점검 및 연결 복구 제한 시간 확인.
- 유튜브 검색어로 영상 정보를 가져오는 동작 확인.
- 공개 영상에서 유튜브 → FFmpeg → Discord 오디오 리소스까지 Opus 패킷 100개를 읽는 통합 검사 통과.
- Linux Docker 이미지 빌드·테스트 통과. CPU 0.2개·메모리 512MB 제한, 읽기 전용 파일시스템에서도 같은 공개 영상의 Opus 패킷 100개 수신 확인. 이는 짧은 샘플 검사이며 장시간 동시 재생 성능을 보장하지 않습니다.
- 이미지에 `.env`가 없고 Linux DAVE 네이티브 모듈이 정상 로드되는 것을 확인했습니다.
- 봇 토큰이 설정되지 않아 Discord 로그인, 명령어 등록, 실제 음성 채널 청취는 아직 검증하지 않았습니다.
