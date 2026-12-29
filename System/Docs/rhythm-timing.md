# MuWorld 타이밍 및 P2P 설계

Windows 앱에서 음원, 입력과 화면을 하나의 곡 위치에 맞추고, P2P에서는 연결 품질이 판정에 개입하지 않도록 했다. 곡의 기기별 출력 지연은 소프트웨어 내부의 버퍼 시간과 별도로 취급한다.

| 민감한 부분 | 적용한 설계 |
| --- | --- |
| 음원과 채보의 시작점 | 원본에서 144 BPM, 약 0.300초의 저역 기준, 약 0.392초부터 반복되는 또렷한 중·고역 타격을 확인했다. 4K 184개와 6K 335개의 노트 머리는 원본의 타격음을 확인한 절대 밀리초 시각에 놓는다. Windows Media Foundation에서 생기는 선행 PCM 577프레임은 48kHz 원본 기준으로 잘라 원본과 재생 시점을 맞춘다. |
| 버퍼 크기와 장치 시계 | 이벤트 기반 WASAPI 공유 모드로 유한한 PCM 큐를 채운다. 장치에서 지원하는 엔진 주기를 사용한다. `IAudioClock`의 장치 위치와 QPC 표본을 이용해 현재 곡 위치와 과거 입력 위치를 계산한다. 버퍼 고갈이나 재생 장치 무효화 시 게임 진행을 중단한다. [Microsoft 저지연 오디오](https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/low-latency-audio) · [IAudioClock 시계](https://learn.microsoft.com/en-us/windows/win32/api/audioclient/nf-audioclient-iaudioclock-getposition) |
| 렌더링과 판정의 독립성 | WPF 렌더 이벤트마다 음악 시계에서 노트 위치를 계산한다. 프레임을 더해 시간을 추정하지 않는다. 한 프레임이 늦어져도 다음 화면이 현재 곡 위치를 사용한다. 입력 처리보다 렌더 작업의 우선순위가 높을 수 있어 미스 확정에 40ms 유예를 둔다. 미스 유예는 키 판정창을 확대하지 않는다. [WPF 렌더링](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/graphics-multimedia/how-to-render-on-a-per-frame-interval-using-compositiontarget) · [Dispatcher 우선순위](https://learn.microsoft.com/en-us/dotnet/api/system.windows.threading.dispatcherpriority) |
| 입력 타임스탬프와 키 상태 | QPC를 기본으로 쓰고, 큐에서 늦게 도착한 입력은 Windows의 입력 시각을 이용해 보정한다. 32비트 시각 순환을 고려한다. 자동 반복을 무시하며 각 레인의 눌림과 뗌을 따로 처리한다. 창 포커스를 잃으면 눌린 상태를 정리한다. [Windows 메시지 시각](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmessagetime) · [QPC](https://learn.microsoft.com/en-us/windows/win32/sysinfo/acquiring-high-resolution-time-stamps) |
| 판정 경계와 롱노트 | 절대 오차 ±45/90/145ms에 따라 PERFECT/GREAT/GOOD을 정한다. 동시 노트는 레인별로 처리하고 가까운 노트의 판정을 우선한다. 롱노트는 시작과 유지 조건을 확인하며 한 번만 점수에 반영한다. 타이밍 경계, 밀집 노트, 동시 입력, 늦게 전달된 입력을 테스트한다. [osu! 판정 경계 사례](https://github.com/ppy/osu/issues/11311) |
| 키보드 고스팅 | 모드별 키를 바꾸고 여러 키의 입력 여부를 설정 화면에서 확인할 수 있다. 키보드에서 보고하지 않은 입력을 앱에서 되살릴 수는 없다. [Microsoft 고스팅 FAQ](https://www.microsoft.com/applied-sciences/projects/anti-ghosting-faq) |
| 기기별 오디오·영상 편차 | 소리와 화면에 각각 12회 탭을 받아 중앙값과 절대편차를 계산한다. 반복음에서 측정한 시각을 스페이스 판정과 화면 신호에 공통으로 쓴다. 표본이 부족하거나 편차가 크면 결과를 적용하지 않는다. 입력 보정과 노트 표시 보정은 독립적으로 조정한다. 탭 측정에는 플레이어의 반응이나 박자 예측 편차가 포함된다. [Harmonix 보정 절차](https://www.harmonixmusic.com/blog/how-to-calibrate) · [osu! 전역 오프셋](https://osu.ppy.sh/wiki/en/Offset/Universal_offset) |
| P2P 시작 시각과 지터 | 동일한 음원·채보 해시와 프로토콜 버전·모드를 확인한다. 네 시각의 왕복 표본에서 피어 간 단조 시계 차이와 불확실성을 추정한다. 안정화 후 미래 시작 시각을 합의하고, 각 장치가 로컬 QPC에서 음원을 시작한다. 점수 교환과 화면 표시가 판정 시계를 바꾸지 않는다. [RFC 5905 시계 표본](https://datatracker.ietf.org/doc/html/rfc5905#section-8) |
| 연결 장애와 운영 범위 | TCP 소켓은 대전 화면에서 요청했을 때만 연다. 시작 전에 연결이 끊기면 대전을 취소한다. 진행 중 연결이 끊긴 경우 로컬 플레이를 마칠 수 있으며 상대 결과에는 연결 상태가 표시된다. 상대 점수는 친선용이며 순위표 검증의 근거로 사용하지 않는다. [RFC 9293 TCP](https://www.rfc-editor.org/rfc/rfc9293.html#section-2.2) |

## 이후 서버를 붙일 때

현재 연결은 호스트와 참가자 사이의 직접 TCP다. 향후 로비 서버는 방 탐색과 참여자 확인을 담당할 수 있다. 인터넷에서 NAT를 넘어 직접 연결하려면 검증된 ICE/STUN 구현을 사용하고, 직접 경로가 없는 경우 TURN 릴레이를 고려한다. 공개 서비스를 열 때는 인증된 암호화 채널과 별도의 순위 점수 검증 설계가 필요하다. [RFC 8445 ICE](https://www.rfc-editor.org/rfc/rfc8445) · [RFC 8656 TURN](https://www.rfc-editor.org/rfc/rfc8656)

## 검증 범위

앱의 자동 검증은 채보 및 판정, 보정 통계, 두 TCP 피어의 시작 합의와 연결 종료를 포함한다. 실제 오디오의 시작과 진행은 WASAPI 출력 장치에서 별도로 검사한다. 장치 시계와 보정값만으로 블루투스 스피커, 외부 디스플레이, 키보드의 물리 지연을 확정할 수는 없다. 실기 비교에는 오디오 루프백이나 마이크와 광센서, 복수 PC의 네트워크가 필요하다.
