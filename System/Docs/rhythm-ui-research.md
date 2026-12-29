# 리듬게임 화면과 조작 조사

GitHub에서 `rhythm game`, `vertical scrolling rhythm game`, `keyboard rhythm game`으로 후보를 찾았다. MuWorld와 조작이 가까운 건반·낙하 노트 프로젝트를 우선하고, 기타·댄스·포인터 조작 사례까지 포함해 총 10개 프로젝트 또는 테마의 공개 화면과 소스를 확인했다. 공개 자료에서 곡 선택, 플레이, 결과 중 하나 이상을 확인할 수 있는 사례를 비교했다. 이 목록은 GitHub의 전체 저장소를 열거한 것이 아니다.

## 건반과 스크롤이 가까운 사례

| 사례 | 확인한 설계 | MuWorld에 반영할 원칙 |
| --- | --- | --- |
| Quaver | 곡 목록에 현재 선택 위치가 있고, 플레이에서는 이른 입력과 늦은 입력을 구분하는 오차 표시가 독립적으로 동작한다. [곡 목록](https://github.com/Quaver/Quaver/blob/develop/Quaver.Shared/Screens/Selection/UI/Mapsets/SongSelectContainer.cs) · [판정 오차 표시](https://github.com/Quaver/Quaver/blob/develop/Quaver.Shared/Screens/Gameplay/UI/HitErrorBar.cs) | 목록의 선택 상태를 분명하게 표시한다. 판정 정보는 레인이나 노트를 가리지 않는 위치에 둔다. |
| osu!lazer | 곡 선택 UI가 검색·난이도·미리 듣기·플레이 진입을 함께 관리하고, 판정 오차 표시는 별도 시각 테스트로 다룬다. [곡 선택](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Select/SongSelect.cs) · [오차 표시 테스트](https://github.com/ppy/osu/blob/master/osu.Game.Tests/Visual/Gameplay/TestSceneHitErrorMeter.cs) | 한 화면에서 차트 모드와 현재 속도를 확인하고 키로 시작할 수 있게 한다. 곡이 한 개일 때는 필터나 검색을 추가하지 않는다. |
| Etterna | 판정 오차를 곡 위치에 매핑하고 평균과 분산 정보를 표시한다. [오차 그래프 구현](https://github.com/etternagame/etterna/blob/master/Themes/Til%20Death/BGAnimations/offsetplot.lua) | 결과에서는 등급과 점수를 먼저 읽고, 곡을 다시 플레이할 때 활용할 수 있는 이른·늦은 입력 정보를 볼 수 있게 한다. |
| Drewol의 unnamed-sdvx-clone | 곡 선택에서 난이도를 전환하고 후보가 바뀌면 미리 듣기 음악을 페이드한다. 속도 등 설정은 별도 조작 영역에 있다. [곡 선택 구현](https://github.com/Drewol/unnamed-sdvx-clone/blob/develop/Main/src/SongSelect.cpp) · [설정 휠](https://github.com/Drewol/unnamed-sdvx-clone/blob/develop/bin/skins/Default/scripts/songselect/settingswheel.lua) | 곡 재생 미리 듣기와 낙하 속도 확인을 각각 발견할 수 있게 한다. 속도를 바꾼 결과를 확인하기 위해 플레이를 시작할 필요가 없도록 한다. |
| Bemuse | 곡 선택과 음원 프리뷰의 역할이 분리되어 있고, 보정 중에는 곡 프리뷰를 중단한다. [곡 선택 화면](https://github.com/bemusic/bemuse/blob/master/bemuse/src/app/ui/MusicSelectScene.tsx) · [프리뷰와 보정](https://github.com/bemusic/bemuse/blob/master/bemuse/src/music-previewer/MusicSelectPreviewer.ts) | 미리 듣기 상태와 정지 동작을 명시한다. 플레이 시작, 보정 화면 전환과 미리 듣기의 오디오 생명주기를 함께 검증한다. |

## 다른 조작 방식에서 확인한 사례

| 사례 | 확인한 설계 | MuWorld에 반영할 원칙 |
| --- | --- | --- |
| StepMania | 곡과 난이도 탐색 버튼이 구분되고, 선택용 음원과 페이드 타이밍이 설정으로 분리되어 있다. [곡 선택 구현](https://github.com/stepmania/stepmania/blob/5_1-new/src/ScreenSelectMusic.cpp) | 곡 선택에서 키보드와 마우스를 함께 지원하고, 실행 키와 취소 키를 화면에 표시한다. |
| Simply Love | 평가 화면에서 등급, 판정별 횟수, EARLY/LATE 분포와 곡 시간축을 분리해 놓는다. [공식 평가 화면 캡처](https://github.com/Simply-Love/Simply-Love-SM5#screenshots) | 결과의 첫 화면에서 점수와 정확도를 먼저 읽을 수 있게 하고, 타이밍 방향은 색과 글자를 함께 쓴다. |
| YARG | 기타·드럼 노트가 놓이는 하이웨이를 별도 카메라와 알파 마스크로 렌더링한다. [하이웨이 렌더링](https://github.com/YARC-Official/YARG/blob/master/Assets/Script/Gameplay/Visuals/HighwayCameraRendering.cs) | 재생과 입력에 반응하는 장식은 레인 경계나 판정점 가까이에 한정한다. 노트와 판정선은 배경과 분명하게 대비된다. |
| Friday Night Funkin' | Freeplay의 난이도·프리뷰 상태가 구분되며, 플레이 종료 후 등급에 따라 결과 연출을 선택한다. [Freeplay](https://github.com/FunkinCrew/Funkin/blob/main/source/funkin/ui/freeplay/FreeplayState.hx) · [결과 연출](https://github.com/FunkinCrew/Funkin/blob/main/source/funkin/play/ResultState.hx) | 박자 연출은 플레이를 지연시키지 않는 위치에서 사용한다. 결과나 재도전의 탐색을 애니메이션 종료에 묶지 않는다. |
| Rhythia | 포인터를 3×3 구조에 움직이는 방식으로, 배경과 별개로 입력 공간의 위치 자체가 핵심 정보다. [프로젝트 설명](https://github.com/Rhythia/Client) | 레인의 위치, 판정선, 키 순서를 화면 효과 중에도 고정한다. 입력한 칸과 실제 판정이 난 칸을 바로 찾을 수 있게 한다. |

## MuWorld 디자인 기준

- **곡 선택**에서 트랙, BPM, 재생 길이, 4K·6K, 키 배치와 낙하 속도를 한눈에 볼 수 있게 한다. 기본 행동은 플레이 시작과 미리 듣기로 제한한다.
- **플레이**에서 짙은 남색 화면에 하늘색과 라벤더의 대비를 준다. 박자에 맞춰 레인 경계와 진행 표시가 반응하고, 입력은 해당 레인에서 짧게 보여 준다. 탭과 롱노트는 색뿐 아니라 모양으로도 구분한다.
- **결과**에서 점수, 정확도, 판정 분포와 타이밍 방향을 읽고 즉시 다시 플레이하거나 곡 선택으로 돌아갈 수 있게 한다.
- **설정과 대전**에서 조작과 보정이 어디에 있는지 분명히 한다. 화면 효과를 줄여도 판정선과 입력 상태를 읽을 수 있게 하고, P2P 방 만들기·접속·준비·시작 단계를 분리해서 보여 준다.

저장소의 에셋과 소스 구현은 가져오지 않았다. 비교 대상에서 확인한 것은 정보 배치와 조작 패턴이며, MuWorld의 그래픽·색·레이아웃은 별도로 설계했다.

기존 MuWorld의 `version-1` 시안과 `origin/version-2`의 곡 선택 이미지를 후속 디자인의 기준으로 삼았다. 중앙 워드마크, 어두운 바탕에 얇은 청보라 테두리, 왼쪽 곡 목록과 오른쪽 곡 정보, 판정선 쪽으로 넓어지는 레인 구성을 반영했다.
