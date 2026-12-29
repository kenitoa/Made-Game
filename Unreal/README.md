# Astranoid · 브라우저 실행과 Unreal Engine 5.7 스트리밍

프로젝트 루트에서 의존성을 처음 설치할 때 `npm ci`를 실행한다. `npm run dev`로 로컬 서버를 시작한다.

- [시작 화면](http://127.0.0.1:5173/)에서 **탐사 시작**을 한 번 누르면 해당 브라우저의 진행 기록을 불러온다.
- [탐사 바로 시작](http://127.0.0.1:5173/?play=1)은 시작 버튼을 생략하고 실행 가능한 방식을 자동으로 선택한다.
- [웹 버전 직접 실행](http://127.0.0.1:5173/?play=web)은 호스트 조회를 건너뛰고 WebGL 2로 실행한다. Unreal 도구가 없는 PC에서도 이용할 수 있다. 웹 버전만 배포할 때는 `npm run build`로 생성한 `dist/`를 웹 서버 루트에 제공한다.

## 방문자와 호스트

방문자에게 Unreal, Visual Studio, 게임 실행 파일 설치가 필요하지 않다. 시작 화면은 Unreal 실행이 가능하면 [Epic Pixel Streaming](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-pixel-streaming-in-unreal-engine?application_version=5.7)을 우선한다. GPU가 있는 Windows 호스트에서 `Astranoid.uproject`의 C++ 모듈과 Unreal 에셋으로 게임을 실행한다. 브라우저는 WebRTC로 영상과 소리를 받고 키보드, 마우스, 터치 입력을 돌려보낸다. 자동 재생이 제한되면 **화면 재생**을 누른다.

브라우저가 WebRTC를 지원하지 않거나 Unreal 호스트가 없거나 사용 중이면 같은 버튼이 Three.js 기반 웹 버전 0.9를 시작한다. 초기 호스트 조회는 최대 1.8초까지 기다린다. 첫 스트리밍 연결이 실패한 경우에도 웹 게임을 불러온다. 이미 Unreal 영상이 재생된 뒤 연결이 끊기면 같은 기록으로 다시 연결할 수 있도록 로비로 돌아온다. 웹 버전은 브라우저의 IndexedDB에 저장한다. 진행 기록은 Unreal과 자동 동기화되지 않는다.

### 패키지 빌드와 서비스 실행

빌드 PC에서 아래의 개발 도구 설치를 마친 뒤 저장소 루트에서 실행한다. 기존 개발 서버와 미리보기 서버는 같은 포트를 사용하므로 먼저 종료한다.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run unreal:package
npm.cmd start
```

- [Epic 패키징 절차](https://dev.epicgames.com/documentation/en-us/unreal-engine/build-operations-cooking-packaging-deploying-and-running-projects-in-unreal-engine)에 따라 Win64 Shipping 빌드를 `Unreal/Saved/WebBuild/Windows/`에 만든다. 실행 파일과 같이 생성된 데이터 전체를 유지한다.
- 별도 Windows GPU 서버에서 서비스할 때는 위 폴더 전체, `dist/`, `package.json`, `package-lock.json` 및 `tools/`의 `web.mjs`, `web-session.mjs`, `signalling.mjs`, `unreal.mjs`가 필요하다. 서버에서는 `npm ci --omit=dev` 후 `npm start`를 사용한다. GPU 드라이버와 Unreal 런타임 필수 구성 요소가 필요하다. 배포본은 브라우저 요청으로 소스 코드를 컴파일하지 않는다.
- 기본 실행 경로는 `Unreal/Saved/WebBuild/Windows/Astranoid.exe`다. 외부 경로는 서버 환경 변수 `ASTRANOID_GAME`에 절대 경로로 지정한다. `ASTRANOID_DATA`는 브라우저별 게임 저장 폴더의 상위 경로다. 기본값은 `Unreal/Saved/WebSessions`다. 이 경로는 정적 웹 루트 밖에 둔다.
- 배포 서버의 `/__astranoid`는 현재 상태 조회와 패키지 시작만 처리한다. 웹소켓은 같은 출처의 `/pixel/`에서 연결된다. 브라우저는 서버가 발급한 HttpOnly 쿠키로 다시 접속한다. 쿠키를 지우거나 다른 브라우저를 사용하면 새 기록으로 시작한다. 계정 기반 복구는 지원하지 않는다.
- 한 Unreal 호스트에서 동시에 한 명이 플레이한다. 나머지 방문자는 각자 웹 버전을 실행한다. 연결이 끊기면 30초 동안 같은 브라우저가 재접속할 수 있다. 시작 후 3분 동안 연결이 없거나 웹 서버의 실행 상태 파일 갱신이 90초 넘게 중지되면 게임이 저장 후 종료하도록 설정했다.

### 외부 웹 주소 연결

기본값은 로컬 접근이다. 실제 도메인을 사용할 때는 DNS와 HTTPS 프록시를 준비한다. 운영자 환경에서 `ASTRANOID_ORIGIN`을 끝에 슬래시가 없는 실제 HTTPS 주소로 지정하고 `npm start`를 실행한다. [Caddy의 리버스 프록시](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)를 사용하는 경우 같은 환경 변수로 별도 터미널에서 `caddy run --config tools/Caddyfile`을 실행한다. 선택적으로 `PORT`를 지정할 수 있다. 외부에는 웹 프록시만 연결하고 내부 시그널링 8888과 개발 서버는 공개하지 않는다.

[네트워크 환경](https://dev.epicgames.com/documentation/en-us/unreal-engine/hosting-and-networking-guide-for-pixel-streaming-in-unreal-engine?application_version=5.7)에 따라 미디어 연결에 별도의 STUN 또는 TURN 서버가 필요하다. `ASTRANOID_STUN`은 STUN URL, `ASTRANOID_TURN`은 쉼표로 구분하는 TURN URL 목록이다. [coturn의 TURN REST API](https://github.com/coturn/coturn/blob/master/examples/etc/turnserver.conf)를 쓸 때는 호스트에만 `ASTRANOID_TURN_SECRET`을 설정한다. 시그널링 서버는 유효 기간 1시간의 자격 정보를 발급한다. 접속 제한과 남용 방지, 저장 기록 보존 기간, 다중 GPU 배정은 운영 환경에서 별도로 관리한다.

이미 운용하는 별도 Pixel Streaming 서비스가 있다면 웹 빌드 전에 `VITE_PIXEL_STREAM_URL`에 해당 서비스의 공개 `wss://` 연결 주소를 지정할 수 있다. 이 경우 플레이어가 해당 서비스로 직접 접속하며 자체 호스트의 시작 API와 쿠키 기반 기록 분리는 사용하지 않는다. 이 변수에는 비밀 값을 넣지 않는다.

## 개발 PC에서 Unreal 실행

1. Unreal Engine 5.7과 Visual Studio 2022의 **C++를 사용한 게임 개발** 워크로드를 설치한다. [Epic의 UE 5.7 개발 환경 표](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-visual-studio-development-environment-for-cplusplus-projects-in-unreal-engine?application_version=5.7)는 VS 17.14, MSVC 14.44.35214, Windows SDK 10.0.22621.0 이상을 권장한다. 엔진에는 Pixel Streaming 2와 Procedural Mesh Component 플러그인이 필요하다.
2. 프로젝트 최상위 폴더에서 처음 환경을 준비할 때 `npm ci`를 실행한다. 이미 의존성이 설치돼 있으면 생략한다. 로컬 서버가 꺼져 있으면 `npm run dev`로 시작한다. 개발과 미리보기는 같은 포트를 사용하므로 동시에 실행하지 않는다.
3. 로컬 주소를 열고 **탐사 시작**을 누른다. 자동으로 UnrealBuildTool을 실행하고 원본 에셋을 변환한 뒤 AstroBake 명령으로 Unreal 에셋을 만든다. 에디터에서 같은 프로젝트를 열어 둔 경우 빌드 전에 닫는다. 첫 실행 중에는 C++ 컴파일과 셰이더 준비 시간이 필요하다. 빌드 상태는 로비에, 자세한 오류는 터미널에 표시된다.
4. 실제 게임 영상이 나타나면 WASD로 이동한다. T로 목표를 따라가고 E로 상호작용하며 Q로 신호를 찾는다. M 지도에서 휠 또는 +/−로 확대·축소하고 드래그로 이동한다. F는 내 위치, T는 목표, Home은 전체 지도다. H는 조작 수첩, J는 일지, K는 기지 관리, B는 개인 부지다. Esc 메뉴에서 **저장 후 종료**를 누른다.

엔진은 `UE_ROOT`, 기본 설치 폴더, Epic Launcher의 설치 목록 순으로 찾는다. 수동 설치라면 아래처럼 실제 경로를 설정한 PowerShell에서 서버를 시작한다. `UE_ROOT`는 Engine 폴더를 포함하는 상위 폴더다.

```powershell
$env:UE_ROOT = 'D:\Epic Games\UE_5.7'
npm.cmd run dev
```

| 명령 | 용도 |
| --- | --- |
| `npm test` | 기존 웹 로직 회귀 검사와 임시 폴더에서 Unreal 변환 데이터 검증 |
| `npm run unreal:package` | 게임 에셋과 Win64 Shipping 서버 실행 패키지 생성 |
| `npm start` | 빌드한 웹 사이트와 패키지 실행 서버 시작 |
| `npm run unreal:build` | C++ 편집기 타깃 빌드, 전체 에셋 변환, Unreal 패키지 생성 |
| `npm run unreal:export` | 디버깅용 중간 파일만 생성. 다음 Unreal 빌드에서 다시 생성 후 정리 |
| `npm run unreal:clean` | 독립 변환 후 임시 폴더에서 같은 결과를 재현해 바이트가 일치하는 중간 데이터만 정리 |
| `npm run build` | TypeScript 검사와 웹 플레이어 빌드 |
| `npm run preview` | 빌드한 플레이어와 로컬 시그널링 서버 실행. 기존 웹 기록 가져오기는 개발 모드에서만 지원 |

## 구성과 데이터

- `Source/Astranoid`에서 탐사와 카메라, 이동과 충돌, 기지·주택 건설, 동료, 정비 드론, 캠페인과 엔딩, HUD, 음향과 저장을 처리한다. 건축은 행과 칸 또는 방향을 고른 뒤 미리보고 확정한다. 기존 배치와 진행을 보존하기 위해 이동 가능한 범위는 약 298 × 298m로 유지했다. 4.7km 떨어진 고리 행성, 외곽 산맥과 궤도 구조물은 원경이다.
- `tools/export-unreal.mjs`에서 원본 TypeScript 모델과 기존 그림을 변환한다. `Source/AstranoidEditor`에서 메시, 재질, 초상화, 지도와 전망대를 Unreal 에셋으로 만든다. 결과물은 `Content/Astro`와 `Content/World`에 생성된다. [Vite 동적 가져오기](https://vite.dev/guide/features.html#dynamic-import)로 웹 게임과 스트리밍 모듈을 분리했다. 웹 게임을 시작할 때만 Three.js를 불러온다.
- 개발 로비는 같은 브라우저와 주소에서 읽은 기존 진행 기록을 검증해 첫 실행 시 `Saved/Import.json`으로 전달한다. 기존 Unreal 저장 슬롯이나 가져오기 파일이 있으면 덮어쓰지 않는다. IndexedDB의 원본 기록은 유지된다. 이후 Unreal 기록은 `Saved/SaveGames/Astranoid0.sav`와 `Astranoid1.sav`를 번갈아 사용하며 구버전과 양방향 동기화하지 않는다.
- 렌더링은 DX12, Lumen, 가상 섀도 맵과 TSR을 설정했다. 11종의 건물 메시에는 Nanite를 요청하며 반복 배치는 인스턴스를 공유한다. 출력 설정은 H.264 1920 × 1080, 내부 해상도 비율 77%, 프레임 상한 60이다. 실측값은 아니다. Esc 환경 설정에서 해상도와 프레임 제한, 음량, 모션을 조정할 수 있다.
- [Epic의 Pixel Streaming 가이드](https://dev.epicgames.com/documentation/en-us/unreal-engine/getting-started-with-pixel-streaming-in-unreal-engine)에 따라 오프스크린 실행과 WebRTC를 사용한다. 개발 서버는 127.0.0.1에서만 수신한다. 웹은 5173, Unreal 시그널링은 8888이며 개발 중에만 /pixel/ 요청을 8889로 전달한다. 한 게임에 한 플레이어를 허용한다. 로컬에서 시작한 게임은 마지막 연결 종료 후 2분간 재접속을 기다린 뒤 종료하도록 설정했다. 처음부터 연결이 없으면 10분 후 종료를 요청한다.

## 웹 버전의 야외 재질과 조명

[웹 버전 직접 실행](http://127.0.0.1:5173/?play=web)에서 바로 볼 수 있다. 브라우저가 Three.js와 WebGL 2로 장면을 그린다. Unreal의 Lumen, Nanite, TSR 설정은 별도로 실행하는 네이티브 버전에만 적용된다.

- [Epic의 물리 기반 재질](https://dev.epicgames.com/documentation/en-us/unreal-engine/physically-based-materials-in-unreal-engine)과 [세부 텍스처 적용 방식](https://dev.epicgames.com/documentation/en-us/unreal-engine/adding-detail-textures-to-unreal-engine-materials)을 참고했다. 기존 흙 사진을 서로 다른 크기와 방향으로 겹쳐 흙길과 암석에 굴곡을 주고, 금속 사진은 건물과 기지에서 공유한다. 캐릭터의 얼굴은 애니메이션 화풍을 유지하고 옷감, 머리카락과 장비에 서로 다른 광택을 적용했다.
- [Three.js 표준 재질](https://threejs.org/docs/pages/MeshStandardMaterial.html)과 [환경 반사 처리](https://threejs.org/docs/pages/PMREMGenerator.html)를 사용한다. 하늘에서 반사광을 한 번 계산해 재사용하며, 유리에 비친 건물은 시선에 맞춰 근사한다. 창 너머의 실내와 반사상은 주변 물체를 매 프레임 다시 그리는 방식보다 실제 배치와 차이가 있다.
- [Epic의 필름 톤 매핑 설명](https://dev.epicgames.com/documentation/en-us/unreal-engine/color-grading-and-the-filmic-tonemapper-in-unreal-engine)을 참고해 Three.js의 ACES 필름 톤 매핑을 적용했다. 정밀한 포인터를 쓰고 부동소수점 렌더링을 지원하는 환경에서는 접촉 부위 음영, 밝은 부분의 빛 번짐과 대화 중 배경 흐림을 추가한다. 주 입력 장치가 터치인 환경에서는 이 후처리를 생략하고 그림자 맵을 1280에서 768로 낮춘다.

### 웹 화면 측정

이 PC의 Chrome에서 동일한 저장 위치로 서린 옆에 서서 중앙 거주 링을 바라봤다. 3초간 준비 후 약 6초간 프레임 간격을 측정했다. JS 힙은 게임 시작부터 측정 종료까지 브라우저가 보고한 최댓값이다. 항목별 1회 측정이며, 이후 첫 프레임에 지면과 잎이 표시되도록 로딩 순서를 조정했다.

| 구분 | 자동 조절 후 내부 해상도 | 평균 FPS | 프레임 간격 95백분위 | JS 힙 최대 |
| --- | --- | --- | --- | --- |
| 기존 웹 버전 | 766 × 728 | 131.2 | 11.3 ms | 45.3 MiB |
| 야외 재질과 조명 변경 후 | 958 × 910 | 109.5 | 13.7 ms | 32.6 MiB |

같은 창에서 선명도를 우선하도록 자동 조절 기준을 바꿨다. 내부 해상도가 달라 재질 변경만의 비용을 분리할 수 없다. JS 힙은 가비지 컬렉션의 영향을 받으며 전체 브라우저 메모리와 GPU 메모리를 포함하지 않는다.

GPU에는 별도 비용이 든다. 데스크톱의 화면 후처리 버퍼는 최대 150만 픽셀에서 약 13.4 MiB, 그림자 맵은 약 12.5 MiB, 하늘 반사 맵은 약 4 MiB로 추산된다. 각 포맷과 크기에서 계산한 값으로 드라이버 할당과 생성 중 임시 버퍼는 제외했다. 전체 GPU 메모리는 실측하지 않았다.

## 검증 범위

웹 빌드와 47개 테스트를 통과했다. 변환 검사에서는 메시 91개, 삼각형 377,000개, 지도 항목 594개, 세 복장의 22개 관절과 5개 동작, 기존 그림 10장과 지형 지도 데이터를 확인했다. 같은 원본을 변환할 때 Node 프로세스의 최대 상주 메모리는 그림 버퍼 재사용 전 284.9 MiB, 직후 279.8 MiB였다. 각 1회 측정으로 실행 환경에 따라 달라질 수 있다.

웹 게임을 포함한 배포본은 총 5,837,580바이트다. 웹 게임을 선택한 뒤 받는 3D 모듈은 약 817 kB로 Vite의 500 kB 경고 기준을 넘는다. gzip으로 압축하면 약 238 kB다.

Chrome에서 개발 서버와 배포본의 한 번 클릭 실행 및 `/?play=1` 자동 실행을 확인했다. 별도 브라우저 기록으로 자동 이동, 대화, 임무 수락과 새로고침 후 다음 목표 복원을 확인했다. 재질 변경 후 `/?play=web`에서 첫 진입, 시점 회전과 대화를 확인했다. 390 × 844와 768 × 1024 브라우저 프레임에서도 첫 장면과 버튼 배치를 점검했다. 실제 모바일 기기와 Unreal의 성능은 별도 검증이 필요하다.

Chrome에서 데스크톱 로비와 조작 안내를 확인했고 768 × 1024, 390 × 844 브라우저 프레임에서도 로비를 확인했다. 실제 모바일 기기 시험은 남아 있다. 개발 서버와 빌드 미리보기에서 제어 API, 테스트 WebSocket을 사용한 송출자 등록, 플레이어 구독, 추가 구독 차단, 연결 해제와 재등록을 확인했다. 진행·기지·드론 등 일부 C++ 로직은 엔진 자료형을 대신한 별도 테스트 환경에서 점검했다.

Chrome에서 배포 플레이어와 시험용 WebRTC 송출기를 연결했다. 960 × 540 테스트 영상의 프레임 갱신, 데이터 채널 종료 후 로비 복귀와 재접속, 키 누름과 해제 각 4회, 마우스 누름과 해제 각 1회를 확인했다. 테스트 신호는 실제 게임 영상과 구분했으며 프로젝트에 포함하지 않았다. 별도 로컬 HTTP 시험에서는 프록시 뒤의 Host와 Origin을 모의 설정해 사용자별 접속 제한, 비공개 경로 차단, TURN 임시 자격 정보 발급을 확인했다. 실제 도메인, TLS 인증서, 외부망과 TURN 중계는 시험하지 않았다.

현재 PC에서는 Unreal Editor 5.7과 MSVC를 찾지 못해 네이티브 빌드가 시작되기 전에 중단됐다. 엔진 설치 후에는 실제 모듈 컴파일, 셰이더와 에셋 생성, 한글 HUD, 저장 이전과 재접속, 입력·음향·영상, 드론과 건축 미리보기, 실제 CPU·GPU 메모리와 프레임 시간을 확인해야 한다.

## 조사한 자료

- [The Internet Designs](https://theinternetdesigns.com/)의 전환 사례와 [GetDesign 토스](https://www.getdesign.kr/services/toss)의 정보 위계를 참고했다. [삼성 One UI](https://www.getdesign.kr/services/samsung-one-ui)는 웹 검색 도구에서 열리지 않아 직접 요청으로 페이지 설명과 상단 정보·하단 조작 원칙을 확인했다. [Inspora](https://www.inspora.design/)는 분류까지 확인했고 동적 샘플은 불러오지 못했다.
- [Neat Icons](https://neaticons.com/license)의 기존 프로젝트 아이콘과 기존 Orbitron 글꼴을 재사용했다. 글꼴 라이선스는 `public/art/OFL.txt`에 있다. [Color Hunt](https://colorhunt.co/palettes/gold-teal-navy)와 [Colorflare](https://colorflare.co/palettes/gin-fizz-gold)의 색 조합을 참고해 기존 표지의 남색 위에 청록 안내와 주황색 주요 버튼을 배치했다.
- [Pixel Streaming 2 개요](https://dev.epicgames.com/documentation/unreal-engine/pixel-streaming-2-overview-in-unreal-engine?lang=en-US)와 Epic의 개발 문서를 참조했다. GitHub의 5.7 인프라 브랜치 원문은 직접 열리지 않아 설치된 Epic 5.7용 npm 패키지 소스에서 메시지와 API를 대조했다. 일부 5.7 정적 메시와 안개 개별 API 페이지도 열리지 않아 인접 버전 문서를 참고했다. 엔진 빌드로 호환성을 확인해야 한다.
