# MuWorld

Windows x64용 리듬게임입니다. 오리지널 곡 **PRISM BREAK**(144 BPM, 1분 6초)를 솔로 또는 1대1 P2P로 플레이합니다. 음원은 실행 파일에 포함됩니다.

초기 `version-1`과 `origin/version-2`의 시안을 기준으로 메인 메뉴, 곡 선택과 원근 레인의 디자인을 구성했습니다.

## 실행

프로젝트의 `MuWorld.exe`를 엽니다. 소스에서 빌드하려면 .NET Framework 4.8 이상이 설치된 Windows PowerShell에서 프로젝트 폴더를 열고 실행합니다.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File System/Scripts/build.ps1 -Run
```

## 조작

| 모드 | 왼쪽 레인부터 순서대로 | 노트 |
| --- | --- | ---: |
| 4K NORMAL | `D` `F` `J` `K` | 184 |
| 6K HARD | `S` `D` `F` `J` `K` `L` | 335 |

롱노트는 꼬리가 판정선에 닿을 때까지 누릅니다. 솔로에서는 `Esc`로 일시정지하거나 이어서 플레이할 수 있습니다. 설정에서 노트 속도, 입력·화면 보정, 음량과 모드별 키를 조절합니다. 솔로 최고 기록과 설정은 현재 Windows 사용자 프로필에 저장됩니다.

트랙 화면에서 `←`/`→`로 모드를 바꾸고, 화면에 키보드 포커스가 있으면 `Space`로 미리 듣거나 `Enter`로 시작합니다. 곡을 들을 때 파형과 채보 미리보기가 음원 위치를 따라갑니다. 설정의 **화면 효과 줄이기**를 켜면 배경 움직임과 입력 장식을 줄입니다.

현재 채보는 PRISM BREAK의 실제 타격음에 맞춘 탭과 동시 입력으로 구성합니다. 최고 기록에서는 이전 채보와 현재 채보를 구분하여 표시합니다.

## 1대1 P2P

1. 같은 로컬 네트워크에서 두 앱에 같은 모드를 선택합니다.
2. 호스트가 **방 만들기**를 누릅니다. 상대는 표시된 호스트 IPv4 주소와 포트(기본 `42424`)를 입력해 참여합니다.
3. 각자 준비 버튼을 누르고 호스트가 대전을 시작합니다.

곡과 채보가 일치하는지 확인한 다음 두 앱이 시작 시각을 맞춥니다. 각 플레이어의 키 판정은 자기 PC에서 처리하고, 점수와 결과는 연결된 상대에게 보냅니다. 이 버전은 신뢰할 수 있는 LAN의 친선 대전을 대상으로 합니다.

## 검증

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File System/Scripts/test.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File System/Scripts/test.ps1 -Audio
```

`-Audio` 검증에는 활성 Windows 오디오 출력 장치가 필요합니다. [타이밍과 P2P](Docs/rhythm-timing.md), [리듬게임 화면과 조작 조사](Docs/rhythm-ui-research.md)에 구현 근거를 정리했습니다.

## 수록곡과 커버

PRISM BREAK는 Sound로 생성한 오리지널 연주곡입니다.
