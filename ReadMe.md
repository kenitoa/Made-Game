# Made Game

달 기지의 통신을 복구하고, 판정선에 도착한 노트를 박자에 맞춰 치고, 작은 사무실에서 시작한 회사를 상장까지 키워 보세요. **Made Game**은 탐사, 리듬, 경영이라는 서로 다른 플레이를 담은 세 게임의 모음입니다.

| 게임 | 장르 | 이런 플레이를 즐긴다면 | 실행 환경 |
| --- | --- | --- | --- |
| [Astranoid](https://github.com/kenitoa/Made-Game/tree/3DGame-Astro) | 3인칭 3D 탐사 어드벤처 | 지형을 읽고, 높은 곳에서 활공하고, 기지 곳곳의 기록을 찾기 | WebGL 2 브라우저 |
| [MuWorld](https://github.com/kenitoa/Made-Game/tree/MuWorld) | 키보드 레인 리듬게임 | 정확한 타이밍을 연습하고, 내 음악으로 채보를 만들거나 친구와 대전하기 | Windows, 대전은 버전 3에서 지원 |
| [회사키우기](https://github.com/kenitoa/Made-Game/tree/build-company-game) | 싱글플레이 방치형 경영 시뮬레이션 | 생산 병목을 풀고, 제품과 시장을 비교하며, 장기 성장 계획 세우기 | 브라우저, Windows 로컬 실행 안내 제공 |

## Astranoid · 달 뒷면 기지 탐사

![아스트라가 달 기지의 거주 링을 바라보는 3인칭 플레이 화면](https://raw.githubusercontent.com/kenitoa/Made-Game/aa32cd5e1d71219c9f259f3e9c67a0392fb0690e/docs/astranoid-0.9-density-view.webp)

*Astranoid 0.9 실제 웹 플레이 화면. 거주 링과 탐사 목표가 보입니다.*

**전력 이상으로 설비와 통신이 멈춘 달 기지. 설비 기록관 아스트라가 되어 승무원을 만나고, 흩어진 기록을 모아 기지를 다시 연결합니다.**

- **지형을 타는 3인칭 이동.** 능선을 따라 뛰고, 높은 곳에서 점프한 뒤 활공해 계곡을 건너세요. 방문한 거점을 연결해 다음 탐사 동선을 짤 수 있습니다.
- **승무원과 설비가 이끄는 탐사.** 거주 링에서 승무원의 이야기를 듣고, 태양광 능선과 관측 시설을 조사합니다. 장치의 단서와 흩어진 기록을 모아 복구 임무를 이어갑니다.
- **별빛 조각과 관측 기록.** 이동 중 만나는 수집물과 전망 지점이 주요 임무 바깥의 탐사 이유를 만들어 줍니다.
- **카메라와 이동을 직접 조작.** WASD로 움직이고 화면을 드래그해 시점을 바꿉니다. Space로 점프하고 공중에서 다시 누르면 활공을 전환합니다.

**시작하기.** `3DGame-Astro` 브랜치에서 `npm ci`와 `npm run dev`를 실행한 뒤 로컬 주소의 `/?play=web`로 들어가면 Three.js 기반 웹 버전을 바로 시작할 수 있습니다. Unreal Engine 5.7 Pixel Streaming 경로에는 별도 Windows GPU 호스트와 엔진 빌드가 필요합니다. 브랜치 문서에는 네이티브 빌드와 실기기 검증이 남아 있다고 기록되어 있습니다.

[게임 브랜치](https://github.com/kenitoa/Made-Game/tree/3DGame-Astro) · [웹 실행과 Unreal 안내](https://github.com/kenitoa/Made-Game/blob/3DGame-Astro/Unreal/README.md) · [세계관과 기획](https://github.com/kenitoa/Made-Game/blob/3DGame-Astro/PRD.md)

## MuWorld · 연습, 채보 제작, 리듬 대전

![MuWorld 버전 2 곡 목록과 앨범 아트, 난이도 선택 화면](https://raw.githubusercontent.com/kenitoa/Made-Game/c64c32646b28fc2221223f09643fd1da3192e3df/version-2/media/image.png)

*MuWorld 버전 2의 곡 선택 화면. 곡 정보와 난이도를 확인한 뒤 플레이합니다.*

**판정선에 도착하는 노트에 맞춰 키를 누르는 Windows 리듬게임입니다.** 세 버전은 정밀 연습, 내 음악으로 만드는 채보, 같은 네트워크에서의 대전에 각각 초점을 맞춥니다.

| 버전 | 플레이 포인트 | 시작 안내 |
| --- | --- | --- |
| **버전 1 · Native Rhythm Studio** | 4레인 오프라인 플레이. 오리지널 합성곡 5곡과 채보 15개를 제공하며, 구간 반복과 배속 연습, 입력 편차 분석, 리플레이로 자신의 타이밍을 확인할 수 있습니다. 다섯 가지 아케이드 모드로 다른 규칙도 즐길 수 있습니다. | [실행·빌드 및 연습 안내](https://github.com/kenitoa/Made-Game/blob/MuWorld/version-1/README.md) |
| **버전 2 · 내 음악과 채보 에디터** | 4K부터 7K까지 레인 수를 바꿔 플레이합니다. 로컬 음악을 추가해 난이도별 패턴을 생성하고, 에디터에서 노트 시간과 레인, 길이, 박자 격자를 조정할 수 있습니다. 튜토리얼에서 기본 입력과 롱·슬라이드 노트를 익힐 수 있습니다. | [`run.bat` 실행 및 곡 추가 안내](https://github.com/kenitoa/Made-Game/blob/MuWorld/version-2/ReadMe.md) |
| **버전 3 · PRISM BREAK와 1대1** | 오리지널 곡 **PRISM BREAK**를 4K NORMAL 또는 6K HARD로 플레이합니다. 솔로 최고 기록에 도전하거나 같은 로컬 네트워크에서 방을 만들어 친구와 1대1로 즐길 수 있습니다. 곡 선택 화면에서 파형과 채보를 미리 볼 수 있습니다. | [실행, 키 배치 및 LAN 대전 안내](https://github.com/kenitoa/Made-Game/blob/MuWorld/version-3/System/README.md) |

기본 4K 배치는 **D · F · J · K**입니다. 설치·빌드 조건과 지원 모드는 버전별 안내에서 확인할 수 있습니다.

[세 버전 폴더 보기](https://github.com/kenitoa/Made-Game/tree/MuWorld)

## 회사키우기 · 작은 사무실에서 자사 상장까지

![회사키우기의 초기 사무실, 회사 현금과 확장 조건 화면](https://raw.githubusercontent.com/kenitoa/Made-Game/c310686f68ee0a9594ff612ff7e07515d8cfa634/docs/screenshots/office.webp)

*회사를 설립한 직후의 실제 플레이 화면. 지원금, 운영 메뉴, 사무실 확장 조건을 한눈에 볼 수 있습니다.*

**처음에는 매니저 한 명을 채용하는 일부터. 영업·개발·납품을 조율해 계약을 이행하고, 번 돈을 사람과 제품에 다시 투자해 회사를 키우세요.**

- **생산 병목을 찾아 성장시키기.** 영업·개발·납품 중 처리량이 가장 낮은 단계가 전체 생산을 제한합니다. 다음 계약과 사무실 조건에 맞춰 채용, 부서 강화, 연구 중 무엇에 투자할지 결정하세요.
- **제품과 고객의 궁합 살피기.** 제품 품질, 고객군, 수요 변화, 다품목 배분이 매출에 영향을 줍니다. 제품을 고르고 고객 약속에 투자해 회사의 운영 방향을 정할 수 있습니다.
- **자리를 비운 뒤에도 이어지는 운영.** 회사 시간 기준 최대 24시간의 오프라인 진행을 정산합니다. 복귀 후 누적 결과를 보고 다음 연구나 제품, 부서 성장 목표를 이어갈 수 있습니다.
- **본편 이후의 경영.** 사무실 6단계와 본편 과제 30개를 지나 독립 지사, 자사 IPO, 세 가지 결말 테마로 이어집니다. 가상 거래소에서는 연습 계좌로 주문을 익힌 뒤 게임 내 자본 운용에 도전할 수 있습니다.

**시작하기.** Windows에서 Node.js 22.13.0 이상을 준비하고 `build-company-game` 브랜치의 `start.cmd`를 실행합니다. 브라우저에서 회사 이름을 입력하면 첫 계약을 시작할 수 있습니다. 회사 기록은 브라우저와 사이트 주소에 저장되며, 설정에서 JSON으로 내보내거나 가져올 수 있습니다.

[게임 브랜치](https://github.com/kenitoa/Made-Game/tree/build-company-game) · [실행 및 초반 플레이 안내](https://github.com/kenitoa/Made-Game/blob/build-company-game/README.md)
